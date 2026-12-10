# ShelfPub & VS Code EPUB Suite — Architecture & Incident Log

## 1. Clean Architecture Boundaries

The repository separates responsibilities into strict layers with inward-only dependencies:

1. **Domain / EPUB Core (`packages/desktop-epub-reader/src-tauri/src/epub.rs` & `packages/vscode-epub-reader/src/epub.ts`):**
   - Pure ZIP/OPF/NCX/NAV parsing, HTML sanitization, chapter indexing, search, and cover image extraction (`extract_cover_data_url`).
   - No UI framework or windowing dependencies.
2. **Application & Persistence (`packages/desktop-epub-reader/src-tauri/src/main.rs` & `packages/vscode-epub-reader/src/extension.ts`):**
   - Owns persisted state (`PersistedStore`), per-book preferences, reading progress, highlights, bookmarks, library folders, `#tags`, and serverless sync (`shelfpub-state.json`).
   - Exposes explicit IPC commands (`invoke(...)` in Tauri, `postMessage(...)` in VS Code).
3. **Shared Reader Presentation (`packages/vscode-epub-reader/src/webviewHtml.ts` & `src/icons.ts`):**
   - Renders the reading surface, themes (`light`, `dark`, `sepia`), typography, margins, view modes (`scroll`, `1 Page`, `2 Pages`), Reading Ruler, Split Markdown Notes, and Dictionary Lookup.
4. **Desktop Bookshelf Shell (`build_desktop_ui.mjs` → `packages/desktop-epub-reader/src-ui/index.html`):**
   - Full-viewport (`100vw × 100vh`) Bookshelf & Workspace shell synced 1-to-1 with `ShelPub.pen`.
   - Enforces build-time contracts: fails fast if any template injection misses or if any of the 20 required DOM IDs or `<script>` syntax checks fail.

---

## 2. Incident & Resolution Log

### Incident 01 — Blank / Unusable Desktop Startup (`#bookshelfView` Missing)

- **Symptom:** Launching `desktop_epub_reader.exe` showed an empty reader shell (`Ch 0/0 · 0%`) with no Bookshelf UI and unresponsive buttons.
- **Root Cause:** `build_desktop_ui.mjs` targeted `<div class="app" id="app">`, while `webviewHtml.ts` used `<div class="app" id="appRoot">`. `String.prototype.replace()` silently returned the unmodified string, omitting `#bookshelfView` from `src-ui/index.html`. On load, `el("addFolderBtn").addEventListener(...)` threw a `TypeError` on `null`, halting script execution.
- **Solution & How Applied:**
  1. Updated `build_desktop_ui.mjs` to match `<div class="app" id="appRoot">`.
  2. Added fail-fast assertions in `build_desktop_ui.mjs` (`if (html === beforeApp) throw ...`), `new Function(scriptMatch[1])` syntax validation, and a `20`-ID DOM contract check (`bookshelfView`, `addFolderBtn`, `booksGrid`, etc.) so any future mismatch fails at build time instead of runtime.
  3. Updated `tauri.conf.json` (`productName` / `title` → `"ShelfPub"`, `1280×800`, and `img-src 'self' data: blob:` for extracted EPUB covers).

### Incident 02 — Bookshelf Nested Inside Reader & Token Mismatch

- **Symptom:** The Bookshelf initially appeared squeezed inside `#readerPane` under the VS Code reader toolbar and beside the empty TOC sidebar, using VS Code palette tokens instead of `ShelPub.pen`.
- **Root Cause:** `#bookshelfView` was injected inside `#readerPane` rather than as a sibling top-level screen to `#appRoot`, and `[data-theme="light"]` inherited VS Code defaults (`#0969da`).
- **Solution & How Applied:**
  - Moved `#bookshelfView` to top-level `<body>` (`position: fixed; inset: 0; z-index: 60`) and injected exact `ShelPub.pen` tokens (`#F7F7F8` canvas, `#FFFFFF` surfaces, `#E4E4E7` borders, `#18181B` ink, `#2563EB` accent) plus RemixIcons across sidebar rows and the `Grid | List` toggle.

### Incident 03 — Native `window.prompt()` & `String.raw` Regex Escaping

- **Symptom:** Adding a collection `#tag` used `window.prompt()`, and a regex in `webviewHtml.ts` (`[^a-zA-Z\\-']`) failed `new Function(...)` validation (`Range out of order in character class`).
- **Root Cause:** `String.raw` preserves backslashes literally, turning `\\-` into `\\` followed by `-` inside a character class; `window.prompt()` violated non-blocking inline UI rules.
- **Solution & How Applied:**
  - Replaced `window.prompt()` with an inline Squircle `#tag` input (`Enter` to save, `Escape` to cancel) in `build_desktop_ui.mjs`.
  - Fixed `String.raw` regex literals in `webviewHtml.ts` (`/\s+/`, `/[^a-zA-Z'-]/g`, `/\.(ttf|otf|woff2)$/i`) and verified `SMELL_COUNT=0`.

### Incident 04 — Windows GNU Toolchain `dlltool.exe` & Executable File Lock

- **Symptom:** `cargo build --release` failed on `dlltool.exe not found` and later `os error 5 (Access is denied)` when overwriting `desktop_epub_reader.exe`.
- **Root Cause:** Rust targets `x86_64-pc-windows-gnu` requiring `C:\msys64\mingw64\bin` in `PATH`, and Windows locks running `.exe` binaries.
- **Solution & How Applied:**
  - Prepend `C:\msys64\mingw64\bin` to `PATH` before `cargo` commands and guard release builds when `desktop_epub_reader` is running.

### Incident 05 — `recentList` `ReferenceError` (`info`/`spine` Undefined) & `.menu-item` Width Leak

- **Symptom:** The Bookshelf sidebar displayed `All Books 26` and `Library 26`, but `Continue Reading` had no cards, `All Books · 0` remained empty, and the topbar buttons stacked vertically.
- **Root Cause:**
  1. During the `makeCoverThumb` refactor, `const info = document.createElement("div")` was accidentally removed and a stale `card.append(spine, info)` remained, throwing `ReferenceError: info is not defined` inside `renderBookshelf()` right before `booksGrid` rendered.
  2. Topbar buttons used `.menu-item` from `webviewHtml.ts` (which sets `width: 100%`), forcing `Open EPUB...` and `+ Add Library Folder` to wrap vertically.
- **Solution & How Applied:**
  - Restored `const info = document.createElement("div")`, removed the stale `spine` reference, and added isolated `#bookshelfView` classes (`.shelf-btn`, `.shelf-btn-primary`, `.bookshelf-search`, `.shelf-header-row`) so global reader CSS cannot leak into the Bookshelf layout.

### Incident 06 — 2-Page Spread Padding Drift & Stale Library Pre-Population

- **Symptom:** Switching to `2 Pages` broke column pagination alignment, and ShelfPub showed 26 books from an old test directory before the user assigned a library.
- **Root Cause:**
  1. `applyPaginationLayout` in `webviewHtml.ts` divided `rawBoxWidth` without subtracting `.chapter-content` horizontal padding (`padX`), causing 2 CSS columns + gutter to exceed `innerWidth`.
  2. `showOnboarding` only triggered when `libraryFolders`, `books`, and `recents` were all empty, and `%APPDATA%\com.amauriswill.epubreader\state.json` still held a test folder.
- **Solution & How Applied:**
  - Updated `applyPaginationLayout` to measure `getComputedStyle(content)` padding (`padX`) and compute exact `colW = Math.floor((innerWidth - gutter) / 2)` and `pageStep = exactInner + gutter`, plus `.reader-pane.paginated .chapter-content { min-height: 0; }`.
  - Enforced `showOnboarding = shelfFolders.length === 0` (hiding `#bookshelfSidebar` until a folder is assigned) and cleared stale test entries from `state.json`.
