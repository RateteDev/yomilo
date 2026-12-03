use crate::*;
use std::collections::BTreeMap;

/// 参照IDの連番の続き。確定したセグメントの順に振るため、後から届く入力で前の番号は動かない。
#[derive(Clone, Debug, Default, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct IdCounters {
    section: usize,
    parent: Option<usize>,
    child: usize,
    code: usize,
    table: usize,
    directives: BTreeMap<String, usize>,
}

pub(crate) fn assign(
    block: &mut Located<BlockNode>,
    counters: &mut IdCounters,
    prefix: &str,
) -> Result<(), Diagnostic> {
    visit(std::slice::from_mut(block), counters, prefix)
}

fn next(
    counter: &mut usize,
    prefix: &str,
    kind: &str,
    width: usize,
    span: SourceSpan,
) -> Result<ReferenceId, Diagnostic> {
    let limit = 10_usize.pow(width as u32) - 1;
    if *counter >= limit {
        return Err(Diagnostic::new(
            DiagnosticClass::Semantic,
            DiagnosticCode::ResourceLimit,
            span,
            format!("IdNumberOverflow: {kind} holds at most {limit} entries. Split the document."),
        ));
    }
    *counter += 1;
    Ok(ReferenceId(format!("{prefix}{kind}-{:0width$}", *counter)))
}

fn visit(
    blocks: &mut [Located<BlockNode>],
    counters: &mut IdCounters,
    prefix: &str,
) -> Result<(), Diagnostic> {
    for block in blocks {
        match &mut block.value {
            BlockNode::Heading(heading) => match heading.level {
                HeadingLevel::H1 => {
                    heading.id = None;
                    counters.parent = None;
                    counters.child = 0;
                }
                HeadingLevel::H2 => {
                    heading.id = Some(next(
                        &mut counters.section,
                        prefix,
                        "section",
                        2,
                        block.span,
                    )?);
                    counters.parent = Some(counters.section);
                    counters.child = 0;
                }
                HeadingLevel::H3 => {
                    heading.id = Some(if let Some(parent) = counters.parent {
                        next(
                            &mut counters.child,
                            prefix,
                            &format!("section-{parent:02}"),
                            2,
                            block.span,
                        )?
                    } else {
                        next(&mut counters.section, prefix, "section", 2, block.span)?
                    });
                }
            },
            BlockNode::CodeBlock(code) => {
                code.id = next(&mut counters.code, prefix, "code-block", 3, block.span)?;
            }
            BlockNode::Table(table) => {
                table.id = next(&mut counters.table, prefix, "table", 3, block.span)?;
            }
            BlockNode::List(list) => {
                for item in &mut list.items {
                    visit(&mut item.value.blocks, counters, prefix)?;
                }
            }
            BlockNode::Quote(quote) => visit(&mut quote.blocks, counters, prefix)?,
            BlockNode::Directive(directive) => {
                let counter = counters
                    .directives
                    .entry(directive.name.clone())
                    .or_default();
                directive.id = next(counter, prefix, &directive.name, 3, block.span)?;
                match &mut directive.content {
                    DirectiveContent::Blocks(blocks) => visit(blocks, counters, prefix)?,
                    DirectiveContent::CodeEntries(entries) => {
                        for entry in entries {
                            entry.value.code.id =
                                next(&mut counters.code, prefix, "code-block", 3, entry.span)?;
                        }
                    }
                    DirectiveContent::None
                    | DirectiveContent::Text(_)
                    | DirectiveContent::Svg(_) => {}
                }
            }
            BlockNode::Paragraph(_) | BlockNode::ThematicBreak => {}
        }
    }
    Ok(())
}
