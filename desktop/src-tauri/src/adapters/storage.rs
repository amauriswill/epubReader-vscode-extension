use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

use crate::domain::types::{
    BookmarkItem, EpubError, HighlightItem, ReaderPrefs, ReaderPreset, ReadingProgress,
};

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoreData {
    default_prefs: Option<ReaderPrefs>,
    custom_presets: Vec<ReaderPreset>,
    books: HashMap<String, BookState>,
}

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BookState {
    progress: ReadingProgress,
    prefs: Option<ReaderPrefs>,
    bookmarks: Vec<BookmarkItem>,
    highlights: Vec<HighlightItem>,
}

pub struct DesktopStorage {
    file_path: PathBuf,
    data: StoreData,
}

impl DesktopStorage {
    pub fn load(app_data_dir: PathBuf) -> Self {
        let _ = fs::create_dir_all(&app_data_dir);
        let file_path = app_data_dir.join("shelfpub-state.json");
        let data = fs::read_to_string(&file_path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        Self { file_path, data }
    }

    fn persist(&self) -> Result<(), EpubError> {
        let json = serde_json::to_string(&self.data)
            .map_err(|e| EpubError::Storage(e.to_string()))?;
        fs::write(&self.file_path, json)?;
        Ok(())
    }

    pub fn builtin_presets() -> Vec<ReaderPreset> {
        vec![
            ReaderPreset {
                id: "builtin:default".into(),
                name: "Default".into(),
                builtin: true,
                prefs: ReaderPrefs::default(),
            },
            ReaderPreset {
                id: "builtin:focused-ruler".into(),
                name: "Focused Ruler".into(),
                builtin: true,
                prefs: ReaderPrefs {
                    theme: "sepia".into(),
                    reading_ruler: true,
                    ..ReaderPrefs::default()
                },
            },
            ReaderPreset {
                id: "builtin:opendyslexic".into(),
                name: "OpenDyslexic".into(),
                builtin: true,
                prefs: ReaderPrefs {
                    font_family: "opendyslexic".into(),
                    line_height: 2.0,
                    view_mode: "single-page".into(),
                    ..ReaderPrefs::default()
                },
            },
        ]
    }

    pub fn all_presets(&self) -> Vec<ReaderPreset> {
        let mut all = Self::builtin_presets();
        all.extend(self.data.custom_presets.clone());
        all
    }

    pub fn get_progress(&self, book_key: &str) -> ReadingProgress {
        self.data
            .books
            .get(book_key)
            .map(|b| b.progress.clone())
            .unwrap_or_default()
    }

    pub fn save_progress(&mut self, book_key: &str, progress: ReadingProgress) -> Result<(), EpubError> {
        self.data.books.entry(book_key.to_string()).or_default().progress = progress;
        self.persist()
    }

    pub fn get_book_prefs(&self, book_key: &str) -> ReaderPrefs {
        self.data
            .books
            .get(book_key)
            .and_then(|b| b.prefs.clone())
            .or_else(|| self.data.default_prefs.clone())
            .unwrap_or_default()
    }

    pub fn save_book_prefs(&mut self, book_key: &str, prefs: ReaderPrefs) -> Result<(), EpubError> {
        self.data.books.entry(book_key.to_string()).or_default().prefs = Some(prefs);
        self.persist()
    }

    pub fn save_default_prefs(&mut self, book_key: &str, prefs: ReaderPrefs) -> Result<(), EpubError> {
        self.data.default_prefs = Some(prefs.clone());
        self.data.books.entry(book_key.to_string()).or_default().prefs = Some(prefs);
        self.persist()
    }

    pub fn get_bookmarks(&self, book_key: &str) -> Vec<BookmarkItem> {
        self.data
            .books
            .get(book_key)
            .map(|b| b.bookmarks.clone())
            .unwrap_or_default()
    }

    pub fn save_bookmarks(&mut self, book_key: &str, items: Vec<BookmarkItem>) -> Result<(), EpubError> {
        self.data.books.entry(book_key.to_string()).or_default().bookmarks = items;
        self.persist()
    }

    pub fn get_highlights(&self, book_key: &str) -> Vec<HighlightItem> {
        self.data
            .books
            .get(book_key)
            .map(|b| b.highlights.clone())
            .unwrap_or_default()
    }

    pub fn save_highlights(&mut self, book_key: &str, items: Vec<HighlightItem>) -> Result<(), EpubError> {
        self.data.books.entry(book_key.to_string()).or_default().highlights = items;
        self.persist()
    }
}
