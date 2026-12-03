use yomilo_core::{
    AttributeKind, AttributeSyntax, AttributeValue, BlockNode, ContentKind, DiagnosticCode,
    DirectiveContent, DirectiveSyntax, InputState, SegmentContent, SegmentError, Syntax,
    check_canonical, segment,
};

fn youtube() -> DirectiveSyntax {
    DirectiveSyntax {
        name: "youtube".to_owned(),
        content: ContentKind::None,
        attributes: vec![
            AttributeSyntax {
                name: "id".to_owned(),
                kind: AttributeKind::String,
                required: true,
            },
            AttributeSyntax {
                name: "title".to_owned(),
                kind: AttributeKind::String,
                required: true,
            },
            AttributeSyntax {
                name: "autoplay".to_owned(),
                kind: AttributeKind::Boolean,
                required: false,
            },
        ],
    }
}

fn note() -> DirectiveSyntax {
    DirectiveSyntax {
        name: "note".to_owned(),
        content: ContentKind::Markdown,
        attributes: Vec::new(),
    }
}

fn syntax(directives: Vec<DirectiveSyntax>) -> Syntax {
    Syntax { directives }
}

fn only(source: &str, syntax: &Syntax) -> SegmentContent {
    let mut segments = segment(source, None, InputState::Complete, syntax, "")
        .unwrap()
        .segments;
    assert_eq!(segments.len(), 1);
    segments.remove(0).content
}

fn rejected_codes(content: SegmentContent) -> Vec<DiagnosticCode> {
    match content {
        SegmentContent::Rejected(rejected) => rejected
            .diagnostics
            .into_iter()
            .map(|diagnostic| diagnostic.code)
            .collect(),
        other => panic!("expected a rejected segment, got {other:?}"),
    }
}

#[test]
fn declared_directive_is_read_with_its_attributes() {
    let content = only(
        "::youtube{id=\"dQw4w9WgXcQ\" title=\"Demo\"}\n",
        &syntax(vec![youtube()]),
    );
    let SegmentContent::Block(block) = content else {
        panic!("expected a block, got {content:?}");
    };
    let BlockNode::Directive(directive) = block.value else {
        panic!("expected a directive");
    };
    assert_eq!(directive.name, "youtube");
    let values: Vec<(&str, &AttributeValue)> = directive
        .attributes
        .iter()
        .map(|attribute| (attribute.name.as_str(), &attribute.value))
        .collect();
    assert_eq!(
        values,
        vec![
            ("id", &AttributeValue::String("dQw4w9WgXcQ".to_owned())),
            ("title", &AttributeValue::String("Demo".to_owned())),
            ("autoplay", &AttributeValue::Boolean(false)),
        ]
    );
}

#[test]
fn undeclared_directive_is_rejected() {
    let codes = rejected_codes(only(
        "::youtube{id=\"dQw4w9WgXcQ\" title=\"Demo\"}\n",
        &Syntax::default(),
    ));
    assert_eq!(codes, vec![DiagnosticCode::UnknownDirective]);
}

#[test]
fn missing_required_attribute_is_rejected() {
    let codes = rejected_codes(only(
        "::youtube{id=\"dQw4w9WgXcQ\"}\n",
        &syntax(vec![youtube()]),
    ));
    assert_eq!(codes, vec![DiagnosticCode::MissingAttribute]);
}

#[test]
fn undeclared_attribute_is_rejected() {
    let codes = rejected_codes(only(
        "::youtube{id=\"dQw4w9WgXcQ\" title=\"Demo\" start=\"10\"}\n",
        &syntax(vec![youtube()]),
    ));
    assert_eq!(codes, vec![DiagnosticCode::UnknownAttribute]);
}

#[test]
fn markdown_content_is_structured_as_blocks() {
    let content = only(":::note\nSee **this**.\n:::\n", &syntax(vec![note()]));
    let SegmentContent::Block(block) = content else {
        panic!("expected a block, got {content:?}");
    };
    let BlockNode::Directive(directive) = block.value else {
        panic!("expected a directive");
    };
    let DirectiveContent::Blocks(blocks) = directive.content else {
        panic!("expected markdown content");
    };
    assert!(
        matches!(blocks[..], [ref paragraph] if matches!(paragraph.value, BlockNode::Paragraph(_)))
    );
}

#[test]
fn declared_directives_round_trip_canonically() {
    let source =
        "::youtube{id=\"dQw4w9WgXcQ\" title=\"Demo\" autoplay}\n\n:::note\nSee **this**.\n:::\n";
    assert_eq!(
        check_canonical(source, &syntax(vec![youtube(), note()])),
        Ok(())
    );
}

#[test]
fn a_directive_declared_twice_is_refused() {
    let result = segment(
        "text\n",
        None,
        InputState::Complete,
        &syntax(vec![note(), note()]),
        "",
    );
    assert!(matches!(result, Err(SegmentError::InvalidSyntax { .. })));
}

#[test]
fn every_directive_gets_a_reference_id_from_its_name_after_the_id_prefix() {
    let segments = segment(
        "## 節\n\n::youtube{id=\"dQw4w9WgXcQ\" title=\"Demo\"}\n",
        None,
        InputState::Complete,
        &syntax(vec![youtube()]),
        "p1-",
    )
    .unwrap()
    .segments;
    let SegmentContent::Block(block) = &segments[1].content else {
        panic!("expected a block, got {:?}", segments[1].content);
    };
    let BlockNode::Directive(directive) = &block.value else {
        panic!("expected a directive");
    };
    assert_eq!(directive.id.as_str(), "p1-youtube-001");
}

#[test]
fn an_id_prefix_that_cannot_start_an_html_id_is_refused() {
    let result = segment(
        "text\n",
        None,
        InputState::Complete,
        &Syntax::default(),
        "1-",
    );
    assert!(matches!(result, Err(SegmentError::InvalidIdPrefix { .. })));
}
