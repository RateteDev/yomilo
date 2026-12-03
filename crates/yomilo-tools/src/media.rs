#[derive(Clone, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(
    tag = "kind",
    content = "value",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum MediaDelivery {
    Reference {
        reference: String,
    },
    Embedded {
        media_type: String,
        #[serde(with = "base64_bytes")]
        #[cfg_attr(feature = "typescript", ts(type = "string"))]
        bytes: Vec<u8>,
    },
}

impl MediaDelivery {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Reference { .. } => "reference",
            Self::Embedded { .. } => "embedded",
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub enum MediaKind {
    Image,
    Video,
}

impl MediaKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Image => "image",
            Self::Video => "video",
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS))]
pub struct MediaDimensions {
    pub width: u32,
    pub height: u32,
}

mod base64_bytes {
    use base64::{Engine, engine::general_purpose::STANDARD};
    use serde::{Deserialize, Deserializer, Serializer, de::Error};

    pub fn serialize<S: Serializer>(bytes: &[u8], serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&STANDARD.encode(bytes))
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Vec<u8>, D::Error> {
        STANDARD
            .decode(String::deserialize(deserializer)?)
            .map_err(D::Error::custom)
    }
}

pub fn check_media_delivery(delivery: &MediaDelivery, kind: MediaKind) -> Result<(), String> {
    match delivery {
        MediaDelivery::Reference { reference } => check_safe_reference(reference, false),
        MediaDelivery::Embedded { media_type, .. } => {
            let essence = media_type.split(';').next().expect("MIME essence").trim();
            let (major, minor) = essence
                .split_once('/')
                .ok_or_else(|| format!("Invalid media type {media_type:?}"))?;
            if !major.eq_ignore_ascii_case(kind.as_str())
                || minor.is_empty()
                || !minor
                    .bytes()
                    .all(|ch| ch.is_ascii_alphanumeric() || b"!#$%&'*+-.^_`|~".contains(&ch))
                || !media_type
                    .bytes()
                    .all(|ch| ch.is_ascii() && (!ch.is_ascii_control() || ch == b'\t'))
            {
                return Err(format!(
                    "Expected an {} MIME type, got {media_type:?}",
                    kind.as_str()
                ));
            }
            Ok(())
        }
    }
}

pub(crate) fn check_safe_reference(reference: &str, absolute: bool) -> Result<(), String> {
    yomilo_core::check_reference(reference, absolute).map_err(|message| {
        format!("Unsafe delivery or metadata reference {reference:?}: {message}")
    })
}
