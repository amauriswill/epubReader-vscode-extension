pub mod adapters;
pub mod domain;
pub mod infra;

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Manager, State};

use crate::adapters::storage::DesktopStorage;
use crate::domain::types::{
    BookSessionPayload, BookmarkItem, EpubCacheStats, EpubChapterContent, EpubSearchHit,
    HighlightItem, ReaderPrefs, ReadingProgress,
};
use crate::infra::epub_book::EpubBook;

struct AppState {
    book: Mutex<Option<(String, EpubBook)>>,
    storage: Mutex<DesktopStorage>,
}

fn map_err<E: std::fmt::Display>(err: E) -> String {
    err.to_string()
}

#[tauri::command]
fn open_epub_file(path: String, state: State<'_, AppState>) -> Result<BookSessionPayload, String> {
    let epub_path = PathBuf::from(&path);
    let mut book = EpubBook::open_file(&epub_path).map_err(map_err)?;
    let total = book.metadata.chapter_count;

    let (initial_chapter, initial_scroll_ratio, prefs, presets, bookmarks, highlights) = {
        let storage = state.storage.lock().map_err(map_err)?;
        let prog = storage.get_progress(&path);
        let safe_ch = if total == 0 { 0 } else { prog.chapter.min(total - 1) };
        (
            safe_ch,
            prog.scroll_ratio.clamp(0.0, 1.0),
            storage.get_book_prefs(&path),
            storage.all_presets(),
            storage.get_bookmarks(&path),
            storage.get_highlights(&path),
        )
    };

    let payload = BookSessionPayload {
        book_path: path.clone(),
        metadata: book.metadata.clone(),
        toc: book.toc.clone(),
        initial_chapter,
        initial_scroll_ratio,
        prefs,
        presets,
        bookmarks,
        highlights,
    };

    let mut guard = state.book.lock().map_err(map_err)?;
    if let Some((_, mut prev)) = guard.take() {
        prev.dispose();
    }
    let _ = book.read_chapter(initial_chapter, false);
    *guard = Some((path, book));
    Ok(payload)
}

#[tauri::command]
fn read_chapter(index: usize, state: State<'_, AppState>) -> Result<EpubChapterContent, String> {
    let mut guard = state.book.lock().map_err(map_err)?;
    let (_, book) = guard.as_mut().ok_or("No EPUB book is currently open.")?;
    book.read_chapter(index, false).map_err(map_err)
}

#[tauri::command]
fn load_assets(paths: Vec<String>, state: State<'_, AppState>) -> Result<HashMap<String, String>, String> {
    let mut guard = state.book.lock().map_err(map_err)?;
    let (_, book) = guard.as_mut().ok_or("No EPUB book is currently open.")?;
    let mut resolved = HashMap::new();
    for p in paths.into_iter().take(8) {
        if let Some(uri) = book.read_asset(&p) {
            resolved.insert(p, uri);
        }
    }
    Ok(resolved)
}

#[tauri::command]
fn search_book(query: String, state: State<'_, AppState>) -> Result<Vec<EpubSearchHit>, String> {
    let mut guard = state.book.lock().map_err(map_err)?;
    let (_, book) = guard.as_mut().ok_or("No EPUB book is currently open.")?;
    Ok(book.search(&query, 20))
}

#[tauri::command]
fn save_progress(chapter: usize, scroll_ratio: f64, state: State<'_, AppState>) -> Result<(), String> {
    let book_path = state
        .book
        .lock()
        .map_err(map_err)?
        .as_ref()
        .map(|(p, _)| p.clone())
        .ok_or("No EPUB book open.")?;
    let mut storage = state.storage.lock().map_err(map_err)?;
    storage
        .save_progress(&book_path, ReadingProgress { chapter, scroll_ratio: scroll_ratio.clamp(0.0, 1.0) })
        .map_err(map_err)
}

#[tauri::command]
fn save_prefs(prefs: ReaderPrefs, as_default: bool, state: State<'_, AppState>) -> Result<(), String> {
    let book_path = state
        .book
        .lock()
        .map_err(map_err)?
        .as_ref()
        .map(|(p, _)| p.clone())
        .unwrap_or_else(|| "global".into());
    let mut storage = state.storage.lock().map_err(map_err)?;
    if as_default {
        storage.save_default_prefs(&book_path, prefs).map_err(map_err)
    } else {
        storage.save_book_prefs(&book_path, prefs).map_err(map_err)
    }
}

#[tauri::command]
fn save_bookmarks(items: Vec<BookmarkItem>, state: State<'_, AppState>) -> Result<(), String> {
    let book_path = state
        .book
        .lock()
        .map_err(map_err)?
        .as_ref()
        .map(|(p, _)| p.clone())
        .ok_or("No EPUB book open.")?;
    state.storage.lock().map_err(map_err)?.save_bookmarks(&book_path, items).map_err(map_err)
}

#[tauri::command]
fn save_highlights(items: Vec<HighlightItem>, state: State<'_, AppState>) -> Result<(), String> {
    let book_path = state
        .book
        .lock()
        .map_err(map_err)?
        .as_ref()
        .map(|(p, _)| p.clone())
        .ok_or("No EPUB book open.")?;
    state.storage.lock().map_err(map_err)?.save_highlights(&book_path, items).map_err(map_err)
}

#[tauri::command]
fn export_markdown_file(
    out_path: String,
    mode: String,
    chapter_index: usize,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let mut book_guard = state.book.lock().map_err(map_err)?;
    let (book_path, book) = book_guard.as_mut().ok_or("No EPUB book open.")?;
    let content = match mode.as_str() {
        "chapter" => {
            let ch = book.read_chapter(chapter_index, true).map_err(map_err)?;
            format!("# {}\n\n{}", ch.title, ch.markdown)
        }
        "book" => {
            let mut out = format!("# {}\n*by {}*\n\n---\n\n", book.metadata.title, book.metadata.creator);
            for i in 0..book.metadata.chapter_count {
                let ch = book.read_chapter(i, true).map_err(map_err)?;
                out.push_str(&format!("## {}\n\n{}\n\n", ch.title, ch.markdown));
            }
            out
        }
        _ => {
            let highlights = state.storage.lock().map_err(map_err)?.get_highlights(book_path);
            let mut out = format!("# Highlights & Notes — {}\n\n", book.metadata.title);
            for h in highlights {
                out.push_str(&format!("### {}\n> {}\n\n", h.chapter_title, h.text));
                if !h.note.is_empty() {
                    out.push_str(&format!("**Note:** {}\n\n", h.note));
                }
            }
            out
        }
    };
    fs::write(&out_path, content).map_err(map_err)
}

#[tauri::command]
fn get_cache_stats(state: State<'_, AppState>) -> Result<EpubCacheStats, String> {
    let guard = state.book.lock().map_err(map_err)?;
    Ok(guard
        .as_ref()
        .map(|(_, b)| b.cache_stats())
        .unwrap_or(EpubCacheStats {
            chapters: 0,
            assets: 0,
            asset_bytes: 0,
        }))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app: &mut tauri::App| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("shelfpub"));
            app.manage(AppState {
                book: Mutex::new(None),
                storage: Mutex::new(DesktopStorage::load(data_dir)),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            open_epub_file,
            read_chapter,
            load_assets,
            search_book,
            save_progress,
            save_prefs,
            save_bookmarks,
            save_highlights,
            export_markdown_file,
            get_cache_stats
        ])
        .run(tauri::generate_context!())
        .expect("error while running ShelfPub desktop");
}
