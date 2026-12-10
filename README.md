# ShelfPub for VS Code

Read DRM-free `.epub` files inside a VS Code editor tab, convert chapters or notes to Markdown, and save reading preferences per book. Built to stay fast and low-memory on constrained machines (256 MB RAM / legacy CPUs).

## Workspace packages

- `packages/epub-core`: ZIP, OPF, NCX/NAV parsing, XHTML sanitization, Markdown conversion, bounded LRU caching, and plain-text chapter search (`jszip` + `fast-xml-parser`).
- `packages/vscode-epub-reader`: VS Code `CustomReadonlyEditorProvider` for `*.epub` files with Scroll / 1-Page / 2-Page layouts, themes, built-in and custom presets, bookmarks, highlights, split Markdown notes, and StatusBar progress.

## Build, test, and run

```bash
npm install
npm test          # Runs epub-core unit tests
npm run typecheck
npm run build     # Builds epub-core and bundles dist/extension.js
npm run install:local  # Packages .vsix and installs it across all VS Code profiles
```

To run the extension locally, open this folder in VS Code and press `F5` (Extension Development Host), or package a `.vsix` inside `packages/vscode-epub-reader`:

```bash
npx --yes @vscode/vsce package --no-dependencies
```

## Architecture & standards

See [docs/MAINTENANCE_STANDARD.md](docs/MAINTENANCE_STANDARD.md) for module boundaries, memory budgets, and style guidelines.
