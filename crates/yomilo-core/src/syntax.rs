use std::collections::BTreeSet;

#[derive(Clone, Debug, Default, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct Syntax {
    pub directives: Vec<DirectiveSyntax>,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct DirectiveSyntax {
    pub name: String,
    pub content: ContentKind,
    pub attributes: Vec<AttributeSyntax>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum ContentKind {
    None,
    Markdown,
    Text,
    Svg,
    CodeEntries,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct AttributeSyntax {
    pub name: String,
    #[serde(rename = "type")]
    pub kind: AttributeKind,
    pub required: bool,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum AttributeKind {
    String,
    Boolean,
    Ratio,
    Reference,
    Url,
    Image,
    Video,
    Page,
    Tweet,
}

const RESERVED_NAMES: &[&str] = &["section", "code-block", "table"];

fn directive_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('-')
        && !name.ends_with('-')
        && !name.contains("--")
        && name
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte == b'-')
}

fn attribute_name(name: &str) -> bool {
    name.as_bytes().first().is_some_and(u8::is_ascii_lowercase)
        && name
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
}

pub fn id_prefix_is_valid(prefix: &str) -> bool {
    prefix.is_empty()
        || (prefix.as_bytes()[0].is_ascii_alphabetic()
            && prefix
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_'))
}

impl Syntax {
    pub fn validate(&self) -> Result<(), String> {
        let mut names = BTreeSet::new();
        for directive in &self.directives {
            let name = directive.name.as_str();
            if !directive_name(name) {
                return Err(format!(
                    "Directive name '{name}' must be lowercase letters joined by single hyphens"
                ));
            }
            if !names.insert(name) {
                return Err(format!("Directive '{name}' is declared twice"));
            }
            if RESERVED_NAMES.contains(&name) {
                return Err(format!(
                    "Directive name '{name}' is reserved for reference IDs of Markdown elements"
                ));
            }
            let mut attributes = BTreeSet::new();
            for attribute in &directive.attributes {
                let attribute_name_text = attribute.name.as_str();
                if !attribute_name(attribute_name_text) {
                    return Err(format!(
                        "Attribute name '{attribute_name_text}' of directive '{name}' must be lowercase letters, digits and hyphens"
                    ));
                }
                if !attributes.insert(attribute_name_text) {
                    return Err(format!(
                        "Attribute '{attribute_name_text}' of directive '{name}' is declared twice"
                    ));
                }
                if attribute.required && attribute.kind == AttributeKind::Boolean {
                    return Err(format!(
                        "Boolean attribute '{attribute_name_text}' of directive '{name}' cannot be required"
                    ));
                }
            }
        }
        Ok(())
    }
}
