use wasm_bindgen::prelude::*;
use yomilo_core::json::{self, JsonApiError};
use yomilo_tools::json::{self as tools, ToolJsonError};

#[wasm_bindgen(js_name = segment)]
pub fn segment(
    source: &str,
    cursor_json: &str,
    input: &str,
    syntax_json: &str,
    id_prefix: &str,
) -> Result<String, JsError> {
    json::segment_json(source, cursor_json, input, syntax_json, id_prefix).map_err(js_error)
}

#[wasm_bindgen(js_name = prepareSegment)]
pub fn prepare_segment(segment_json: &str) -> Result<String, JsError> {
    json::prepare_segment_json(segment_json).map_err(js_error)
}

#[wasm_bindgen(js_name = formatSource)]
pub fn format_source(source: &str, syntax_json: &str) -> Result<String, JsError> {
    json::format_source(source, syntax_json).map_err(js_error)
}

#[wasm_bindgen(js_name = checkCanonical)]
pub fn check_canonical(source: &str, syntax_json: &str) -> Result<String, JsError> {
    json::check_canonical_json(source, syntax_json).map_err(js_error)
}

#[wasm_bindgen(js_name = checkSvg)]
pub fn check_svg(text: &str) -> Result<String, JsError> {
    tools::check_svg_json(text).map_err(tool_error)
}

#[wasm_bindgen(js_name = namespaceSvg)]
pub fn namespace_svg(svg_json: &str, prefix: &str) -> Result<String, JsError> {
    tools::namespace_svg_json(svg_json, prefix).map_err(tool_error)
}

#[wasm_bindgen(js_name = checkMediaDelivery)]
pub fn check_media_delivery(delivery_json: &str, kind: &str) -> Result<(), JsError> {
    tools::check_media_delivery_json(delivery_json, kind).map_err(tool_error)
}

#[wasm_bindgen(js_name = checkPageFetch)]
pub fn check_page_fetch(fetch_json: &str) -> Result<(), JsError> {
    tools::check_page_fetch_json(fetch_json).map_err(tool_error)
}

#[wasm_bindgen(js_name = checkTweetState)]
pub fn check_tweet_state(state_json: &str) -> Result<(), JsError> {
    tools::check_tweet_state_json(state_json).map_err(tool_error)
}

#[wasm_bindgen(js_name = interpretPageTitle)]
pub fn interpret_page_title(html: &str) -> Result<String, JsError> {
    tools::interpret_page_title_json(html).map_err(tool_error)
}

#[wasm_bindgen(js_name = interpretTweetResult)]
pub fn interpret_tweet_result(id: &str, json: &str) -> Result<String, JsError> {
    tools::interpret_tweet_result_json(id, json).map_err(tool_error)
}

fn js_error(error: JsonApiError) -> JsError {
    JsError::new(
        &serde_json::to_string(&error).expect("JSON API errors contain only serializable data"),
    )
}

fn tool_error(error: ToolJsonError) -> JsError {
    JsError::new(&error.message)
}
