use crate::directive::{render_attribute, render_directive};
use yomilo_core::{
    AttributeValue, CodeHighlighting, CodeLanguage, HeadingLevel, InlineNode, InputState, Located,
    PlainCodeReason, RenderBlockNode, RenderCodeBlock, RenderDirectiveContent,
    RenderSectionHeading, RenderSegment, RenderSegmentContent, SectionFold, Segment,
    SegmentContent, prepare_segment, segment,
};

#[derive(Debug)]
struct Prepared(Vec<RenderSegment>);

impl Prepared {
    fn blocks(&self) -> Vec<&Located<RenderBlockNode>> {
        self.0
            .iter()
            .map(|segment| match &segment.content {
                RenderSegmentContent::Block(block) => block,
                other => panic!("Expected a prepared block segment: {other:#?}"),
            })
            .collect()
    }
}

fn segments(input: &str) -> Vec<Segment> {
    let batch = segment(
        input,
        None,
        InputState::Complete,
        &crate::utils::standard(),
        "",
    )
    .unwrap_or_else(|error| {
        panic!("Preparation fixture was rejected by Core.\nInput:\n{input}\nActual: {error:#?}")
    });
    for segment in &batch.segments {
        assert!(
            !matches!(segment.content, SegmentContent::Rejected(_)),
            "Preparation fixture was rejected by Core.\nInput:\n{input}\nActual: {segment:#?}"
        );
    }
    batch.segments
}

fn prepared(input: &str) -> Prepared {
    Prepared(
        segments(input)
            .iter()
            .map(|segment| {
                prepare_segment(segment).unwrap_or_else(|error| {
                    panic!("Preparation rejected valid input.\nInput:\n{input}\nActual: {error:#?}")
                })
            })
            .collect(),
    )
}

fn visible_text(nodes: &[Located<InlineNode>]) -> String {
    nodes
        .iter()
        .map(|node| match &node.value {
            InlineNode::Text(text) | InlineNode::Code(text) => text.clone(),
            InlineNode::Emphasis(content) | InlineNode::Strong(content) => visible_text(content),
            InlineNode::Link(link) => visible_text(&link.content),
        })
        .collect()
}

fn section_headings(document: &Prepared) -> Vec<&RenderSectionHeading> {
    document
        .blocks()
        .into_iter()
        .filter_map(|block| match &block.value {
            RenderBlockNode::SectionHeading(heading) => Some(heading),
            _ => None,
        })
        .collect()
}

fn assert_section(
    section: &RenderSectionHeading,
    id: &str,
    level: HeadingLevel,
    fold: SectionFold,
    title: &str,
) {
    assert_eq!(section.id.as_str(), id);
    assert_eq!(section.level, level);
    assert_eq!(section.fold, fold);
    assert_eq!(visible_text(&section.content), title);
}

#[test]
fn title_and_sections_keep_ids_order_and_three_distinct_fold_states() {
    let input = "# 記事タイトル\n\n## 親節\n\n### 通常\n\n### v 開く\n\n### > 閉じる\n";
    let document = prepared(input);
    assert_eq!(
        document
            .0
            .iter()
            .map(|segment| segment.index)
            .collect::<Vec<_>>(),
        [0, 1, 2, 3, 4]
    );
    let RenderBlockNode::Title(title) = &document.blocks()[0].value else {
        panic!("h1 must remain the article title: {document:#?}");
    };
    assert_eq!(visible_text(&title.content), "記事タイトル");
    assert_eq!(title.fold, SectionFold::None);
    let sections = section_headings(&document);
    assert_eq!(sections.len(), 4);
    assert_section(
        sections[0],
        "section-01",
        HeadingLevel::H2,
        SectionFold::None,
        "親節",
    );
    for (child, (id, fold, title, state_name)) in sections[1..].iter().zip([
        ("section-01-01", SectionFold::None, "通常", "none"),
        ("section-01-02", SectionFold::Open, "開く", "open"),
        ("section-01-03", SectionFold::Closed, "閉じる", "closed"),
    ]) {
        assert_section(child, id, HeadingLevel::H3, fold, title);
        assert_eq!(child.fold.as_str(), state_name);
    }
}

#[test]
fn orphan_h3_headings_remain_independent_root_sections() {
    let document = prepared("### 孤立した節\n\n### v 開いた孤立節\n");
    let sections = section_headings(&document);
    assert_eq!(sections.len(), 2);
    for (section, (id, fold, title)) in sections.iter().zip([
        ("section-01", SectionFold::None, "孤立した節"),
        ("section-02", SectionFold::Open, "開いた孤立節"),
    ]) {
        assert_section(section, id, HeadingLevel::H3, fold, title);
    }
    assert!(
        !document
            .blocks()
            .iter()
            .any(|block| matches!(block.value, RenderBlockNode::Title(_)))
    );
}

fn single_code(document: &Prepared) -> &RenderCodeBlock {
    assert_eq!(document.blocks().len(), 1);
    let RenderBlockNode::CodeBlock(code) = &document.blocks()[0].value else {
        panic!("Expected a prepared code block: {document:#?}");
    };
    code
}

fn assert_highlighted_tokens(code: &RenderCodeBlock, expected_language: CodeLanguage) {
    let CodeHighlighting::Highlighted { language, tokens } = &code.highlighting else {
        panic!("Known language must be highlighted: {code:#?}");
    };
    assert_eq!(*language, expected_language);
    assert!(
        !tokens.is_empty(),
        "Highlighting lost all tokens: {code:#?}"
    );
    let allowed_roles = [
        "comment",
        "keyword",
        "string",
        "function",
        "type",
        "property",
        "variable",
        "punctuation",
    ];
    for token in tokens {
        assert!(allowed_roles.contains(&token.role.as_str()), "{token:#?}");
        assert!(
            token.start < token.end && token.end <= code.value.len(),
            "{code:#?}"
        );
        assert!(code.value.is_char_boundary(token.start), "{code:#?}");
        assert!(code.value.is_char_boundary(token.end), "{code:#?}");
    }
    assert!(
        tokens.windows(2).all(|pair| pair[0].end <= pair[1].start),
        "Token ranges overlap or are out of order: {code:#?}"
    );
}

#[test]
fn known_code_languages_preserve_utf8_source_and_ordered_role_token_ranges() {
    for (name, language, body) in [
        (
            "rust",
            CodeLanguage::Rust,
            "// 日本語コメント\nfn greet() {\n    let message = \"こんにちは🌱\";\n    println!(\"{}\", message);\n}",
        ),
        (
            "typescript",
            CodeLanguage::TypeScript,
            "// 日本語コメント\nexport function greet(name: string): string {\n  return `こんにちは、${name}🌱`;\n}",
        ),
    ] {
        let input = format!("```{name}\n{body}\n```\n");
        let document = prepared(&input);
        let code = single_code(&document);
        assert_eq!(code.language, name);
        assert_eq!(code.value, body);
        assert_highlighted_tokens(code, language);
    }
}

#[test]
fn paragraph_soft_breaks_are_copied_without_affecting_code_tokens() {
    let body = "const greeting = \"こんにちは\";\n// preserved";
    let code_source = format!("```typescript\n{body}\n```\n");
    let source = format!("前\n後\n\n{code_source}");
    let structured = segments(&source);
    let document = prepared(&source);
    assert_eq!(document.blocks().len(), 2);
    let RenderBlockNode::Paragraph(paragraph) = &document.blocks()[0].value else {
        panic!("Expected a prepared paragraph: {document:#?}");
    };
    let SegmentContent::Block(Located {
        value: yomilo_core::BlockNode::Paragraph(original),
        ..
    }) = &structured[0].content
    else {
        panic!("Expected a structured paragraph: {structured:#?}");
    };
    assert_eq!(paragraph, original);
    assert_eq!(visible_text(&paragraph.content), "前\n後");
    let RenderBlockNode::CodeBlock(code) = &document.blocks()[1].value else {
        panic!("Expected a prepared code block: {document:#?}");
    };
    assert_eq!(code.value, body);
    assert_highlighted_tokens(code, CodeLanguage::TypeScript);
    let standalone = prepared(&code_source);
    assert_eq!(code, single_code(&standalone));
}

#[test]
fn representative_language_aliases_and_new_languages_are_highlighted() {
    for (name, body) in [
        ("py", "def greet():\n    return \"hello\""),
        ("tsx", "export const greeting = <div>Hello</div>;"),
        ("php", "<?php function greet() { return \"hello\"; }"),
        ("swift", "func greet() -> String { return \"hello\" }"),
        ("yml", "greeting: \"hello\""),
    ] {
        let input = format!("```{name}\n{body}\n```\n");
        let document = prepared(&input);
        let code = single_code(&document);
        assert_eq!(code.language, name);
        assert_eq!(code.value, body);
        let CodeHighlighting::Highlighted { tokens, .. } = &code.highlighting else {
            panic!("Supported language must be highlighted.\nInput:\n{input}\nActual: {code:#?}");
        };
        assert!(
            !tokens.is_empty(),
            "Supported language produced no highlighting tokens.\nInput:\n{input}\nActual: {code:#?}"
        );
    }
}

#[test]
fn unknown_code_language_succeeds_as_plain_without_losing_source() {
    let body = "未知言語でも本文を保持する🌱";
    for name in ["zzz", "yomilo-test-unknown-language"] {
        let input = format!("```{name}\n{body}\n```\n");
        let document = prepared(&input);
        let code = single_code(&document);
        assert_eq!(code.language, name);
        assert_eq!(code.value, body);
        assert_eq!(
            code.highlighting,
            CodeHighlighting::Plain {
                reason: PlainCodeReason::UnknownLanguage
            },
            "Unknown language must remain plain.\nInput:\n{input}\nActual: {code:#?}"
        );
    }
}

#[test]
fn explicit_plain_language_names_preserve_source_and_explicit_reason() {
    for name in ["text", "plain", "plaintext"] {
        let body = "色付けしない本文🌱";
        let input = format!("```{name}\n{body}\n```\n");
        let document = prepared(&input);
        let code = single_code(&document);
        assert_eq!(code.language, name);
        assert_eq!(code.value, body);
        assert_eq!(
            code.highlighting,
            CodeHighlighting::Plain {
                reason: PlainCodeReason::ExplicitPlain
            }
        );
    }
}

#[test]
fn code_group_keeps_label_index_code_pairing_and_order() {
    let input = ":::code-group\n```bash npm\nnpm install package\n```\n```text manual\n手動の説明\n```\n:::\n";
    let document = prepared(input);
    assert_eq!(document.blocks().len(), 1);
    let group = render_directive(&document.blocks()[0].value, "code-group");
    let RenderDirectiveContent::CodeEntries(entries) = &group.content else {
        panic!("CodeGroup lost its entries: {document:#?}");
    };
    assert_eq!(
        entries
            .iter()
            .map(|entry| (
                entry.value.index,
                entry.value.label.as_str(),
                entry.value.code.language.as_str(),
                entry.value.code.value.as_str(),
            ))
            .collect::<Vec<_>>(),
        [
            (0, "npm", "bash", "npm install package"),
            (1, "manual", "text", "手動の説明"),
        ]
    );
}

#[test]
fn directive_attributes_and_text_content_reach_the_render_directive_unchanged() {
    let body = "<svg viewBox=\"0 0 10 10\"><rect id=\"shape\" width=\"10\" height=\"10\"/></svg>";
    let input = format!(
        ":::svg{{alt=\"図\" zoom}}\n{body}\n:::\n\n::url-card{{href=\"https://example.com/\"}}\n"
    );
    let document = prepared(&input);
    let svg = render_directive(&document.blocks()[0].value, "svg");
    assert_eq!(
        (
            render_attribute(svg, "alt"),
            render_attribute(svg, "zoom"),
            &svg.content
        ),
        (
            Some(&AttributeValue::String("図".to_owned())),
            Some(&AttributeValue::Boolean(true)),
            &RenderDirectiveContent::Text(body.to_owned())
        )
    );
    let card = render_directive(&document.blocks()[1].value, "url-card");
    assert_eq!(
        render_attribute(card, "href"),
        Some(&AttributeValue::String("https://example.com/".to_owned()))
    );
}
