# ShelfPub Maintenance Standard (256 MB RAM / Legacy CPU Target)

This repository follows **Clean Architecture** and strict resource budgets so the extension stays responsive on machines with **256 MB RAM** and older CPUs.

## 1. Module & Layer Structure

### `packages/epub-core` (Domain + Infrastructure)

- `src/domain/types.ts`: Pure interfaces (`EpubMetadata`, `EpubTocItem`, `EpubSpineItem`, `EpubChapterContent`, `EpubSearchHit`, `EpubCacheStats`). No Node/VS Code dependencies.
- `src/infra/lruCache.ts`: `BoundedLruCache<K, V>` enforcing both entry count and byte budgets.
- `src/infra/html.ts`: HTML sanitization (`sanitizeChapterHtml`), plain-text extraction (`stripHtmlToText`), Markdown conversion (`htmlToMarkdown`), and MIME resolution (`getImageMimeType`).
- `src/index.ts`: `EpubBook` aggregate root and public package exports.

### `packages/vscode-epub-reader` (Host + Webview)

- `src/core/protocol.ts`: Typed message contracts (`WebviewToHostMessage`, `HostToWebviewMessage`), `ReaderPrefs`, and `normalizeReaderPrefs`.
- `src/adapters/readerStorage.ts`: `ReaderStorage` wrapping `vscode.Memento` (`globalState`) per book URI.
- `src/adapters/markdownExporter.ts`: Markdown export for notes, chapters, full books, and JSON reading presets.
- `src/webview/`:
  - `styles.ts`: CSS design tokens, themes, layout, pagination, and GPU-only reduced-motion-aware animations.
  - `markup.ts`: Semantic HTML skeleton with icon placeholders.
  - `clientScript.ts`: Client-side reader state, pagination, TOC, highlights, and host messaging.
- `src/webviewHtml.ts`: Thin HTML composer injecting CSP nonce and RemixIcon SVGs.
- `src/extension.ts`: Composition root and message router (`EpubDocument`, `EpubEditorProvider`).

## 2. Hard Resource Budgets (256 MB RAM / Old CPUs)

1. **Bounded Caches in `EpubBook`:**
   - `chapterCache`: max `4` entries (`BoundedLruCache`).
   - `assetCache`: max `48` entries and max `8 MB` (`8 * 1024 * 1024` bytes).
   - No permanent `markdownCache`: Markdown is computed on demand only during export (`includeMarkdown = true`).
2. **Zero-Bloat Search:**
   - `EpubBook.search()` reads raw chapter HTML, strips tags via `stripHtmlToText`, and discards it immediately without populating `chapterCache` or `assetCache`.
3. **Explicit Disposal:**
   - `EpubDocument.dispose()` calls `book.dispose()` to release all cached chapters and Data URIs immediately when an EPUB tab closes.
4. **Webview Suspension:**
   - `retainContextWhenHidden: false` allows VS Code to reclaim Chromium renderer RAM when the EPUB tab is in the background; state is restored from `ReaderStorage` on focus.
5. **Animations:**
   - Only `transform` and `opacity` transitions/keyframes (`<= 180ms`), honoring `@media (prefers-reduced-motion: reduce)`. Page turns remain `0ms`.

## 3. Style Baseline (`facundoolano/style-guide`) & Verification Gate

- **Code is a liability:** Favor less code and remove accidental complexity when clarity holds.
- **Deep modules & locality of behavior:** Keep cohesive logic together; avoid shallow pass-through wrappers.
- **Top-to-bottom readability:** Primary exported APIs/entrypoints (`EpubBook`, `activate`) live at the top of files; internal helpers live below.
- **Knowledge vs. code duplication:** Abstract only to hide state/knowledge (`BoundedLruCache`, `ReaderStorage`, `normalizeReaderPrefs`), not short single-use blocks.
- **Deliberate naming & *why*-focused comments:** Assume module/class namespaces in method names and document domain intent and *why*, not *what*.
- Never commit `*.vsix` binaries (`*.vsix` is in `.gitignore`).
- Before every commit, run from the repository root and confirm zero errors:
  1. `npm test`
  2. `npm run typecheck`
  3. `npm run build`
