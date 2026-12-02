use yomilo_core::{
    AttributeValue, BlockNode, Directive, DirectiveContent, Located, Ratio, RenderAttributeValue,
    RenderBlockNode, RenderDirective, RenderDirectiveContent, ValidatedSvg,
};

pub fn directive<'a>(block: &'a BlockNode, name: &str) -> &'a Directive {
    match block {
        BlockNode::Directive(directive) if directive.name == name => directive,
        other => panic!("Expected directive {name}, got: {other:?}"),
    }
}

pub fn is_directive(block: &BlockNode, name: &str) -> bool {
    matches!(block, BlockNode::Directive(directive) if directive.name == name)
}

pub fn attribute<'a>(directive: &'a Directive, name: &str) -> Option<&'a AttributeValue> {
    directive
        .attributes
        .iter()
        .find(|attribute| attribute.name == name)
        .map(|attribute| &attribute.value)
}

pub fn string<'a>(directive: &'a Directive, name: &str) -> Option<&'a str> {
    match attribute(directive, name)? {
        AttributeValue::String(value)
        | AttributeValue::Image(value)
        | AttributeValue::Video(value)
        | AttributeValue::Page(value)
        | AttributeValue::Tweet(value) => Some(value),
        other => panic!("Attribute {name} is not string-like: {other:?}"),
    }
}

pub fn flag(directive: &Directive, name: &str) -> bool {
    match attribute(directive, name) {
        Some(AttributeValue::Boolean(value)) => *value,
        other => panic!("Attribute {name} is not boolean: {other:?}"),
    }
}

pub fn ratio(directive: &Directive, name: &str) -> Option<Ratio> {
    match attribute(directive, name)? {
        AttributeValue::Ratio(value) => Some(*value),
        other => panic!("Attribute {name} is not a ratio: {other:?}"),
    }
}

pub fn blocks(directive: &Directive) -> &[Located<BlockNode>] {
    match &directive.content {
        DirectiveContent::Blocks(blocks) => blocks,
        other => panic!("Expected block content, got: {other:?}"),
    }
}

pub fn render_directive<'a>(block: &'a RenderBlockNode, name: &str) -> &'a RenderDirective {
    match block {
        RenderBlockNode::Directive(directive) if directive.name == name => directive,
        other => panic!("Expected render directive {name}, got: {other:?}"),
    }
}

pub fn render_attribute<'a>(
    directive: &'a RenderDirective,
    name: &str,
) -> Option<&'a RenderAttributeValue> {
    directive
        .attributes
        .iter()
        .find(|attribute| attribute.name == name)
        .map(|attribute| &attribute.value)
}

pub fn svg_body(directive: &Directive) -> &ValidatedSvg {
    match &directive.content {
        DirectiveContent::Svg(svg) => svg,
        other => panic!("Expected SVG content, got: {other:?}"),
    }
}

pub fn render_svg_body(directive: &RenderDirective) -> &ValidatedSvg {
    match &directive.content {
        RenderDirectiveContent::Svg(svg) => svg,
        other => panic!("Expected rendered SVG content, got: {other:?}"),
    }
}
