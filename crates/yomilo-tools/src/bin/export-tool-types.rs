use std::{error::Error, path::PathBuf};
use ts_rs::{Config, TS};
use yomilo_tools::{FetchState, MediaDelivery, MediaKind, PageFetch, SvgCheck, TweetState};

fn main() -> Result<(), Box<dyn Error>> {
    let output = std::env::args_os()
        .nth(1)
        .map(PathBuf::from)
        .ok_or("Usage: export-tool-types <output-directory>")?;
    let config = Config::new()
        .with_out_dir(output)
        .with_large_int("number")
        .with_import_extension(Some("js".to_owned()));
    SvgCheck::export_all(&config)?;
    MediaDelivery::export_all(&config)?;
    MediaKind::export_all(&config)?;
    FetchState::<String>::export_all(&config)?;
    PageFetch::export_all(&config)?;
    TweetState::export_all(&config)?;
    Ok(())
}
