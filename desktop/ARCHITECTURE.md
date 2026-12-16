# ShelfPub Desktop Architecture (Tauri v2 + Rust)

Dedicated desktop application with its own Clean Architecture and a strict **< 100 MB RAM** budget, powered by OS-native WebView2 and a pure Rust EPUB engine (no Node.js sidecar).

## Layer Structure (`desktop/src-tauri/src/`)

- `domain/types.rs`: Pure domain structs and `EpubError` (`std::error::Error`), zero Tauri/filesystem dependencies.
- `infra/lru_cache.rs`: Generic `BoundedLruCache<K, V>` enforcing entry count and byte limits (`1` chapter / `512 KB`, `4` assets / `512 KB`).
- `infra/html.rs`: HTML sanitization, single-pass `count_words`, `strip_html_to_text`, `html_to_markdown`, and MIME resolution.
- `infra/epub_book.rs`: Streaming ZIP + `quick-xml` EPUB parser with lazy asset loading (`<img>` and SVG `<image>`), case-insensitive ZIP fallback, and zero-bloat search.
- `adapters/storage.rs`: Atomic JSON persistence in OS `app_data_dir` for per-book progress, preferences, bookmarks, highlights, and custom presets.
- `lib.rs`: Tauri composition root and IPC command router.

## Frontend (`desktop/`)

- `index.html`, `src/styles.css`, `src/main.js`: Zero-framework vanilla WebView UI matching ShelfPub aesthetics (left RemixIcon rail, A4/A5 1-page and 2-page spread thumbnails, ClearType/Retina typography, grouped toolbar, and Tauri IPC commands).
