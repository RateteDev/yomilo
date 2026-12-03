mod attributes;
pub(crate) mod scan;

use self::attributes::Attributes;
use crate::diagnostic::DiagnosticBag;
use crate::markdown::{self, Context};
use crate::source::{Source, normalize_line_endings};
use crate::syntax::{AttributeKind, ContentKind, DirectiveSyntax, Syntax};
use crate::{
    AttributeValue, BlockNode, CodeEntry, Diagnostic, DiagnosticClass, DiagnosticCode, Directive,
    DirectiveAttribute, DirectiveContent, Located, Ratio, ReferenceId, SourceSpan,
};
use std::{collections::BTreeMap, ops::Range};

pub(crate) struct RawDirective {
    index: usize,
    content: ContentKind,
    header: SourceSpan,
    attributes: Attributes,
    body: Option<Range<usize>>,
    span: SourceSpan,
}

fn ratio(
    attributes: &Attributes,
    name: &str,
    header: SourceSpan,
) -> Result<Option<Ratio>, Diagnostic> {
    let Some(value) = attributes.string(name)? else {
        return Ok(None);
    };
    let invalid = || {
        Diagnostic::new(
            DiagnosticClass::Semantic,
            DiagnosticCode::InvalidAttributeValue,
            attributes.value_span(name, header),
            "Ratio must contain two positive integers separated by '/'",
        )
    };
    let (width, height) = value.split_once('/').ok_or_else(invalid)?;
    if !width.bytes().all(|b| b.is_ascii_digit()) || !height.bytes().all(|b| b.is_ascii_digit()) {
        return Err(invalid());
    }
    let width: u32 = width.parse().map_err(|_| invalid())?;
    let height: u32 = height.parse().map_err(|_| invalid())?;
    if width == 0 || height == 0 {
        return Err(invalid());
    }
    let (mut a, mut b) = (width, height);
    while b != 0 {
        (a, b) = (b, a % b);
    }
    Ok(Some(Ratio {
        width: width / a,
        height: height / a,
    }))
}

pub(crate) fn structure(
    source: &Source<'_>,
    raw: RawDirective,
    syntax: &Syntax,
    diagnostics: &mut DiagnosticBag,
) -> Result<Option<Located<BlockNode>>, Diagnostic> {
    let declaration = &syntax.directives[raw.index];
    let attributes = &raw.attributes;
    let header = raw.header;
    let names: Vec<&str> = declaration
        .attributes
        .iter()
        .map(|attribute| attribute.name.as_str())
        .collect();
    attributes.check_names(&names, diagnostics);
    let mut values = Vec::new();
    let mut complete = true;
    for attribute in &declaration.attributes {
        let name = attribute.name.as_str();
        match diagnostics.capture(value(
            attributes,
            name,
            attribute.kind,
            attribute.required,
            header,
        )) {
            Some(Some(value)) => values.push(DirectiveAttribute {
                name: name.to_owned(),
                value,
                span: attributes.value_span(name, header),
            }),
            Some(None) => {}
            None => complete = false,
        }
    }
    let content = content(source, &raw, declaration, diagnostics);
    let content = diagnostics.capture(content).flatten();
    Ok(content.filter(|_| complete).map(|content| Located {
        value: BlockNode::Directive(Directive {
            name: declaration.name.clone(),
            id: ReferenceId(String::new()),
            attributes: values,
            content,
        }),
        span: raw.span,
    }))
}

fn value(
    attributes: &Attributes,
    name: &str,
    kind: AttributeKind,
    required: bool,
    header: SourceSpan,
) -> Result<Option<AttributeValue>, Diagnostic> {
    if kind == AttributeKind::Boolean {
        return attributes
            .boolean(name)
            .map(|value| Some(AttributeValue::Boolean(value)));
    }
    if required && !attributes.0.contains_key(name) {
        attributes.required(name, header)?;
    }
    Ok(match kind {
        AttributeKind::Boolean => unreachable!("booleans return early"),
        AttributeKind::String => attributes.string(name)?.map(AttributeValue::String),
        AttributeKind::Ratio => ratio(attributes, name, header)?.map(AttributeValue::Ratio),
        AttributeKind::Reference => {
            optional_reference(attributes, name, header, false)?.map(AttributeValue::String)
        }
        AttributeKind::Url => {
            optional_reference(attributes, name, header, true)?.map(AttributeValue::String)
        }
        AttributeKind::Image => {
            optional_reference(attributes, name, header, false)?.map(AttributeValue::Image)
        }
        AttributeKind::Video => {
            optional_reference(attributes, name, header, false)?.map(AttributeValue::Video)
        }
        AttributeKind::Page => {
            optional_reference(attributes, name, header, true)?.map(AttributeValue::Page)
        }
        AttributeKind::Tweet => {
            optional_reference(attributes, name, header, true)?.map(AttributeValue::Tweet)
        }
    })
}

fn content(
    source: &Source<'_>,
    raw: &RawDirective,
    declaration: &DirectiveSyntax,
    diagnostics: &mut DiagnosticBag,
) -> Result<Option<DirectiveContent>, Diagnostic> {
    let body = || raw.body.clone().expect("block body was scanned");
    Ok(Some(match declaration.content {
        ContentKind::None => DirectiveContent::None,
        ContentKind::Markdown => DirectiveContent::Blocks(
            markdown::parse(source, body(), Context::directive(), diagnostics)?.blocks,
        ),
        ContentKind::Text => DirectiveContent::Text(
            normalize_line_endings(&source.text[body()])
                .trim_matches('\n')
                .to_owned(),
        ),
        ContentKind::Svg => match crate::svg::validate(source, body(), diagnostics)? {
            Some(svg) => DirectiveContent::Svg(svg),
            None => return Ok(None),
        },
        ContentKind::CodeEntries => {
            let (nodes, mapper) = markdown::tree(source, body(), false)?;
            if nodes.is_empty() {
                return Err(Diagnostic::new(
                    DiagnosticClass::Semantic,
                    DiagnosticCode::InvalidCodeEntries,
                    raw.header,
                    "This directive requires at least one code block",
                ));
            }
            let mut entries = Vec::new();
            let mut labels = BTreeMap::new();
            for node in nodes {
                if let Some(entry) = diagnostics.capture(group_entry(node, &mapper, &mut labels)) {
                    entries.push(entry);
                }
            }
            DirectiveContent::CodeEntries(entries)
        }
    }))
}

fn optional_reference(
    attributes: &Attributes,
    name: &str,
    header: SourceSpan,
    absolute: bool,
) -> Result<Option<String>, Diagnostic> {
    let Some(value) = attributes.string(name)? else {
        return Ok(None);
    };
    crate::validate::reference(&value, attributes.value_span(name, header), false, absolute)?;
    Ok(Some(value))
}

fn group_entry(
    node: ::markdown::mdast::Node,
    mapper: &markdown::Mapper<'_, '_>,
    labels: &mut BTreeMap<String, SourceSpan>,
) -> Result<Located<CodeEntry>, Diagnostic> {
    let span = mapper.span(&node)?;
    let ::markdown::mdast::Node::Code(code) = node else {
        return Err(Diagnostic::new(
            DiagnosticClass::Semantic,
            DiagnosticCode::InvalidCodeEntries,
            span,
            "Code entries may contain only fenced code blocks",
        ));
    };
    let label = code
        .meta
        .as_deref()
        .map(str::trim)
        .filter(|label| !label.is_empty())
        .ok_or_else(|| {
            Diagnostic::new(
                DiagnosticClass::Semantic,
                DiagnosticCode::MissingCodeEntryLabel,
                span,
                "Every code entry requires a non-empty label",
            )
        })?
        .to_owned();
    if label.chars().any(char::is_control) {
        return Err(Diagnostic::new(
            DiagnosticClass::Semantic,
            DiagnosticCode::InvalidCodeEntries,
            span,
            "Code entry labels cannot contain control characters",
        ));
    }
    if let Some(previous) = labels.get(&label) {
        return Err(Diagnostic::new(
            DiagnosticClass::Semantic,
            DiagnosticCode::DuplicateCodeEntryLabel,
            span,
            "Code entry labels must be unique",
        )
        .related(*previous, "First label"));
    }
    labels.insert(label.clone(), span);
    Ok(Located {
        value: CodeEntry {
            label,
            code: mapper.code(code, span, true, 0)?,
        },
        span,
    })
}
