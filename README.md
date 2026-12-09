# ShelfPub for VS Code

Read DRM-free `.epub` files inside a VS Code editor tab, convert chapters or notes to Markdown, and save reading preferences per book.

## Workspace packages

- `packages/epub-core`: ZIP, OPF, NCX/NAV, XHTML sanitization, Markdown conversion, and chapter search (`jszip` + `fast-xml-parser`).
- `packages/vscode-epub-reader`: VS Code `CustomReadonlyEditorProvider` for `*.epub` files with Scroll / 1-Page / 2-Page layouts, themes, per-book JSON presets, bookmarks, highlights, split Markdown notes, and StatusBar progress.
