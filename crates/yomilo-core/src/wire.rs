use crate::Ratio;
use serde::{Deserialize, Deserializer, de::Error};

impl<'de> Deserialize<'de> for Ratio {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        struct Dimensions {
            width: u32,
            height: u32,
        }
        let dimensions = Dimensions::deserialize(deserializer)?;
        if dimensions.width == 0 || dimensions.height == 0 {
            return Err(D::Error::custom("Ratio dimensions must be positive"));
        }
        Ok(Self {
            width: dimensions.width,
            height: dimensions.height,
        })
    }
}
