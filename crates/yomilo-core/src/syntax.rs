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
    Reference,
    Url,
}

const BUILT_IN: &[&str] = &[
    "callout",
    "code-group",
    "svg",
    "image",
    "video",
    "url-card",
    "tweet-card",
];

fn identifier(name: &str) -> bool {
    name.as_bytes().first().is_some_and(u8::is_ascii_lowercase)
        && name
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
}

impl Syntax {
    pub fn validate(&self) -> Result<(), String> {
        let mut names = BTreeSet::new();
        for directive in &self.directives {
            if !identifier(&directive.name) || directive.name.contains("--") {
                return Err(format!(
                    "Directive name '{}' must be lowercase letters, digits and single hyphens",
                    directive.name
                ));
            }
            if BUILT_IN.contains(&directive.name.as_str()) {
                return Err(format!(
                    "Directive '{}' is already built in",
                    directive.name
                ));
            }
            if !names.insert(directive.name.as_str()) {
                return Err(format!("Directive '{}' is declared twice", directive.name));
            }
            let mut attributes = BTreeSet::new();
            for attribute in &directive.attributes {
                if !identifier(&attribute.name) {
                    return Err(format!(
                        "Attribute name '{}' of directive '{}' must be lowercase letters, digits and hyphens",
                        attribute.name, directive.name
                    ));
                }
                if !attributes.insert(attribute.name.as_str()) {
                    return Err(format!(
                        "Attribute '{}' of directive '{}' is declared twice",
                        attribute.name, directive.name
                    ));
                }
                if attribute.required && attribute.kind == AttributeKind::Boolean {
                    return Err(format!(
                        "Boolean attribute '{}' of directive '{}' cannot be required",
                        attribute.name, directive.name
                    ));
                }
            }
        }
        Ok(())
    }
}
