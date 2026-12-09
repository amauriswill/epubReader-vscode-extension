![ShelfPub Banner](media/banner.png)

# ShelfPub

Open and read DRM-free `.epub` files inside a VS Code editor tab.

## Reading layouts

Switch between `Scroll`, `1 Page`, and `2 Pages` from a fixed-width toolbar button. In paginated modes, turn pages with the mouse wheel, arrow keys, or navigation buttons. Side margins and column width presets also adjust the central gutter in 2-page view.

## Per-book typography and theme presets

Reading settings are stored per `.epub` file rather than globally:

- **Themes:** `Auto (VS Code)`, `Light`, `Sepia`, and `Dark`.
- **Fonts:** Georgia, Palatino, Segoe UI, Hind Vadodara, OpenDyslexic, JetBrainsMono, or local `.ttf`, `.otf`, and `.woff2` files loaded from disk.
- **Spacing:** Font size, line height, side margins (including `>200px` centered layouts), column width presets, and Reading Ruler paragraph focus.
- **Presets:** Save current settings as the default for new books, or export and import presets as `.json` files.

## Navigation, notes, and Markdown export

- **Table of contents:** Reads EPUB 2 NCX and EPUB 3 NAV hierarchies.
- **Bookmarks and highlights:** Save positions, highlight passages in yellow, green, or blue, attach notes, copy quotes with chapter citations, or view notes alongside the book in a split pane.
- **Full-text search:** Search across all chapters of the open book.
- **Markdown export:** Export the current chapter, the full book, or saved highlights and notes to `.md` files.

## Commands and keyboard shortcuts

- `EPUB Reader: Open Book...`: Pick an `.epub` file from disk.
- `EPUB Reader: Go to Chapter or %`: Jump to a specific chapter index or percentage (`G`).
- `1`–`N` / `Esc` or `-` / `?`: Navigate panels, close dialogs, or open keyboard shortcuts help.

## Security and offline behavior

Chapter XHTML is sanitized in `epub-core` (`<script>`, `<style>`, `<iframe>`, `<foreignObject>`, `<form>`, inline event handlers, and `javascript:`/`vbscript:` URLs are stripped). The VS Code webview runs with `localResourceRoots: []` and `default-src 'none'` Content Security Policy, keeping reading strictly offline.
