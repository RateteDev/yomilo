use crate::{MediaDelivery, MediaKind, PageFetch, SvgCheck, TweetState, ValidatedSvg};
use serde::{Deserialize, Serialize};
use std::{error::Error, fmt};

const MAX_SAFE_INTEGER: u64 = (1_u64 << 53) - 1;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ToolJsonErrorKind {
    InvalidInput,
    Rejected,
    Serialization,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolInputLocation {
    pub line: usize,
    pub column: usize,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolJsonError {
    pub kind: ToolJsonErrorKind,
    pub message: String,
    pub input_location: Option<ToolInputLocation>,
}

impl fmt::Display for ToolJsonError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}
impl Error for ToolJsonError {}

pub fn check_svg_json(text: &str) -> Result<String, ToolJsonError> {
    serialize(&SvgCheck::from(crate::check_svg(text)))
}

pub fn namespace_svg_json(svg_json: &str, prefix: &str) -> Result<String, ToolJsonError> {
    let svg: ValidatedSvg = parse_input(svg_json)?;
    serialize(&crate::namespace_svg(&svg, prefix).map_err(rejected)?)
}

pub fn check_media_delivery_json(delivery_json: &str, kind: &str) -> Result<(), ToolJsonError> {
    let delivery: MediaDelivery = parse_input(delivery_json)?;
    let kind: MediaKind = serde_json::from_value(serde_json::Value::String(kind.to_owned()))
        .map_err(|error| simple_error(ToolJsonErrorKind::InvalidInput, error.to_string()))?;
    crate::check_media_delivery(&delivery, kind).map_err(rejected)
}

pub fn check_page_fetch_json(fetch_json: &str) -> Result<(), ToolJsonError> {
    let fetch: PageFetch = parse_input(fetch_json)?;
    crate::check_page_fetch(&fetch).map_err(rejected)
}

pub fn check_tweet_state_json(state_json: &str) -> Result<(), ToolJsonError> {
    let state: TweetState = parse_input(state_json)?;
    crate::check_tweet_state(&state).map_err(rejected)
}

pub fn interpret_page_title_json(html: &str) -> Result<String, ToolJsonError> {
    serialize(&crate::interpret_page_title(html))
}

pub fn interpret_tweet_result_json(id: &str, json: &str) -> Result<String, ToolJsonError> {
    serialize(&crate::interpret_tweet_result(id, json))
}

fn parse_input<T: Serialize + for<'de> Deserialize<'de>>(json: &str) -> Result<T, ToolJsonError> {
    let value: T = serde_json::from_str(json).map_err(|error| ToolJsonError {
        input_location: Some(ToolInputLocation {
            line: error.line(),
            column: error.column(),
        }),
        ..simple_error(ToolJsonErrorKind::InvalidInput, error.to_string())
    })?;
    serialize(&value)
        .map_err(|error| simple_error(ToolJsonErrorKind::InvalidInput, error.message))?;
    Ok(value)
}

fn serialize(value: &impl Serialize) -> Result<String, ToolJsonError> {
    let value = serde_json::to_value(value)
        .map_err(|error| simple_error(ToolJsonErrorKind::Serialization, error.to_string()))?;
    if !safe_numbers(&value) {
        return Err(simple_error(
            ToolJsonErrorKind::Serialization,
            "JSON integers must fit JavaScript's exact integer range".to_owned(),
        ));
    }
    serde_json::to_string(&value)
        .map_err(|error| simple_error(ToolJsonErrorKind::Serialization, error.to_string()))
}

fn safe_numbers(value: &serde_json::Value) -> bool {
    match value {
        serde_json::Value::Number(number) => {
            number.as_u64().is_some_and(|v| v <= MAX_SAFE_INTEGER)
                || number
                    .as_i64()
                    .is_some_and(|v| v.unsigned_abs() <= MAX_SAFE_INTEGER)
        }
        serde_json::Value::Array(values) => values.iter().all(safe_numbers),
        serde_json::Value::Object(values) => values.values().all(safe_numbers),
        _ => true,
    }
}

fn rejected(message: String) -> ToolJsonError {
    simple_error(ToolJsonErrorKind::Rejected, message)
}

fn simple_error(kind: ToolJsonErrorKind, message: String) -> ToolJsonError {
    ToolJsonError {
        kind,
        message,
        input_location: None,
    }
}
