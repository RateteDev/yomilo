use yomilo_core::Syntax;

pub fn standard() -> Syntax {
    serde_json::from_str(include_str!("../fixtures/syntax.json")).expect("valid syntax fixture")
}
