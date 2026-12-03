use crate::media::{
    MediaDelivery, MediaDimensions, MediaKind, check_media_delivery, check_safe_reference,
};
use crate::page::decode_entities;
use serde_json::Value;

#[derive(Clone, Debug, Default, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(
    tag = "state",
    content = "value",
    rename_all = "kebab-case",
    deny_unknown_fields
)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum TweetState {
    Available(Box<TweetData>),
    Unavailable {
        reason: TweetUnavailableReason,
    },
    #[default]
    NotRequested,
}

impl TweetState {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Available(_) => "available",
            Self::Unavailable { .. } => "unavailable",
            Self::NotRequested => "not-requested",
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "kebab-case")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum TweetUnavailableReason {
    Missing,
    Failed { message: String },
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "kebab-case")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum TweetDateTime {
    Original(String),
    UnixSeconds(i64),
    UnixMilliseconds(i64),
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct TweetData {
    pub id: String,
    pub author: TweetAuthor,
    pub text: String,
    pub created_at: TweetDateTime,
    pub counts: TweetCounts,
    pub links: Vec<TweetLink>,
    pub media: Vec<TweetMedia>,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct TweetAuthor {
    pub name: String,
    pub handle: String,
    pub profile_href: String,
    pub avatar: Option<MediaDelivery>,
}

#[derive(Clone, Debug, Default, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct TweetCounts {
    pub replies: Option<u64>,
    pub reposts: Option<u64>,
    pub likes: Option<u64>,
    pub quotes: Option<u64>,
    pub views: Option<u64>,
    pub bookmarks: Option<u64>,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct TweetLink {
    // アダプタが元本文に対するUTF-8バイト範囲へ変換する。
    pub start: usize,
    pub end: usize,
    pub href: String,
}

#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct TweetMedia {
    pub kind: MediaKind,
    pub delivery: MediaDelivery,
    pub alt: Option<String>,
    pub dimensions: Option<MediaDimensions>,
    pub poster: Option<MediaDelivery>,
}

pub fn check_tweet_state(state: &TweetState) -> Result<(), String> {
    let TweetState::Available(tweet) = state else {
        return Ok(());
    };
    check_safe_reference(&tweet.author.profile_href, true)?;
    if let Some(avatar) = &tweet.author.avatar {
        check_media_delivery(avatar, MediaKind::Image)?;
    }
    let mut end = 0;
    for link in &tweet.links {
        if link.start < end
            || link.start >= link.end
            || link.end > tweet.text.len()
            || !tweet.text.is_char_boundary(link.start)
            || !tweet.text.is_char_boundary(link.end)
        {
            return Err("Tweet links must have ordered, nonoverlapping UTF-8 byte ranges within the original text".to_owned());
        }
        check_safe_reference(&link.href, true)?;
        end = link.end;
    }
    for media in &tweet.media {
        if media
            .dimensions
            .is_some_and(|dimensions| dimensions.width == 0 || dimensions.height == 0)
        {
            return Err("Tweet media dimensions must be positive".to_owned());
        }
        check_media_delivery(&media.delivery, media.kind)?;
        if let Some(poster) = &media.poster {
            check_media_delivery(poster, MediaKind::Image)?;
        }
    }
    Ok(())
}

/// Xの`tweet-result`の応答を読む。画像は参照で返し、埋め込むかは利用側が差し替えて決める。
pub fn interpret_tweet_result(id: &str, json: &str) -> TweetState {
    let failed = |message: String| TweetState::Unavailable {
        reason: TweetUnavailableReason::Failed { message },
    };
    let root: Value = match serde_json::from_str(json) {
        Ok(value) => value,
        Err(error) => return failed(format!("Invalid tweet result JSON: {error}")),
    };
    let str_of =
        |value: &Value, key: &str| value.get(key).and_then(Value::as_str).map(str::to_owned);
    let Some(user) = root.get("user").filter(|user| user.is_object()) else {
        return TweetState::Unavailable {
            reason: TweetUnavailableReason::Missing,
        };
    };
    if root.get("__typename").and_then(Value::as_str) == Some("TweetTombstone") {
        return TweetState::Unavailable {
            reason: TweetUnavailableReason::Missing,
        };
    }
    let (Some(name), Some(handle)) = (str_of(user, "name"), str_of(user, "screen_name")) else {
        return failed("Tweet result has no author name or handle".to_owned());
    };
    let Some(created_at) = str_of(&root, "created_at") else {
        return failed("Tweet result has no created_at".to_owned());
    };
    let reference = |url: String| MediaDelivery::Reference { reference: url };
    let count = |key: &str| Some(root.get(key).and_then(Value::as_u64).unwrap_or(0));
    let media = root
        .get("mediaDetails")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|item| {
            let url = str_of(item, "media_url_https")?;
            let size = |key: &str| {
                item.get("original_info")
                    .and_then(|info| info.get(key))
                    .and_then(Value::as_u64)
                    .and_then(|value| u32::try_from(value).ok())
                    .unwrap_or(0)
            };
            let (width, height) = (size("width"), size("height"));
            Some(TweetMedia {
                // 動画とGIFの`media_url_https`もプレビュー画像。動画として偽らない。
                kind: MediaKind::Image,
                delivery: reference(url),
                alt: str_of(item, "ext_alt_text"),
                dimensions: (width > 0 && height > 0).then_some(MediaDimensions { width, height }),
                poster: None,
            })
        })
        .collect();
    TweetState::Available(Box::new(TweetData {
        id: str_of(&root, "id_str").unwrap_or_else(|| id.to_owned()),
        author: TweetAuthor {
            profile_href: format!("https://x.com/{handle}"),
            avatar: str_of(user, "profile_image_url_https").map(reference),
            name,
            handle,
        },
        text: tweet_text(&root),
        created_at: TweetDateTime::Original(created_at),
        counts: TweetCounts {
            replies: count("conversation_count"),
            likes: count("favorite_count"),
            ..TweetCounts::default()
        },
        // TODO(engine-tweet-fields): 本文中のリンク範囲、認証、返信先、引用投稿は未対応。応答のentitiesから組み立てる。
        links: Vec::new(),
        media,
    }))
}

/// 短縮URLを表示用のURLへ戻し、添付を指す短縮URLは本文から外す。
fn tweet_text(root: &Value) -> String {
    let mut text = decode_entities(root.get("text").and_then(Value::as_str).unwrap_or_default());
    let entities = |key: &str| {
        root.get("entities")
            .and_then(|entities| entities.get(key))
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default()
    };
    for url in entities("urls") {
        if let (Some(short), Some(display)) = (
            url.get("url").and_then(Value::as_str),
            url.get("display_url").and_then(Value::as_str),
        ) {
            text = text.replacen(short, display, 1);
        }
    }
    for media in entities("media") {
        if let Some(short) = media.get("url").and_then(Value::as_str) {
            text = text.replacen(short, "", 1);
        }
    }
    text.trim().to_owned()
}
