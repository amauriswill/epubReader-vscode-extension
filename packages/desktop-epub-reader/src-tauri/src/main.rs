#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod epub;

use epub::{EpubBook, EpubChapterContent, EpubMetadata, EpubSearchHit, EpubTocItem};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::State;
use tauri_plugin_dialog::DialogExt;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReaderPrefs {
    pub theme: String,
    pub font_size: u32,
    pub font_family: String,
    pub custom_font: String,
    pub max_width: u32,
    pub side_margin: u32,
    pub line_height: f64,
    pub view_mode: String,
}

impl Default for ReaderPrefs {
    fn default() -> Self {
        Self {
            theme: "light".into(),
            font_size: 18,
            font_family: "serif".into(),
            custom_font: String::new(),
            max_width: 680,
            side_margin: 48,
            line_height: 1.75,
            view_mode: "scroll".into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BookProgress {
    pub chapter: usize,
    pub scroll_ratio: f64,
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
pub struct RecentBook {
    pub path: String,
    pub title: String,
    pub creator: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct PersistedStore {
    default_prefs: ReaderPrefs,
    book_prefs: HashMap<String, ReaderPrefs>,
    progress: HashMap<String, BookProgress>,
    bookmarks: HashMap<String, Vec<BookmarkItem>>,
    highlights: HashMap<String, Vec<HighlightItem>>,
    recent_books: Vec<RecentBook>,
}

struct AppState {
    book: Mutex<Option<EpubBook>>,
    store: Mutex<PersistedStore>,
    store_path: PathBuf,
}

impl AppState {
    fn load() -> Self {
        let base = std::env::var("APPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("."));
        let dir = base.join("com.amauriswill.epubreader");
        let _ = std::fs::create_dir_all(&dir);
        let store_path = dir.join("state.json");
        let store = std::fs::read_to_string(&store_path)
            .ok()
            .and_then(|s| serde_json::from_str::<PersistedStore>(&s).ok())
            .unwrap_or_default();
        Self {
            book: Mutex::new(None),
            store: Mutex::new(store),
            store_path,
        }
    }

    fn persist(&self, store: &PersistedStore) {
        if let Ok(json) = serde_json::to_string_pretty(store) {
            let _ = std::fs::write(&self.store_path, json);
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenBookPayload {
    path: String,
    metadata: EpubMetadata,
    toc: Vec<EpubTocItem>,
    initial_chapter: usize,
    initial_scroll_ratio: f64,
    prefs: ReaderPrefs,
    bookmarks: Vec<BookmarkItem>,
    highlights: Vec<HighlightItem>,
}

#[tauri::command]
fn get_recent_books(state: State<AppState>) -> Vec<RecentBook> {
    state.store.lock().map(|s| s.recent_books.clone()).unwrap_or_default()
}

#[tauri::command]
fn pick_and_open_epub(app: tauri::AppHandle, state: State<AppState>) -> Result<Option<OpenBookPayload>, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter("EPUB Books", &["epub"])
        .blocking_pick_file();
    let Some(fp) = picked else {
        return Ok(None);
    };
    let path_str = fp.to_string();
    open_epub_path(path_str, state).map(Some)
}

#[tauri::command]
fn open_epub_path(file_path: String, state: State<AppState>) -> Result<OpenBookPayload, String> {
    let book = EpubBook::open_file(&file_path).map_err(|e| e.to_string())?;
    let metadata = book.metadata.clone();
    let toc = book.toc.clone();

    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    let prog = store.progress.get(&file_path).cloned().unwrap_or_default();
    let safe_ch = prog.chapter.min(metadata.chapter_count.saturating_sub(1));
    let prefs = store
        .book_prefs
        .get(&file_path)
        .cloned()
        .unwrap_or_else(|| store.default_prefs.clone());
    let bookmarks = store.bookmarks.get(&file_path).cloned().unwrap_or_default();
    let highlights = store.highlights.get(&file_path).cloned().unwrap_or_default();

    store.recent_books.retain(|b| b.path != file_path);
    store.recent_books.insert(
        0,
        RecentBook {
            path: file_path.clone(),
            title: metadata.title.clone(),
            creator: metadata.creator.clone(),
        },
    );
    store.recent_books.truncate(12);
    state.persist(&store);

    *state.book.lock().map_err(|_| "Lock error")? = Some(book);

    Ok(OpenBookPayload {
        path: file_path,
        metadata,
        toc,
        initial_chapter: safe_ch,
        initial_scroll_ratio: prog.scroll_ratio,
        prefs,
        bookmarks,
        highlights,
    })
}

#[tauri::command]
fn read_chapter(index: usize, state: State<AppState>) -> Result<EpubChapterContent, String> {
    let mut guard = state.book.lock().map_err(|_| "Lock error")?;
    let book = guard.as_mut().ok_or("No book is currently open")?;
    book.read_chapter(index).map_err(|e| e.to_string())
}

#[tauri::command]
fn read_assets(paths: Vec<String>, state: State<AppState>) -> Result<HashMap<String, String>, String> {
    let mut guard = state.book.lock().map_err(|_| "Lock error")?;
    let book = guard.as_mut().ok_or("No book is currently open")?;
    let mut out = HashMap::new();
    for p in paths.into_iter().take(24) {
        if let Some(uri) = book.read_asset(&p) {
            out.insert(p, uri);
        }
    }
    Ok(out)
}

#[tauri::command]
fn search_epub(query: String, state: State<AppState>) -> Result<Vec<EpubSearchHit>, String> {
    let mut guard = state.book.lock().map_err(|_| "Lock error")?;
    let book = guard.as_mut().ok_or("No book is currently open")?;
    book.search(&query, 20).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_scroll(chapter: usize, scroll_ratio: f64, state: State<AppState>) -> Result<(), String> {
    let path = {
        let guard = state.book.lock().map_err(|_| "Lock error")?;
        let Some(book) = guard.as_ref() else { return Ok(()); };
        book.path.clone()
    };
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    store.progress.insert(
        path,
        BookProgress {
            chapter,
            scroll_ratio: scroll_ratio.clamp(0.0, 1.0),
        },
    );
    state.persist(&store);
    Ok(())
}

#[tauri::command]
fn save_prefs(prefs: ReaderPrefs, state: State<AppState>) -> Result<(), String> {
    let path = {
        let guard = state.book.lock().map_err(|_| "Lock error")?;
        let Some(book) = guard.as_ref() else { return Ok(()); };
        book.path.clone()
    };
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    store.book_prefs.insert(path, prefs);
    state.persist(&store);
    Ok(())
}

#[tauri::command]
fn set_default_prefs(prefs: ReaderPrefs, state: State<AppState>) -> Result<(), String> {
    let path = {
        let guard = state.book.lock().map_err(|_| "Lock error")?;
        guard.as_ref().map(|b| b.path.clone())
    };
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    store.default_prefs = prefs.clone();
    if let Some(p) = path {
        store.book_prefs.insert(p, prefs);
    }
    state.persist(&store);
    Ok(())
}

#[tauri::command]
fn export_prefs(app: tauri::AppHandle, prefs: ReaderPrefs) -> Result<bool, String> {
    let picked = app
        .dialog()
        .file()
        .set_file_name("epub-reader-preset.json")
        .add_filter("EPUB Reader Preset", &["json"])
        .blocking_save_file();
    let Some(fp) = picked else {
        return Ok(false);
    };
    let json = serde_json::to_string_pretty(&prefs).map_err(|e| e.to_string())?;
    std::fs::write(fp.to_string(), json).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
fn import_prefs(app: tauri::AppHandle, state: State<AppState>) -> Result<Option<ReaderPrefs>, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter("EPUB Reader Preset", &["json"])
        .blocking_pick_file();
    let Some(fp) = picked else {
        return Ok(None);
    };
    let raw = std::fs::read_to_string(fp.to_string()).map_err(|e| e.to_string())?;
    let parsed: ReaderPrefs = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    save_prefs(parsed.clone(), state)?;
    Ok(Some(parsed))
}

#[tauri::command]
fn add_bookmark(bookmark: BookmarkItem, state: State<AppState>) -> Result<Vec<BookmarkItem>, String> {
    let path = {
        let guard = state.book.lock().map_err(|_| "Lock error")?;
        guard.as_ref().ok_or("No book open")?.path.clone()
    };
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    let list = store.bookmarks.entry(path).or_default();
    list.insert(0, bookmark);
    let out = list.clone();
    state.persist(&store);
    Ok(out)
}

#[tauri::command]
fn remove_bookmark(id: String, state: State<AppState>) -> Result<Vec<BookmarkItem>, String> {
    let path = {
        let guard = state.book.lock().map_err(|_| "Lock error")?;
        guard.as_ref().ok_or("No book open")?.path.clone()
    };
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    let list = store.bookmarks.entry(path).or_default();
    list.retain(|b| b.id != id);
    let out = list.clone();
    state.persist(&store);
    Ok(out)
}

#[tauri::command]
fn add_highlight(highlight: HighlightItem, state: State<AppState>) -> Result<Vec<HighlightItem>, String> {
    let path = {
        let guard = state.book.lock().map_err(|_| "Lock error")?;
        guard.as_ref().ok_or("No book open")?.path.clone()
    };
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    let list = store.highlights.entry(path).or_default();
    list.insert(0, highlight);
    let out = list.clone();
    state.persist(&store);
    Ok(out)
}

#[tauri::command]
fn remove_highlight(id: String, state: State<AppState>) -> Result<Vec<HighlightItem>, String> {
    let path = {
        let guard = state.book.lock().map_err(|_| "Lock error")?;
        guard.as_ref().ok_or("No book open")?.path.clone()
    };
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    let list = store.highlights.entry(path).or_default();
    list.retain(|h| h.id != id);
    let out = list.clone();
    state.persist(&store);
    Ok(out)
}

#[tauri::command]
fn export_chapter_md(app: tauri::AppHandle, index: usize, state: State<AppState>) -> Result<bool, String> {
    let (book_title, creator, ch_title, md) = {
        let mut guard = state.book.lock().map_err(|_| "Lock error")?;
        let book = guard.as_mut().ok_or("No book open")?;
        let (ch_title, md) = book.chapter_markdown(index).map_err(|e| e.to_string())?;
        (book.metadata.title.clone(), book.metadata.creator.clone(), ch_title, md)
    };
    let picked = app
        .dialog()
        .file()
        .set_file_name("chapter.md")
        .add_filter("Markdown", &["md"])
        .blocking_save_file();
    let Some(fp) = picked else { return Ok(false); };
    let content = format!("# {}\n_Book: {} — {}_\n\n{}\n", ch_title, book_title, creator, md);
    std::fs::write(fp.to_string(), content).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
fn export_book_md(app: tauri::AppHandle, state: State<AppState>) -> Result<bool, String> {
    let content = {
        let mut guard = state.book.lock().map_err(|_| "Lock error")?;
        let book = guard.as_mut().ok_or("No book open")?;
        let mut parts = vec![
            format!("# {}", book.metadata.title),
            format!("*Author:* {}  ", book.metadata.creator),
            format!("*Language:* {}", book.metadata.language),
            String::new(),
            "---".into(),
            String::new(),
        ];
        for i in 0..book.metadata.chapter_count {
            if let Ok((title, md)) = book.chapter_markdown(i) {
                if !md.trim().is_empty() {
                    parts.push(format!("<!-- Chapter {}: {} -->\n\n{}\n", i + 1, title, md));
                }
            }
        }
        parts.join("\n")
    };
    let picked = app
        .dialog()
        .file()
        .set_file_name("book.md")
        .add_filter("Markdown", &["md"])
        .blocking_save_file();
    let Some(fp) = picked else { return Ok(false); };
    std::fs::write(fp.to_string(), content).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
fn export_notes_md(app: tauri::AppHandle, state: State<AppState>) -> Result<bool, String> {
    let (title, creator, path) = {
        let guard = state.book.lock().map_err(|_| "Lock error")?;
        let book = guard.as_ref().ok_or("No book open")?;
        (book.metadata.title.clone(), book.metadata.creator.clone(), book.path.clone())
    };
    let (bms, hls) = {
        let store = state.store.lock().map_err(|_| "Lock error")?;
        (
            store.bookmarks.get(&path).cloned().unwrap_or_default(),
            store.highlights.get(&path).cloned().unwrap_or_default(),
        )
    };
    let mut lines = vec![
        format!("# {} — Notes & Highlights", title),
        format!("*Author:* {}", creator),
        String::new(),
        format!("## Highlights ({})", hls.len()),
        String::new(),
    ];
    for h in &hls {
        lines.push(format!("### {} (Ch. {})", h.chapter_title, h.chapter + 1));
        lines.push(format!("> {}", h.text));
        if !h.note.is_empty() {
            lines.push(format!("\n**Note:** {}", h.note));
        }
        lines.push(String::new());
    }
    lines.push(format!("## Bookmarks ({})", bms.len()));
    lines.push(String::new());
    for b in &bms {
        lines.push(format!("- **{}** — {} ({}%)", b.label, b.chapter_title, (b.scroll_ratio * 100.0).round()));
    }
    let picked = app
        .dialog()
        .file()
        .set_file_name("notes.md")
        .add_filter("Markdown", &["md"])
        .blocking_save_file();
    let Some(fp) = picked else { return Ok(false); };
    std::fs::write(fp.to_string(), lines.join("\n")).map_err(|e| e.to_string())?;
    Ok(true)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::load())
        .invoke_handler(tauri::generate_handler![
            get_recent_books,
            pick_and_open_epub,
            open_epub_path,
            read_chapter,
            read_assets,
            search_epub,
            save_scroll,
            save_prefs,
            set_default_prefs,
            export_prefs,
            import_prefs,
            add_bookmark,
            remove_bookmark,
            add_highlight,
            remove_highlight,
            export_chapter_md,
            export_book_md,
            export_notes_md,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
