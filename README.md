# EPUB Reader for VS Code

Fast, zero-animation, 100% offline EPUB reader and EPUB-to-Markdown utility for VS Code:

- `packages/epub-core`: Decoupled EPUB parser (`jszip` + `fast-xml-parser`) with chapter/asset/Markdown caching, HTML sanitization, DRM detection, TOC parsing (EPUB 2 NCX & EPUB 3 NAV), and full-text search.
- `packages/vscode-epub-reader`: VS Code `CustomReadonlyEditorProvider` (`*.epub`) with `Auto (VS Code)` theme, custom typography & side margins, bookmarks, highlights/notes, one-click Chapter/Book/Notes → Markdown export, native VS Code StatusBar progress, and background chapter prefetch.
