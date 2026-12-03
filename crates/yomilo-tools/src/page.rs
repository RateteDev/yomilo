use crate::media::{MediaDelivery, MediaKind, check_media_delivery};
use regex::Regex;
use std::sync::LazyLock;

#[derive(Clone, Debug, Default, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(
    tag = "state",
    content = "value",
    rename_all = "kebab-case",
    deny_unknown_fields
)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum FetchState<T> {
    Available(T),
    Missing,
    Failed {
        message: String,
    },
    #[default]
    NotRequested,
}

impl<T> FetchState<T> {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Available(_) => "available",
            Self::Missing => "missing",
            Self::Failed { .. } => "failed",
            Self::NotRequested => "not-requested",
        }
    }
}

#[derive(Clone, Debug, Default, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct PageFetch {
    pub title: FetchState<String>,
    pub icon: FetchState<MediaDelivery>,
}

pub fn check_page_fetch(fetch: &PageFetch) -> Result<(), String> {
    if let FetchState::Available(icon) = &fetch.icon {
        check_media_delivery(icon, MediaKind::Image)?;
    }
    Ok(())
}

fn pattern(source: &str) -> Regex {
    Regex::new(source).expect("static pattern")
}

static ENTITY: LazyLock<Regex> = LazyLock::new(|| pattern(r"(?i)&(#x[0-9a-f]+|#[0-9]+|[a-z]+);"));
static OG_TITLE: LazyLock<Regex> = LazyLock::new(|| {
    pattern(r#"(?i)<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']*?)["']"#)
});
static OG_TITLE_CONTENT_FIRST: LazyLock<Regex> = LazyLock::new(|| {
    pattern(r#"(?i)<meta[^>]+content=["']([^"']*?)["'][^>]+(?:property|name)=["']og:title["']"#)
});
static TITLE: LazyLock<Regex> = LazyLock::new(|| pattern(r"(?i)<title[^>]*>([^<]*)</title>"));

/// 正規表現で抜き出したHTMLの値に残る文字参照を戻す。戻さないとHTML描画が二重にエスケープする。
pub(crate) fn decode_entities(text: &str) -> String {
    ENTITY
        .replace_all(text, |captures: &regex::Captures<'_>| {
            let whole = &captures[0];
            let body = &captures[1];
            let decoded = if let Some(number) = body.strip_prefix('#') {
                let code = match number.strip_prefix(['x', 'X']) {
                    Some(hex) => u32::from_str_radix(hex, 16).ok(),
                    None => number.parse::<u32>().ok(),
                };
                code.filter(|code| *code > 0).and_then(char::from_u32)
            } else {
                match body.to_ascii_lowercase().as_str() {
                    "amp" => Some('&'),
                    "lt" => Some('<'),
                    "gt" => Some('>'),
                    "quot" => Some('"'),
                    "apos" => Some('\''),
                    "nbsp" => Some('\u{a0}'),
                    _ => None,
                }
            };
            decoded.map_or_else(|| whole.to_owned(), String::from)
        })
        .into_owned()
}

/// 取得したページのHTMLからURLカードの題名を読む。`og:title`を優先し、無ければ`<title>`を使う。
pub fn interpret_page_title(html: &str) -> Option<String> {
    if let Some(captures) = OG_TITLE
        .captures(html)
        .or_else(|| OG_TITLE_CONTENT_FIRST.captures(html))
    {
        return Some(decode_entities(&captures[1]));
    }
    let title = TITLE.captures(html)?.get(1)?.as_str().trim();
    (!title.is_empty()).then(|| decode_entities(title))
}
