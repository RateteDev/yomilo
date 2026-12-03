use serde_json::{Value, json};
use yomilo_tools::json::{ToolJsonErrorKind, check_svg_json, namespace_svg_json};

#[test]
fn invalid_svg_json_lists_each_problem_with_its_message_line_and_column() {
    let output = check_svg_json("<svg viewBox=\"0 0 10 10\">\n<script>alert(1)</script>\n</svg>")
        .expect("SVG check result was not serialized");
    let value: Value = serde_json::from_str(&output).expect("SVG check result is JSON");
    assert_eq!(value["kind"], json!("invalid"));
    let problem = &value["value"][0];
    assert_eq!(
        (
            problem["line"].clone(),
            problem["column"].clone(),
            problem["message"].is_string()
        ),
        (json!(2), json!(1), true),
        "{value:#}"
    );
}

#[test]
fn forged_validated_svg_json_is_refused_as_invalid_input() {
    let forged = json!({
        "source": "<svg><script>alert(1)</script></svg>",
        "elementNames": ["svg"],
        "attributeNames": []
    })
    .to_string();
    let error =
        namespace_svg_json(&forged, "yomilo-svg-001").expect_err("Forged SVG JSON was accepted");
    assert_eq!(error.kind, ToolJsonErrorKind::InvalidInput, "{error:#?}");
}
