use crate::{
    AttributeValue, Frontmatter, HeadingLevel, InlineNode, ListKind, Located, Paragraph,
    ReferenceId, RejectedSegment, SourceSpan, Table,
};
use std::{error::Error, fmt};

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct RenderSegment {
    pub index: usize,
    pub content: RenderSegmentContent,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "kebab-case")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum RenderSegmentContent {
    Frontmatter(Located<Frontmatter>),
    Block(Located<RenderBlockNode>),
    Rejected(RejectedSegment),
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum SectionFold {
    None,
    Open,
    Closed,
}

impl SectionFold {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::None => "none",
            Self::Open => "open",
            Self::Closed => "closed",
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct RenderSectionHeading {
    pub id: ReferenceId,
    pub level: HeadingLevel,
    pub fold: SectionFold,
    pub content: Vec<Located<InlineNode>>,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct RenderTitle {
    pub fold: SectionFold,
    pub content: Vec<Located<InlineNode>>,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "kebab-case")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum RenderBlockNode {
    Title(RenderTitle),
    SectionHeading(RenderSectionHeading),
    Paragraph(Paragraph),
    List(RenderList),
    Quote(RenderQuote),
    #[serde(rename = "code")]
    CodeBlock(RenderCodeBlock),
    Table(Table),
    ThematicBreak,
    Directive(RenderDirective),
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct RenderDirective {
    pub name: String,
    pub id: ReferenceId,
    pub attributes: Vec<RenderDirectiveAttribute>,
    pub content: RenderDirectiveContent,
    #[cfg_attr(feature = "typescript", ts(type = "unknown"))]
    pub data: serde_json::Value,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct RenderDirectiveAttribute {
    pub name: String,
    pub value: AttributeValue,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "kebab-case")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum RenderDirectiveContent {
    None,
    Blocks(Vec<Located<RenderBlockNode>>),
    Text(String),
    CodeEntries(Vec<Located<RenderCodeEntry>>),
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct RenderList {
    pub kind: ListKind,
    pub spread: bool,
    pub items: Vec<Located<RenderListItem>>,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct RenderListItem {
    pub spread: bool,
    pub blocks: Vec<Located<RenderBlockNode>>,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct RenderQuote {
    pub blocks: Vec<Located<RenderBlockNode>>,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct RenderCodeBlock {
    pub id: ReferenceId,
    #[serde(rename = "sourceLanguage")]
    pub language: String,
    pub value: String,
    pub highlighting: CodeHighlighting,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(
    tag = "kind",
    content = "value",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum CodeHighlighting {
    Highlighted {
        language: super::CodeLanguage,
        tokens: Vec<CodeToken>,
    },
    Plain {
        reason: PlainCodeReason,
    },
}

impl CodeHighlighting {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Highlighted { .. } => "highlighted",
            Self::Plain { .. } => "plain",
        }
    }
    pub fn tokens(&self) -> &[CodeToken] {
        match self {
            Self::Highlighted { tokens, .. } => tokens,
            Self::Plain { .. } => &[],
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "kebab-case")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum PlainCodeReason {
    NoLanguage,
    ExplicitPlain,
    UnknownLanguage,
    TokenizationFailed { message: String },
}

impl PlainCodeReason {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::NoLanguage => "no-language",
            Self::ExplicitPlain => "explicit-plain",
            Self::UnknownLanguage => "unknown-language",
            Self::TokenizationFailed { .. } => "tokenization-failed",
        }
    }
}

// TODO(role-detail): 将来はstring.double等の第2段を追加し、表示側が最長一致で上書きできる型へ拡張する。
#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum CodeRole {
    Comment,
    Keyword,
    String,
    Function,
    Type,
    Property,
    Variable,
    Punctuation,
}

impl CodeRole {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Comment => "comment",
            Self::Keyword => "keyword",
            Self::String => "string",
            Self::Function => "function",
            Self::Type => "type",
            Self::Property => "property",
            Self::Variable => "variable",
            Self::Punctuation => "punctuation",
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct CodeToken {
    pub start: usize,
    pub end: usize,
    pub role: CodeRole,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct RenderCodeEntry {
    pub index: usize,
    pub label: String,
    pub code: RenderCodeBlock,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(
    tag = "kind",
    content = "value",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum PreparationError {
    InvalidDocument { message: String, span: SourceSpan },
    MissingSyntax { syntax_name: String },
}

impl fmt::Display for PreparationError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidDocument { message, .. } => {
                write!(f, "Invalid structured document: {message}")
            }
            Self::MissingSyntax { syntax_name } => write!(
                f,
                "Selected code syntax {syntax_name:?} is missing from the embedded syntax set"
            ),
        }
    }
}

impl Error for PreparationError {}
