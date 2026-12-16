use serde::{Deserialize, Serialize};
use std::fmt;

#[derive(Debug)]
pub enum EpubError {
    Io(std::io::Error),
    Zip(zip::result::ZipError),
    InvalidArchive(String),
    DrmEncrypted,
    ChapterOutOfRange { index: usize, total: usize },
    Storage(String),
}

impl fmt::Display for EpubError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Io(e) => write!(f, "I/O error: {e}"),
            Self::Zip(e) => write!(f, "ZIP error: {e}"),
            Self::InvalidArchive(msg) => write!(f, "Invalid EPUB: {msg}"),
            Self::DrmEncrypted => write!(f, "This EPUB appears to be DRM-encrypted and cannot be read."),
            Self::ChapterOutOfRange { index, total } => {
                write!(f, "Chapter index {index} out of range (0..{})", total.saturating_sub(1))
            }
            Self::Storage(msg) => write!(f, "Storage error: {msg}"),
        }
    }
}

impl std::error::Error for EpubError {}

impl From<std::io::Error> for EpubError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err)
    }
}

impl From<zip::result::ZipError> for EpubError {
    fn from(err: zip::result::ZipError) -> Self {
        Self::Zip(err)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubMetadata {
    pub title: String,
    pub creator: String,
    pub language: String,
    pub chapter_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubSpineItem {
    pub id: String,
    pub href: String,
    pub media_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubTocItem {
    pub title: String,
    pub href: String,
    pub fragment: Option<String>,
    pub chapter_index: usize,
    pub children: Vec<EpubTocItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubChapterContent {
    pub index: usize,
    pub title: String,
    pub href: String,
    pub html: String,
    pub markdown: String,
    pub word_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubSearchHit {
    pub chapter_index: usize,
    pub chapter_title: String,
    pub href: String,
    pub snippet: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubCacheStats {
    pub chapters: usize,
    pub assets: usize,
    pub asset_bytes: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookmarkItem {
    pub id: String,
    pub chapter: usize,
    pub chapter_title: String,
    pub scroll_ratio: f64,
    pub label: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HighlightItem {
    pub id: String,
    pub chapter: usize,
    pub chapter_title: String,
    pub text: String,
    pub note: String,
    pub color: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReaderPrefs {
    pub theme: String,
    pub font_size: u32,
    pub font_family: String,
    pub custom_font: String,
    pub max_width: u32,
    pub side_margin: f64,
    pub line_height: f64,
    pub view_mode: String,
    #[serde(default)]
    pub reading_ruler: bool,
}

impl Default for ReaderPrefs {
    fn default() -> Self {
        Self {
            theme: "light".into(),
            font_size: 18,
            font_family: "serif".into(),
            custom_font: String::new(),
            max_width: 680,
            side_margin: 270.0,
            line_height: 1.75,
            view_mode: "double-page".into(),
            reading_ruler: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReaderPreset {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub builtin: bool,
    pub prefs: ReaderPrefs,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadingProgress {
    pub chapter: usize,
    pub scroll_ratio: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookSessionPayload {
    pub book_path: String,
    pub metadata: EpubMetadata,
    pub toc: Vec<EpubTocItem>,
    pub initial_chapter: usize,
    pub initial_scroll_ratio: f64,
    pub prefs: ReaderPrefs,
    pub presets: Vec<ReaderPreset>,
    pub bookmarks: Vec<BookmarkItem>,
    pub highlights: Vec<HighlightItem>,
}
