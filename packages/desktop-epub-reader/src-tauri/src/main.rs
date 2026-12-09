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
            side_margin: 48,
            line_height: 1.75,
            view_mode: "scroll".into(),
            reading_ruler: false,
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

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookshelfBook {
    pub path: String,
    pub file_name: String,
    pub folder: String,
    pub folder_name: String,
    pub title: String,
    pub creator: String,
    pub language: String,
    pub chapter_count: usize,
    pub size_bytes: u64,
    pub current_chapter: usize,
    pub scroll_ratio: f64,
    pub cover_data_url: Option<String>,
    pub tags: Vec<String>,
    pub highlight_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalHighlightItem {
    pub book_path: String,
    pub book_title: String,
    pub id: String,
    pub chapter: usize,
    pub chapter_title: String,
    pub text: String,
    pub note: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalSearchHit {
    pub book_path: String,
    pub book_title: String,
    pub chapter_index: usize,
    pub chapter_title: String,
    pub snippet: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CachedMeta {
    modified_secs: u64,
    title: String,
    creator: String,
    #[serde(default)]
    language: String,
    chapter_count: usize,
    #[serde(default)]
    cover_data_url: Option<String>,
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
    #[serde(default)]
    library_folders: Vec<String>,
    #[serde(default)]
    meta_cache: HashMap<String, CachedMeta>,
    #[serde(default)]
    book_tags: HashMap<String, Vec<String>>,
    #[serde(default)]
    sync_folder: Option<String>,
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
            let _ = std::fs::write(&self.store_path, &json);
            if let Some(ref sync_dir) = store.sync_folder {
                let sync_path = PathBuf::from(sync_dir).join("shelfpub-state.json");
                let _ = std::fs::write(sync_path, &json);
            }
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
fn get_library_folders(state: State<AppState>) -> Vec<String> {
    state.store.lock().map(|s| s.library_folders.clone()).unwrap_or_default()
}

#[tauri::command]
fn add_library_folder(app: tauri::AppHandle, state: State<AppState>) -> Result<Vec<String>, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    let Some(fp) = picked else {
        return Ok(get_library_folders(state));
    };
    let folder = fp.to_string();
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    if !store.library_folders.iter().any(|f| f.eq_ignore_ascii_case(&folder)) {
        store.library_folders.push(folder);
        state.persist(&store);
    }
    Ok(store.library_folders.clone())
}

#[tauri::command]
fn remove_library_folder(folder: String, state: State<AppState>) -> Result<Vec<String>, String> {
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    store.library_folders.retain(|f| f != &folder);
    state.persist(&store);
    Ok(store.library_folders.clone())
}

fn collect_epubs_recursive(dir: &std::path::Path, out: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(dir) else { return; };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_epubs_recursive(&path, out);
        } else if path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("epub"))
            .unwrap_or(false)
        {
            out.push(path);
        }
    }
}

#[tauri::command]
fn scan_bookshelf(state: State<AppState>) -> Result<Vec<BookshelfBook>, String> {
    let folders = {
        let store = state.store.lock().map_err(|_| "Lock error")?;
        store.library_folders.clone()
    };

    let mut books = Vec::new();
    let mut seen = std::collections::HashSet::new();
    let mut new_cache_entries: Vec<(String, CachedMeta)> = Vec::new();

    for folder in &folders {
        let root = std::path::Path::new(folder);
        if !root.exists() {
            continue;
        }
        let folder_name = root
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or(folder)
            .to_string();

        let mut epub_paths = Vec::new();
        collect_epubs_recursive(root, &mut epub_paths);

        for epub_path in epub_paths {
            let path_str = epub_path.to_string_lossy().to_string();
            if !seen.insert(path_str.to_ascii_lowercase()) {
                continue;
            }
            let file_name = epub_path
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("book.epub")
                .to_string();
            let meta_fs = std::fs::metadata(&epub_path).ok();
            let size_bytes = meta_fs.as_ref().map(|m| m.len()).unwrap_or(0);
            let modified_secs = meta_fs
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);

            let (cached_opt, prog, tags, highlight_count) = {
                let store = state.store.lock().map_err(|_| "Lock error")?;
                let c = store
                    .meta_cache
                    .get(&path_str)
                    .filter(|c| c.modified_secs == modified_secs)
                    .cloned();
                let p = store.progress.get(&path_str).cloned().unwrap_or_default();
                let t = store.book_tags.get(&path_str).cloned().unwrap_or_default();
                let hc = store.highlights.get(&path_str).map(|v| v.len()).unwrap_or(0);
                (c, p, t, hc)
            };

            let (title, creator, language, chapter_count, cover_data_url) = if let Some(c) = cached_opt {
                (c.title, c.creator, if c.language.is_empty() { "en".into() } else { c.language }, c.chapter_count, c.cover_data_url)
            } else {
                match EpubBook::read_metadata_only(&path_str) {
                    Ok(m) => {
                        new_cache_entries.push((
                            path_str.clone(),
                            CachedMeta {
                                modified_secs,
                                title: m.title.clone(),
                                creator: m.creator.clone(),
                                language: m.language.clone(),
                                chapter_count: m.chapter_count,
                                cover_data_url: m.cover_data_url.clone(),
                            },
                        ));
                        (m.title, m.creator, m.language, m.chapter_count, m.cover_data_url)
                    }
                    Err(_) => (
                        epub_path
                            .file_stem()
                            .and_then(|s| s.to_str())
                            .unwrap_or(&file_name)
                            .to_string(),
                        "Unknown Author".to_string(),
                        "en".to_string(),
                        0,
                        None,
                    ),
                }
            };

            books.push(BookshelfBook {
                path: path_str,
                file_name,
                folder: folder.clone(),
                folder_name: folder_name.clone(),
                title,
                creator,
                language,
                chapter_count,
                size_bytes,
                current_chapter: prog.chapter,
                scroll_ratio: prog.scroll_ratio,
                cover_data_url,
                tags,
                highlight_count,
            });
        }
    }

    if !new_cache_entries.is_empty() {
        let mut store = state.store.lock().map_err(|_| "Lock error")?;
        for (k, v) in new_cache_entries {
            store.meta_cache.insert(k, v);
        }
        state.persist(&store);
    }

    books.sort_by(|a, b| a.title.to_lowercase().cmp(&b.title.to_lowercase()));
    Ok(books)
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

#[tauri::command]
fn toggle_book_tag(state: State<AppState>, file_path: String, tag: String) -> Result<Vec<String>, String> {
    let clean = tag.trim().trim_start_matches('#').to_string();
    if clean.is_empty() {
        return Err("Empty tag".into());
    }
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    let entry = store.book_tags.entry(file_path).or_default();
    if let Some(pos) = entry.iter().position(|t| t.eq_ignore_ascii_case(&clean)) {
        entry.remove(pos);
    } else {
        entry.push(clean);
    }
    let out = entry.clone();
    state.persist(&store);
    Ok(out)
}

#[tauri::command]
fn get_all_highlights(state: State<AppState>) -> Result<Vec<GlobalHighlightItem>, String> {
    let store = state.store.lock().map_err(|_| "Lock error")?;
    let mut out = Vec::new();
    for (book_path, list) in &store.highlights {
        let book_title = store
            .meta_cache
            .get(book_path)
            .map(|m| m.title.clone())
            .or_else(|| store.recent_books.iter().find(|r| &r.path == book_path).map(|r| r.title.clone()))
            .unwrap_or_else(|| book_path.clone());
        for h in list {
            out.push(GlobalHighlightItem {
                book_path: book_path.clone(),
                book_title: book_title.clone(),
                id: h.id.clone(),
                chapter: h.chapter,
                chapter_title: h.chapter_title.clone(),
                text: h.text.clone(),
                note: h.note.clone(),
                color: h.color.clone(),
            });
        }
    }
    Ok(out)
}

#[tauri::command]
fn reset_book_progress(state: State<AppState>, file_path: String) -> Result<(), String> {
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    store.progress.remove(&file_path);
    state.persist(&store);
    Ok(())
}

#[tauri::command]
fn open_containing_folder(file_path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .args(["/select,", &file_path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn get_sync_folder(state: State<AppState>) -> Result<Option<String>, String> {
    let store = state.store.lock().map_err(|_| "Lock error")?;
    Ok(store.sync_folder.clone())
}

#[tauri::command]
fn pick_sync_folder(app: tauri::AppHandle, state: State<AppState>) -> Result<Option<String>, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    let Some(fp) = picked else {
        let store = state.store.lock().map_err(|_| "Lock error")?;
        return Ok(store.sync_folder.clone());
    };
    let dir = fp.to_string();
    let sync_file = PathBuf::from(&dir).join("shelfpub-state.json");
    let mut store = state.store.lock().map_err(|_| "Lock error")?;
    if sync_file.exists() {
        if let Ok(raw) = std::fs::read_to_string(&sync_file) {
            if let Ok(mut synced) = serde_json::from_str::<PersistedStore>(&raw) {
                synced.sync_folder = Some(dir.clone());
                *store = synced;
                state.persist(&store);
                return Ok(store.sync_folder.clone());
            }
        }
    }
    store.sync_folder = Some(dir);
    state.persist(&store);
    Ok(store.sync_folder.clone())
}

#[tauri::command]
fn global_search_bookshelf(state: State<AppState>, query: String) -> Result<Vec<GlobalSearchHit>, String> {
    let q = query.trim().to_string();
    if q.len() < 2 {
        return Ok(Vec::new());
    }
    let paths: Vec<(String, String)> = {
        let store = state.store.lock().map_err(|_| "Lock error")?;
        store
            .meta_cache
            .iter()
            .take(30)
            .map(|(p, m)| (p.clone(), m.title.clone()))
            .collect()
    };
    let mut hits = Vec::new();
    for (book_path, book_title) in paths {
        if let Ok(mut book) = EpubBook::open_file(&book_path) {
            if let Ok(found) = book.search(&q, 3) {
                for h in found {
                    hits.push(GlobalSearchHit {
                        book_path: book_path.clone(),
                        book_title: book_title.clone(),
                        chapter_index: h.chapter_index,
                        chapter_title: h.chapter_title,
                        snippet: h.snippet,
                    });
                    if hits.len() >= 30 {
                        return Ok(hits);
                    }
                }
            }
        }
    }
    Ok(hits)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::load())
        .invoke_handler(tauri::generate_handler![
            get_recent_books,
            get_library_folders,
            add_library_folder,
            remove_library_folder,
            scan_bookshelf,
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
            toggle_book_tag,
            get_all_highlights,
            reset_book_progress,
            open_containing_folder,
            get_sync_folder,
            pick_sync_folder,
            global_search_bookshelf,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
