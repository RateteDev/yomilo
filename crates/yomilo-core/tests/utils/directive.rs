use yomilo_core::{
    AttributeValue, BlockNode, Directive, DirectiveContent, Located, Ratio, RenderBlockNode,
    RenderDirective,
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
        AttributeValue::String(value) => Some(value),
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

pub fn text(directive: &Directive) -> &str {
    match &directive.content {
        DirectiveContent::Text(text) => text,
        other => panic!("Expected text content, got: {other:?}"),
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
) -> Option<&'a AttributeValue> {
    directive
        .attributes
        .iter()
        .find(|attribute| attribute.name == name)
        .map(|attribute| &attribute.value)
}
