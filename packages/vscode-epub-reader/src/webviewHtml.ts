import crypto from "node:crypto";
import { ICONS } from "./icons";

export function buildReaderHtml(nonce: string): string {
  const html = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-__NONCE__';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>EPUB Reader</title>
  <style>
    :root, [data-theme="auto"] {
      --bg: var(--vscode-editor-background, #ffffff);
      --fg: var(--vscode-editor-foreground, #3b4046);
      --muted: var(--vscode-descriptionForeground, #6c737a);
      --icon-color: var(--vscode-icon-foreground, #8c959f);
      --border: var(--vscode-panel-border, rgba(127, 127, 127, 0.22));
      --panel: var(--vscode-sideBar-background, #f6f8fa);
      --surface: var(--vscode-textCodeBlock-background, #f7f5f5);
      --pill-bg: var(--vscode-list-hoverBackground, rgba(127, 127, 127, 0.09));
      --accent: var(--vscode-textLink-foreground, #0969da);
      --accent-fg: var(--vscode-button-foreground, #ffffff);
      --card-shadow: 0 12px 32px rgba(0, 0, 0, 0.14), 0 2px 6px rgba(0, 0, 0, 0.06);
      --card-glow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
      --radius-card: 16px;
      --radius-ctrl: 10px;
      --hl-yellow: rgba(255, 224, 102, 0.45);
      --hl-green: rgba(130, 188, 0, 0.35);
      --hl-blue: rgba(88, 166, 255, 0.35);
      --reader-font: Georgia, "Charter", "Times New Roman", serif;
      --reader-font-size: 18px;
      --reader-line-height: 1.75;
      --reader-side-margin: 48px;
      --reader-gutter: 48px;
    }
    [data-theme="light"] {
      --bg: #ffffff;
      --fg: #42464d;
      --muted: #7a8086;
      --icon-color: #9ba3a9;
      --border: #e6e8eb;
      --panel: #f7f7f8;
      --surface: #fcf9f9;
      --pill-bg: #f7f5f5;
      --accent: #0969da;
      --accent-fg: #ffffff;
      --card-shadow: 0 14px 34px rgba(15, 23, 42, 0.1), 0 2px 6px rgba(15, 23, 42, 0.04);
      --card-glow: inset 0 1px 0 rgba(255, 255, 255, 0.85);
    }
    [data-theme="dark"] {
      --bg: #111317;
      --fg: #e2e6ec;
      --muted: #8b929c;
      --icon-color: #8b929c;
      --border: #252930;
      --panel: #16191e;
      --surface: #1d2128;
      --pill-bg: rgba(255, 255, 255, 0.07);
      --accent: #58a6ff;
      --accent-fg: #0f1419;
      --card-shadow: 0 16px 38px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.25);
      --card-glow: inset 0 1px 0 rgba(255, 255, 255, 0.09);
    }
    [data-theme="sepia"] {
      --bg: #f6eed9;
      --fg: #443624;
      --muted: #7a684f;
      --icon-color: #8d7a5e;
      --border: #dfd1b3;
      --panel: #ede2c7;
      --surface: #f2e8cf;
      --pill-bg: rgba(139, 69, 19, 0.08);
      --accent: #8c4a19;
      --accent-fg: #ffffff;
      --card-shadow: 0 14px 32px rgba(58, 45, 27, 0.14), 0 2px 6px rgba(58, 45, 27, 0.05);
      --card-glow: inset 0 1px 0 rgba(255, 255, 255, 0.55);
    }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--bg);
      color: var(--fg);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    button:focus-visible, select:focus-visible, input:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .progress-track {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 2px;
      z-index: 30;
      pointer-events: none;
    }
    .progress-fill {
      height: 100%;
      width: 100%;
      background: var(--accent);
      transform: scaleX(0);
      transform-origin: left center;
      transition: transform 120ms ease-out;
    }
    .app {
      display: grid;
      grid-template-rows: 40px 1fr;
      height: 100vh;
    }
    .toolbar {
      position: relative;
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      height: 40px;
      padding: 0 12px;
      background: var(--panel);
      border-bottom: 1px solid var(--border);
      font-size: 12px;
    }
    .toolbar-left {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      flex: 1;
    }
    .toolbar-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .toolbar-divider {
      width: 1px;
      height: 18px;
      background: var(--border);
      margin: 0 2px;
    }
    .book-meta {
      display: flex;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
      overflow: hidden;
    }
    .book-title {
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .book-author {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 180px;
    }
    @media (max-width: 960px) {
      .book-author { display: none; }
    }
    .muted {
      color: var(--muted);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    button, select, input {
      background: var(--bg);
      color: var(--fg);
      border: 1px solid var(--border);
      border-radius: var(--radius-ctrl);
      corner-shape: squircle;
      height: 28px;
      padding: 0 8px;
      font-size: 12px;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      cursor: pointer;
      transition: transform 120ms cubic-bezier(0.2, 0, 0, 1), background-color 120ms ease, border-color 120ms ease, color 120ms ease;
    }
    button svg {
      color: var(--icon-color);
      flex-shrink: 0;
    }
    button.active-btn svg, .toc-item.active svg {
      color: inherit;
    }
    .icon-btn {
      width: 28px;
      height: 28px;
      padding: 0;
    }
    button:hover:not(:disabled), select:hover { border-color: var(--accent); }
    button:active:not(:disabled) { transform: scale(0.97); }
    button:disabled { opacity: 0.4; cursor: not-allowed; }
    #exportMenuBtn, #viewModeBtn { padding: 0 10px 0 8px; }
    button.active-btn {
      background: var(--accent);
      color: var(--accent-fg);
      border-color: var(--accent);
    }
    input[type="search"], input[type="text"] {
      cursor: text;
      justify-content: flex-start;
    }
    .read-time-eta {
      height: 28px;
      display: inline-flex;
      align-items: center;
      padding: 0 4px;
      color: var(--muted);
      font-size: 11.5px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .nav-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .nav-counter {
      width: 124px;
      min-width: 124px;
      max-width: 124px;
      height: 28px;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      font-variant-numeric: tabular-nums;
      color: var(--muted);
      font-size: 11.5px;
      border-color: transparent;
      background: transparent;
      padding: 0 4px;
      flex-shrink: 0;
    }
    .nav-counter:hover {
      background: var(--bg);
      border-color: var(--border);
      color: var(--fg);
    }
    #viewModeBtn {
      width: 98px;
      min-width: 98px;
      max-width: 98px;
      white-space: nowrap;
      justify-content: center;
      flex-shrink: 0;
    }
    .popover {
      position: absolute;
      top: 44px;
      right: 12px;
      z-index: 35;
      background: var(--bg);
      border: none;
      border-radius: var(--radius-card);
      corner-shape: squircle;
      padding: 14px;
      box-shadow: var(--card-shadow), var(--card-glow);
      display: grid;
      gap: 8px;
      font-size: 12.5px;
    }
    .popover[hidden] { display: none; }
    .popover:not([hidden]) {
      transform-origin: top right;
      animation: popoverEnter 150ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .settings-popover { width: 320px; }
    .export-popover { width: 232px; right: 76px; padding: 6px; gap: 4px; }
    .menu-item {
      width: 100%;
      justify-content: flex-start;
      border: none;
      background: transparent;
      border-radius: var(--radius-ctrl);
      corner-shape: squircle;
      height: 36px;
      padding: 0 10px;
      gap: 8px;
    }
    .menu-item:hover {
      background: var(--pill-bg);
    }
    .setting-row {
      display: grid;
      grid-template-columns: 96px 1fr;
      align-items: center;
      gap: 10px;
      min-height: 28px;
    }
    .setting-row > label,
    .setting-row > span:first-child {
      color: var(--muted);
      font-weight: 500;
    }
    .setting-row > select,
    .setting-row > input {
      width: 100%;
    }
    .setting-controls {
      display: flex;
      align-items: center;
      gap: 4px;
      width: 100%;
    }
    .setting-controls > button {
      width: 30px;
      height: 26px;
      padding: 0;
      font-size: 11.5px;
    }
    .setting-val {
      margin-left: auto;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .preset-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      width: 100%;
    }
    .preset-actions > button {
      height: 26px;
      padding: 0 8px;
      font-size: 11.5px;
      white-space: nowrap;
    }
    #setDefaultBtn { flex: 1; }
    .workspace {
      display: grid;
      grid-template-columns: 288px 1fr;
      min-height: 0;
    }
    .workspace.toc-hidden { grid-template-columns: 1fr; }
    .workspace.toc-hidden .sidebar { display: none; }
    .sidebar {
      border-right: 1px solid var(--border);
      background: var(--panel);
      display: grid;
      grid-template-rows: 40px 1fr;
      min-height: 0;
    }
    .tablist {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      align-items: center;
      border-bottom: 1px solid var(--border);
      padding: 0 6px;
      gap: 4px;
      height: 40px;
    }
    .tab-btn {
      border: 1px solid transparent;
      background: transparent;
      height: 28px;
      padding: 0 4px;
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
      border-radius: 5px;
      gap: 4px;
    }
    .tab-btn[aria-selected="true"] {
      background: var(--bg);
      color: var(--fg);
      border-color: var(--border);
    }
    .tab-panel {
      overflow-y: auto;
      padding: 10px;
    }
    .tab-panel[hidden] { display: none; }
    .toc-row {
      display: flex;
      align-items: flex-start;
      gap: 2px;
      margin-bottom: 1px;
    }
    .toc-toggle, .toc-spacer {
      width: 18px;
      height: 24px;
      flex-shrink: 0;
      padding: 0;
      border: none;
      background: transparent;
      color: var(--muted);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-top: 2px;
    }
    .toc-toggle:hover { color: var(--fg); }
    .toc-item, .list-card {
      display: block;
      width: 100%;
      height: auto;
      min-height: 30px;
      text-align: left;
      justify-content: flex-start;
      background: transparent;
      border: none;
      padding: 5px 10px;
      border-radius: var(--radius-ctrl);
      corner-shape: squircle;
      color: var(--fg);
      font-size: 12.5px;
      line-height: 1.38;
      margin-bottom: 2px;
      flex: 1;
      min-width: 0;
    }
    .toc-item.depth-0 { font-weight: 400; }
    .toc-children { margin: 0; padding: 0; }
    .toc-item:hover, .list-card:hover {
      background: var(--pill-bg);
    }
    .toc-item.active {
      background: var(--accent);
      color: var(--accent-fg);
      font-weight: 600;
    }
    .card-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    .hl-swatch {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 2px;
      margin-right: 5px;
      flex-shrink: 0;
    }
    .reader-pane {
      position: relative;
      overflow-y: auto;
      padding: 36px var(--reader-side-margin) 80px;
    }
    .reader-pane.paginated {
      overflow: hidden;
      display: flex;
      flex-direction: column;
      padding: 24px var(--reader-side-margin) 14px;
    }
    .chapter-content {
      max-width: 100%;
      width: 100%;
      margin: 0 auto;
      font-family: var(--reader-font);
      font-size: var(--reader-font-size);
      line-height: var(--reader-line-height);
      letter-spacing: 0.005em;
    }
    .reader-pane.paginated .chapter-content {
      max-width: none;
      overflow: hidden;
      column-fill: auto;
      column-gap: var(--reader-gutter);
      margin: 0 auto;
    }
    .reader-pane.paginated img {
      max-height: 70vh;
      object-fit: contain;
      break-inside: avoid;
    }
    .reader-pane.paginated.double-page .chapter-content {
      max-width: 100%;
      column-rule: 1px solid var(--border);
    }
    .chapter-content h1, .chapter-content h2, .chapter-content h3, .chapter-content h4 {
      line-height: 1.3;
      margin-top: 1.5em;
      margin-bottom: 0.6em;
      break-after: avoid;
    }
    .chapter-content p,
    .chapter-content div,
    .chapter-content span,
    .chapter-content li,
    .chapter-content blockquote {
      font-family: var(--reader-font) !important;
      line-height: var(--reader-line-height) !important;
      color: var(--fg) !important;
      background-color: transparent !important;
    }
    .chapter-content p,
    .chapter-content li,
    .chapter-content blockquote {
      font-size: var(--reader-font-size) !important;
    }
    .chapter-content p { margin: 0 0 1.05em !important; }
    .chapter-content mark.hl-yellow { background-color: var(--hl-yellow) !important; color: inherit !important; }
    .chapter-content mark.hl-green { background-color: var(--hl-green) !important; color: inherit !important; }
    .chapter-content mark.hl-blue { background-color: var(--hl-blue) !important; color: inherit !important; }
    .chapter-content a { color: var(--accent); text-decoration: underline; text-underline-offset: 2px; }
    .chapter-content blockquote {
      margin: 1.2em 0;
      padding: 0.4em 1em;
      border-left: 3px solid var(--accent);
      background: var(--surface);
      border-radius: 0 5px 5px 0;
    }
    .chapter-content pre, .chapter-content code {
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 0.86em;
      background: var(--surface);
      border-radius: 4px;
    }
    .chapter-content pre { padding: 12px 14px; overflow-x: auto; }
    .chapter-content code { padding: 2px 5px; }
    .chapter-content pre code { padding: 0; background: transparent; }
    .chapter-content img {
      display: block;
      max-width: 100%;
      height: auto;
      margin: 1.4em auto;
      border-radius: 5px;
    }
    .chapter-content table {
      width: 100%;
      border-collapse: collapse;
      margin: 1.2em 0;
      font-size: 0.92em;
    }
    .chapter-content th, .chapter-content td {
      border: 1px solid var(--border);
      padding: 8px 10px;
      text-align: left;
    }
    mark.hl-yellow { background: var(--hl-yellow); color: inherit; border-radius: 2px; padding: 0 2px; }
    mark.hl-green { background: var(--hl-green); color: inherit; border-radius: 2px; padding: 0 2px; }
    mark.hl-blue { background: var(--hl-blue); color: inherit; border-radius: 2px; padding: 0 2px; }
    .selection-bar {
      position: fixed;
      z-index: 45;
      background: var(--bg);
      border: none;
      border-radius: var(--radius-card);
      corner-shape: squircle;
      padding: 5px;
      display: flex;
      gap: 4px;
      box-shadow: var(--card-shadow), var(--card-glow);
    }
    .selection-bar[hidden] { display: none; }
    .selection-bar:not([hidden]) {
      transform-origin: bottom center;
      animation: selectionBarEnter 140ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .error-banner {
      max-width: 100%;
      margin: 0 auto 20px;
      padding: 12px 14px;
      border: none;
      background: var(--surface);
      border-radius: var(--radius-ctrl);
      corner-shape: squircle;
      font-size: 13px;
    }
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 50;
    }
    .modal-backdrop[hidden] { display: none; }
    .modal-backdrop:not([hidden]) {
      animation: backdropEnter 150ms ease-out;
    }
    .modal-backdrop:not([hidden]) .modal-card {
      transform-origin: center center;
      animation: modalCardEnter 180ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    .modal-card {
      background: var(--bg);
      color: var(--fg);
      border: none;
      border-radius: var(--radius-card);
      corner-shape: squircle;
      padding: 18px 20px;
      width: 360px;
      max-width: 92vw;
      font-size: 13px;
      box-shadow: var(--card-shadow), var(--card-glow);
      display: grid;
      gap: 6px;
    }
    .modal-card h3 { margin: 0 0 6px; font-size: 15px; }
    .shortcut-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      height: 34px;
      padding: 0 8px;
      border-radius: var(--radius-ctrl);
      corner-shape: squircle;
    }
    .shortcut-row:hover { background: var(--pill-bg); }
    kbd {
      background: var(--pill-bg);
      border: none;
      border-radius: var(--radius-ctrl);
      corner-shape: squircle;
      padding: 3px 7px;
      font-size: 11px;
      font-family: ui-monospace, monospace;
      color: var(--muted);
    }
    .app.focus-mode { grid-template-rows: 1fr; }
    .app.focus-mode .toolbar { display: none; }
    .app.focus-mode .workspace { grid-template-columns: 1fr; }
    .app.focus-mode .sidebar { display: none; }
    .focus-exit {
      position: fixed;
      top: 12px;
      right: 16px;
      z-index: 25;
      opacity: 0.55;
      transition: opacity 150ms ease, transform 120ms cubic-bezier(0.2, 0, 0, 1), border-color 120ms ease;
    }
    .focus-exit:hover, .focus-exit:focus-visible { opacity: 1; }
    body.reading-ruler .chapter-content p,
    body.reading-ruler .chapter-content li,
    body.reading-ruler .chapter-content blockquote { opacity: 0.35; border-radius: var(--radius-ctrl); corner-shape: squircle; padding: 2px 6px; margin-left: -6px; margin-right: -6px; transition: opacity 160ms ease-out, background-color 160ms ease-out; }
    body.reading-ruler .chapter-content p:hover,
    body.reading-ruler .chapter-content li:hover,
    body.reading-ruler .chapter-content blockquote:hover,
    body.reading-ruler .chapter-content .ruler-active { opacity: 1; background: color-mix(in srgb, var(--accent) 6%, transparent); }
    .workspace.split-notes { grid-template-columns: 270px 1fr 330px; }
    .workspace.toc-hidden.split-notes { grid-template-columns: 1fr 330px; }
    .split-notes-pane { border-left: 1px solid var(--border); background: var(--surface); display: flex; flex-direction: column; padding: 14px; gap: 10px; overflow-y: auto; }
    .split-notes-pane[hidden] { display: none; }
    .dict-popover { position: fixed; z-index: 40; width: 300px; padding: 14px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-card); corner-shape: squircle; box-shadow: var(--card-shadow); }
    .dict-popover:not([hidden]) {
      transform-origin: top center;
      animation: popoverEnter 150ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    @keyframes popoverEnter {
      from { opacity: 0; transform: scale(0.96) translateY(-4px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }
    @keyframes selectionBarEnter {
      from { opacity: 0; transform: scale(0.95) translateY(4px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }
    @keyframes backdropEnter {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes modalCardEnter {
      from { opacity: 0; transform: scale(0.96); }
      to { opacity: 1; transform: scale(1); }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body data-theme="auto">
  <div class="progress-track" aria-hidden="true"><div class="progress-fill" id="progressFill"></div></div>
  <div id="liveStatus" class="sr-only" aria-live="polite"></div>
  <button id="exitFocusBtn" class="focus-exit icon-btn" hidden aria-label="Exit Focus Mode" title="Exit Focus Mode (F or Esc)">__ICON_FOCUS_EXIT__</button>

  <div class="app" id="appRoot">
    <header class="toolbar" role="banner">
      <div class="toolbar-left">
        <button id="toggleToc" class="icon-btn" aria-expanded="true" aria-controls="sidebarNav" aria-label="Toggle Sidebar" title="Toggle Sidebar (T)">__ICON_SIDEBAR__</button>
        <button id="toggleFocus" class="icon-btn" aria-pressed="false" aria-label="Focus Mode" title="Focus Mode (F)">__ICON_FOCUS__</button>
        <div class="book-meta">
          <span class="book-title" id="bookTitle">Loading EPUB...</span>
          <span class="muted book-author" id="bookAuthor"></span>
        </div>
      </div>

      <div class="toolbar-right">
        <span class="read-time-eta" id="readTimeEta" title="Estimated chapter reading time">~0 min read</span>
        <div class="nav-pill">
          <button class="nav-counter" id="navSummary" title="Go to chapter or % (G)">Ch 0/0 · 0%</button>
        </div>

        <span class="toolbar-divider" aria-hidden="true"></span>

        <button id="viewModeBtn" aria-label="Cycle Page View Mode" title="Click to switch: Scroll → 1 Page → 2 Pages">__ICON_FILE__<span id="viewModeLabel">Scroll</span></button>

        <span class="toolbar-divider" aria-hidden="true"></span>

        <button id="bookmarkBtn" class="icon-btn" aria-label="Bookmark current position" title="Bookmark position (B)">__ICON_BOOKMARK__</button>
        <button id="splitNotesBtn" class="icon-btn" aria-expanded="false" aria-controls="splitNotesPane" aria-label="Split View Notes" title="Split View: Book + Notes">__ICON_NOTES__</button>
        <button id="exportMenuBtn" aria-expanded="false" aria-controls="exportPopover" aria-label="Export to Markdown" title="Export Chapter, Book, or Notes to Markdown">__ICON_EXPORT__<span>Export</span></button>
        <button id="settingsBtn" class="icon-btn" aria-expanded="false" aria-controls="settingsPopover" aria-label="Typography and Theme" title="Typography, Margins & Theme">__ICON_FONT__</button>
        <button id="helpBtn" class="icon-btn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">__ICON_HELP__</button>
      </div>

      <div id="exportPopover" class="popover export-popover" hidden role="menu" aria-label="Export Markdown">
        <button id="exportChBtn" class="menu-item" role="menuitem">__ICON_FILE__<span>Chapter → .md</span></button>
        <button id="exportBookBtn" class="menu-item" role="menuitem">__ICON_BOOK__<span>Full Book → .md</span></button>
        <button id="exportNotesMenuBtn" class="menu-item" role="menuitem">__ICON_NOTES__<span>Highlights & Notes → .md</span></button>
      </div>

      <div id="settingsPopover" class="popover settings-popover" hidden role="region" aria-label="Reader Appearance">
        <div class="setting-row">
          <label for="themeSelect">Theme</label>
          <select id="themeSelect">
            <option value="auto">Auto (VS Code)</option>
            <option value="light">Light</option>
            <option value="sepia">Sepia</option>
            <option value="dark">Dark</option>
          </select>
        </div>
        <div class="setting-row">
          <label for="fontFamilySelect">Typography</label>
          <select id="fontFamilySelect">
            <option value="serif">Serif (Georgia)</option>
            <option value="editorial">Editorial (Palatino)</option>
            <option value="sans">Clean Sans (Segoe UI)</option>
            <option value="humanist">Humanist (Hind Vadodara)</option>
            <option value="opendyslexic">OpenDyslexic</option>
            <option value="mono">Mono (JetBrainsMono)</option>
            <option value="custom">Custom Font...</option>
          </select>
        </div>
        <div class="setting-row" id="customFontRow" hidden>
          <label for="customFontInput">Custom Font</label>
          <div style="display:flex;gap:4px;align-items:center;">
            <input id="customFontInput" type="text" placeholder="e.g. Literata" style="width:110px;" />
            <button id="importFontFileBtn" type="button" title="Load local .ttf / .otf font">+ .ttf</button>
            <input id="customFontFileInput" type="file" accept=".ttf,.otf,.woff2" hidden />
          </div>
        </div>
        <div class="setting-row">
          <span>Font Size</span>
          <div class="setting-controls">
            <button id="fontDown" aria-label="Decrease font size">A-</button>
            <button id="fontUp" aria-label="Increase font size">A+</button>
            <span id="fontSizeLabel" class="muted setting-val">18px</span>
          </div>
        </div>
        <div class="setting-row">
          <label for="lineHeightSelect">Line Height</label>
          <select id="lineHeightSelect">
            <option value="1.5">Compact (1.5)</option>
            <option value="1.75" selected>Comfort (1.75)</option>
            <option value="2.0">Airy (2.0)</option>
          </select>
        </div>
        <div class="setting-row">
          <span>Side Margins</span>
          <div class="setting-controls">
            <button id="marginDown" aria-label="Decrease side margins">M-</button>
            <button id="marginUp" aria-label="Increase side margins">M+</button>
            <span id="marginLabel" class="muted setting-val">48px</span>
          </div>
        </div>
        <div class="setting-row">
          <label for="widthSelect">Preset Width</label>
          <select id="widthSelect">
            <option value="520">Narrow (520px)</option>
            <option value="680" selected>Medium (680px)</option>
            <option value="880">Wide (880px)</option>
            <option value="9999">Full (100%)</option>
          </select>
        </div>
        <div class="setting-row">
          <span>Reading Ruler</span>
          <button id="rulerToggleBtn" type="button" aria-pressed="false" title="Highlight active paragraph and dim surroundings">Off</button>
        </div>
        <div class="setting-row" style="margin-top:4px;padding-top:8px;border-top:1px solid var(--border);">
          <span>Preset</span>
          <div class="preset-actions">
            <button id="setDefaultBtn" title="Save current settings as default for new books">Set Default</button>
            <button id="exportPrefsBtn" title="Export reading preset (.json) to share">Export</button>
            <button id="importPrefsBtn" title="Import reading preset (.json)">Import</button>
          </div>
        </div>
      </div>
    </header>

    <div class="workspace" id="workspace">
      <aside class="sidebar" id="sidebarNav" aria-label="Book Navigation and Notes">
        <div class="tablist" role="tablist" aria-label="Sidebar sections">
          <button class="tab-btn" role="tab" id="tabToc" aria-selected="true" aria-controls="panelToc">__ICON_TOC__<span>TOC</span></button>
          <button class="tab-btn" role="tab" id="tabMarks" aria-selected="false" aria-controls="panelMarks">__ICON_BOOKMARK__<span>Marks</span></button>
          <button class="tab-btn" role="tab" id="tabNotes" aria-selected="false" aria-controls="panelNotes">__ICON_NOTES__<span>Notes</span></button>
          <button class="tab-btn" role="tab" id="tabSearch" aria-selected="false" aria-controls="panelSearch">__ICON_SEARCH__<span>Find</span></button>
        </div>

        <div id="panelToc" class="tab-panel" role="tabpanel" aria-labelledby="tabToc">
          <nav id="tocList" aria-label="Table of Contents"></nav>
        </div>

        <div id="panelMarks" class="tab-panel" role="tabpanel" aria-labelledby="tabMarks" hidden>
          <div id="bookmarksList" class="muted">No bookmarks yet. Press B to save one.</div>
        </div>

        <div id="panelNotes" class="tab-panel" role="tabpanel" aria-labelledby="tabNotes" hidden>
          <div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">
            <span class="muted">Select text to highlight</span>
            <button id="exportNotesBtn">__ICON_EXPORT__<span>Export</span></button>
          </div>
          <div id="highlightsList" class="muted">No highlights yet.</div>
        </div>

        <div id="panelSearch" class="tab-panel" role="tabpanel" aria-labelledby="tabSearch" hidden style="padding:0;">
          <input id="searchInput" type="search" style="width:100%;height:38px;border:none;border-radius:0;background:var(--surface);padding:0 12px;margin-bottom:6px;" aria-label="Search in book" placeholder="Search in book (Enter)..." />
          <div id="searchResults" style="padding:0 8px 10px;"></div>
        </div>
      </aside>

      <main class="reader-pane" id="readerPane" aria-label="Book content" tabindex="0">
        <div id="errorBanner" class="error-banner" role="alert" hidden></div>
        <article class="chapter-content" id="chapterContent"></article>
      </main>

      <aside id="splitNotesPane" class="split-notes-pane" hidden aria-label="Split Markdown Notes">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <strong style="font-size:13px;">Split Notes (.md)</strong>
          <button id="splitExportNotesBtn" style="height:26px;padding:0 8px;font-size:11px;">__ICON_EXPORT__<span>Export</span></button>
        </div>
        <div id="splitNotesList" class="muted" style="display:flex;flex-direction:column;gap:8px;font-size:12px;">Select text in the chapter to highlight or add Markdown notes.</div>
      </aside>
    </div>
  </div>

  <div id="selectionBar" class="selection-bar" hidden role="toolbar" aria-label="Highlight selection">
    <button data-color="yellow" title="Highlight yellow">Yellow</button>
    <button data-color="green" title="Highlight green">Green</button>
    <button data-color="blue" title="Highlight blue">Blue</button>
    <button id="hlNoteBtn" title="Highlight with note">__ICON_NOTES__<span>Note</span></button>
    <button id="hlDefineBtn" title="Define selected word">__ICON_SEARCH__<span>Define</span></button>
    <button id="hlCopyBtn" title="Copy quote with chapter citation">__ICON_FILE__<span>Copy</span></button>
  </div>

  <div id="dictPopover" class="dict-popover" hidden role="dialog" aria-label="Dictionary Definition">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
      <div>
        <strong id="dictWord" style="font-size:15px;"></strong>
        <span id="dictPhonetic" class="muted" style="font-size:11.5px;margin-left:6px;"></span>
      </div>
      <button id="dictCloseBtn" class="icon-btn" aria-label="Close dictionary">__ICON_CLOSE__</button>
    </div>
    <div id="dictPos" style="font-size:11px;font-weight:600;color:var(--accent);margin-bottom:4px;"></div>
    <div id="dictDef" style="font-size:12.5px;line-height:1.5;"></div>
  </div>

  <div id="noteDialog" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="noteTitle" hidden>
    <div class="modal-card">
      <h3 id="noteTitle">Add Highlight Note</h3>
      <input id="noteInput" type="text" style="width:100%;margin-bottom:12px;" placeholder="Write your note..." />
      <div style="text-align:right;display:flex;gap:6px;justify-content:flex-end;">
        <button id="noteCancelBtn">Cancel</button>
        <button id="noteSaveBtn" class="active-btn">Save</button>
      </div>
    </div>
  </div>

  <div id="gotoDialog" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="gotoTitle" hidden>
    <div class="modal-card">
      <h3 id="gotoTitle">Go to Chapter or %</h3>
      <p class="muted" style="margin:0 0 10px;">Enter chapter number (e.g. 5) or percentage (e.g. 40%).</p>
      <input id="gotoInput" type="text" style="width:100%;margin-bottom:12px;" placeholder="e.g. 5 or 40%" />
      <div style="text-align:right;display:flex;gap:6px;justify-content:flex-end;">
        <button id="gotoCancelBtn">Cancel</button>
        <button id="gotoConfirmBtn" class="active-btn">Go</button>
      </div>
    </div>
  </div>

  <div id="shortcutsDialog" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="shortcutsTitle" hidden>
    <div class="modal-card">
      <h3 id="shortcutsTitle">Keyboard Shortcuts</h3>
      <div class="shortcut-row"><span>Next / Previous page</span><span><kbd>→</kbd> / <kbd>←</kbd></span></div>
      <div class="shortcut-row"><span>Zoom in / out / reset</span><span><kbd>Ctrl + =</kbd> / <kbd>-</kbd> / <kbd>0</kbd></span></div>
      <div class="shortcut-row"><span>Bookmark current position</span><kbd>B</kbd></div>
      <div class="shortcut-row"><span>Go to chapter / %</span><kbd>G</kbd></div>
      <div class="shortcut-row"><span>Toggle Sidebar</span><kbd>T</kbd></div>
      <div class="shortcut-row"><span>Toggle Focus Mode</span><kbd>F</kbd></div>
      <div class="shortcut-row"><span>Search in book</span><kbd>/</kbd></div>
      <div class="shortcut-row"><span>Close dialog / Exit Focus</span><kbd>Esc</kbd></div>
      <div style="margin-top:14px;text-align:right;">
        <button id="closeHelpBtn">__ICON_CLOSE__<span>Close</span></button>
      </div>
    </div>
  </div>

  <script nonce="__NONCE__">
    const vscode = acquireVsCodeApi();
    const FONT_STACKS = {
      serif: 'Georgia, "Charter", "Times New Roman", serif',
      editorial: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
      sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      humanist: '"Hind Vadodara", "Segoe UI", sans-serif',
      opendyslexic: '"OpenDyslexic", "OpenDyslexic3", "Comic Sans MS", sans-serif',
      mono: '"JetBrainsMono NF", ui-monospace, SFMono-Regular, Consolas, monospace'
    };
    let state = {
      chapterCount: 0,
      currentIndex: 0,
      currentTitle: "",
      currentMins: 1,
      fontSize: 18,
      fontFamily: "serif",
      customFont: "",
      maxWidth: 720,
      sideMargin: 48,
      lineHeight: 1.75,
      viewMode: "scroll",
      currentPage: 0,
      totalPages: 1,
      pageStep: 0,
      bookmarks: [],
      highlights: [],
      pendingSelection: "",
      pendingAssetQueue: []
    };

    const el = (id) => document.getElementById(id);

    function announce(text) { el("liveStatus").textContent = text; }

    function truncateMiddle(text, maxLen = 42) {
      if (!text || text.length <= maxLen) return text;
      const keep = Math.floor((maxLen - 3) / 2);
      return text.slice(0, keep + ((maxLen - 3) % 2)) + "..." + text.slice(text.length - keep);
    }

    function currentScrollRatio() {
      if (state.viewMode !== "scroll") {
        return state.totalPages > 1 ? state.currentPage / (state.totalPages - 1) : 0;
      }
      const pane = el("readerPane");
      const maxScroll = Math.max(1, pane.scrollHeight - pane.clientHeight);
      return pane.scrollTop / maxScroll;
    }

    function updateNavSummary(ratio) {
      const totalPct = state.chapterCount > 0 ? (((state.currentIndex + ratio) / state.chapterCount) * 100) : 0;
      const clamped = Math.min(100, Math.max(0, totalPct));
      el("progressFill").style.transform = "scaleX(" + (clamped / 100).toFixed(4) + ")";
      const nav = el("navSummary");
      if (state.viewMode !== "scroll") {
        nav.textContent = "p." + (state.currentPage + 1) + "/" + state.totalPages + " · " + clamped.toFixed(0) + "%";
        nav.title = "Chapter " + (state.currentIndex + 1) + " of " + state.chapterCount + " — Click to jump (G)";
      } else {
        nav.textContent = "Ch " + (state.currentIndex + 1) + "/" + state.chapterCount + " · " + clamped.toFixed(0) + "%";
        nav.title = "Click to jump to chapter or % (G)";
      }
    }

    function applyPaginationLayout(restoreRatio = null) {
      const pane = el("readerPane");
      const content = el("chapterContent");
      const isPaginated = state.viewMode !== "scroll";
      pane.classList.toggle("paginated", isPaginated);
      pane.classList.toggle("double-page", state.viewMode === "double-page");

      if (!isPaginated) {
        content.style.width = "";
        content.style.height = "";
        content.style.columnWidth = "";
        content.style.columnCount = "";
        content.scrollLeft = 0;
        return;
      }

      const cs = getComputedStyle(content);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const presetBase = state.maxWidth >= 9000 ? 64 : Math.round(state.maxWidth * 0.06);
      const gutter = Math.max(24, Math.min(180, Math.round(presetBase + state.sideMargin * 0.45)));
      document.documentElement.style.setProperty("--reader-gutter", gutter + "px");
      const rawBoxWidth = Math.max(280, pane.clientWidth - state.sideMargin * 2);
      const innerWidth = Math.max(220, rawBoxWidth - padX);
      const boxHeight = Math.max(260, pane.clientHeight - 86);

      if (state.viewMode === "double-page" && innerWidth >= 460) {
        const colW = Math.floor((innerWidth - gutter) / 2);
        const exactInner = colW * 2 + gutter;
        content.style.width = (exactInner + padX) + "px";
        content.style.height = boxHeight + "px";
        content.style.columnWidth = colW + "px";
        content.style.columnCount = "auto";
        content.style.columnGap = gutter + "px";
        state.pageStep = exactInner + gutter;
      } else {
        content.style.width = (innerWidth + padX) + "px";
        content.style.height = boxHeight + "px";
        content.style.columnWidth = innerWidth + "px";
        content.style.columnCount = "auto";
        content.style.columnGap = gutter + "px";
        state.pageStep = innerWidth + gutter;
      }

      const maxScrollLeft = Math.max(0, content.scrollWidth - content.clientWidth);
      state.totalPages = maxScrollLeft <= 4 ? 1 : Math.floor((maxScrollLeft + state.pageStep - 4) / state.pageStep) + 1;
      if (restoreRatio !== null) {
        state.currentPage = Math.min(state.totalPages - 1, Math.max(0, Math.round(restoreRatio * (state.totalPages - 1))));
      } else {
        state.currentPage = Math.min(state.totalPages - 1, Math.max(0, state.currentPage));
      }
      content.scrollLeft = state.currentPage * state.pageStep;
    }

    function applyTypography() {
      const custom = state.customFont ? ('"' + state.customFont.replace(/["\\]/g, "") + '", serif') : FONT_STACKS.serif;
      const fontStack = state.fontFamily === "custom" ? custom : (FONT_STACKS[state.fontFamily] || FONT_STACKS.serif);
      document.documentElement.style.setProperty("--reader-font-size", state.fontSize + "px");
      document.documentElement.style.setProperty("--reader-font", fontStack);
      document.documentElement.style.setProperty("--reader-side-margin", state.sideMargin + "px");
      document.documentElement.style.setProperty("--reader-line-height", String(state.lineHeight));
      el("fontSizeLabel").textContent = state.fontSize + "px";
      el("marginLabel").textContent = state.sideMargin + "px";
      el("customFontRow").hidden = state.fontFamily !== "custom";
      requestAnimationFrame(() => {
        applyPaginationLayout();
        updateNavSummary(currentScrollRatio());
      });
    }

    function currentPrefsPayload() {
      return {
        theme: document.body.getAttribute("data-theme") || "auto",
        fontSize: state.fontSize,
        fontFamily: state.fontFamily,
        customFont: state.customFont,
        maxWidth: state.maxWidth,
        sideMargin: state.sideMargin,
        lineHeight: state.lineHeight,
        viewMode: state.viewMode,
        readingRuler: Boolean(state.readingRuler)
      };
    }

    function savePrefs() {
      vscode.postMessage({ type: "savePrefs", ...currentPrefsPayload() });
    }

    function applyReadingRuler(enabled) {
      state.readingRuler = Boolean(enabled);
      document.body.classList.toggle("reading-ruler", state.readingRuler);
      const btn = el("rulerToggleBtn");
      if (btn) {
        btn.textContent = state.readingRuler ? "On" : "Off";
        btn.setAttribute("aria-pressed", String(state.readingRuler));
        btn.classList.toggle("active-btn", state.readingRuler);
      }
    }

    function applyPrefsFromHost(prefs) {
      if (!prefs) return;
      state.fontSize = prefs.fontSize || 18;
      state.fontFamily = prefs.fontFamily || "serif";
      state.customFont = prefs.customFont || "";
      state.maxWidth = prefs.maxWidth || 680;
      state.sideMargin = typeof prefs.sideMargin === "number" ? prefs.sideMargin : 48;
      state.lineHeight = prefs.lineHeight || 1.75;
      state.viewMode = prefs.viewMode || "scroll";
      applyReadingRuler(Boolean(prefs.readingRuler));
      applyTypography();
      const theme = prefs.theme || "auto";
      document.body.setAttribute("data-theme", theme);
      el("themeSelect").value = theme;
      el("fontFamilySelect").value = state.fontFamily;
      el("customFontInput").value = state.customFont;
      el("lineHeightSelect").value = String(state.lineHeight);
      const validWidths = ["520", "680", "880", "9999"];
      el("widthSelect").value = validWidths.includes(String(state.maxWidth)) ? String(state.maxWidth) : "680";
      updateViewModeButton();
    }

    function switchTab(tabId) {
      const tabs = [
        ["tabToc", "panelToc"],
        ["tabMarks", "panelMarks"],
        ["tabNotes", "panelNotes"],
        ["tabSearch", "panelSearch"]
      ];
      for (const [t, p] of tabs) {
        const active = t === tabId;
        el(t).setAttribute("aria-selected", String(active));
        el(p).hidden = !active;
      }
      if (el("workspace").classList.contains("toc-hidden")) toggleToc();
    }

    function renderToc(items, container, depth = 0) {
      for (const item of items) {
        const node = document.createElement("div");
        node.className = "toc-node";

        const row = document.createElement("div");
        row.className = "toc-row";
        row.style.paddingLeft = (depth * 14) + "px";

        const hasChildren = item.children && item.children.length > 0;
        let childWrap = null;

        if (hasChildren) {
          const startCollapsed = depth >= 1;
          const toggle = document.createElement("button");
          toggle.className = "toc-toggle";
          toggle.setAttribute("aria-label", "Toggle subsections");
          toggle.setAttribute("aria-expanded", String(!startCollapsed));
          toggle.innerHTML = startCollapsed ? '__ICON_NEXT__' : '__ICON_CHEVRON_DOWN__';
          row.appendChild(toggle);

          childWrap = document.createElement("div");
          childWrap.className = "toc-children";
          childWrap.hidden = startCollapsed;
          renderToc(item.children, childWrap, depth + 1);

          toggle.addEventListener("click", (e) => {
            e.stopPropagation();
            const isHidden = childWrap.hidden;
            childWrap.hidden = !isHidden;
            toggle.setAttribute("aria-expanded", String(isHidden));
            toggle.innerHTML = isHidden ? '__ICON_CHEVRON_DOWN__' : '__ICON_NEXT__';
          });
        } else {
          const spacer = document.createElement("span");
          spacer.className = "toc-spacer";
          spacer.setAttribute("aria-hidden", "true");
          row.appendChild(spacer);
        }

        const btn = document.createElement("button");
        btn.className = "toc-item" + (depth === 0 ? " depth-0" : "");
        btn.textContent = item.title;
        btn.dataset.index = String(item.chapterIndex);
        if (item.fragment) btn.dataset.fragment = item.fragment;
        btn.addEventListener("click", () => goToChapter(item.chapterIndex, 0, item.fragment));
        row.appendChild(btn);

        node.appendChild(row);
        if (childWrap) node.appendChild(childWrap);
        container.appendChild(node);
      }
    }

    function renderBookmarks() {
      const box = el("bookmarksList");
      box.innerHTML = "";
      if (state.bookmarks.length === 0) {
        box.className = "muted";
        box.textContent = "No bookmarks yet. Press B to save one.";
        return;
      }
      box.className = "";
      for (const bm of state.bookmarks) {
        const card = document.createElement("div");
        card.className = "list-card";
        const row = document.createElement("div");
        row.className = "card-row";
        const jumpBtn = document.createElement("button");
        jumpBtn.style.cssText = "border:none;background:transparent;padding:0;height:auto;text-align:left;font-weight:600;flex:1;justify-content:flex-start;";
        jumpBtn.textContent = bm.label + " (" + Math.round(bm.scrollRatio * 100) + "%)";
        jumpBtn.addEventListener("click", () => goToChapter(bm.chapter, bm.scrollRatio));
        const delBtn = document.createElement("button");
        delBtn.className = "icon-btn";
        delBtn.textContent = "×";
        delBtn.setAttribute("aria-label", "Delete bookmark");
        delBtn.addEventListener("click", () => vscode.postMessage({ type: "removeBookmark", id: bm.id }));
        const sub = document.createElement("div");
        sub.className = "muted";
        sub.textContent = bm.chapterTitle;
        row.append(jumpBtn, delBtn);
        card.append(row, sub);
        box.appendChild(card);
      }
      const splitBox = el("splitNotesList");
      if (splitBox) {
        splitBox.innerHTML = "";
        if (state.highlights.length === 0) {
          splitBox.textContent = "Select text in the chapter to highlight or add Markdown notes.";
        } else {
          for (const hl of state.highlights) {
            const c = document.createElement("div");
            c.className = "list-card";
            const q = document.createElement("div");
            q.style.cssText = "border-left:3px solid var(--hl-" + hl.color + ");padding-left:8px;font-style:italic;";
            q.textContent = hl.text.slice(0, 180) + (hl.text.length > 180 ? "…" : "");
            c.appendChild(q);
            if (hl.note) {
              const n = document.createElement("div");
              n.style.marginTop = "6px";
              n.textContent = hl.note;
              c.appendChild(n);
            }
            splitBox.appendChild(c);
          }
        }
      }
    }

    function renderHighlights() {
      const box = el("highlightsList");
      box.innerHTML = "";
      if (state.highlights.length === 0) {
        box.className = "muted";
        box.textContent = "No highlights yet. Select text in the chapter.";
        return;
      }
      box.className = "";
      for (const hl of state.highlights) {
        const card = document.createElement("div");
        card.className = "list-card";
        const row = document.createElement("div");
        row.className = "card-row";
        const jumpBtn = document.createElement("button");
        jumpBtn.style.cssText = "border:none;background:transparent;padding:0;height:auto;text-align:left;font-weight:600;flex:1;justify-content:flex-start;";
        const swatch = document.createElement("span");
        swatch.className = "hl-swatch";
        swatch.style.background = "var(--hl-" + hl.color + ")";
        jumpBtn.append(swatch, document.createTextNode(hl.chapterTitle));
        jumpBtn.addEventListener("click", () => goToChapter(hl.chapter));
        const delBtn = document.createElement("button");
        delBtn.className = "icon-btn";
        delBtn.textContent = "×";
        delBtn.setAttribute("aria-label", "Delete highlight");
        delBtn.addEventListener("click", () => vscode.postMessage({ type: "removeHighlight", id: hl.id }));
        const quote = document.createElement("div");
        quote.style.marginTop = "4px";
        quote.textContent = '"' + hl.text.slice(0, 140) + (hl.text.length > 140 ? "..." : "") + '"';
        row.append(jumpBtn, delBtn);
        card.append(row, quote);
        if (hl.note) {
          const noteEl = document.createElement("div");
          noteEl.className = "muted";
          noteEl.style.marginTop = "3px";
          noteEl.textContent = "Note: " + hl.note;
          card.appendChild(noteEl);
        }
        box.appendChild(card);
      }
      const splitBox = el("splitNotesList");
      if (splitBox) {
        splitBox.innerHTML = "";
        if (state.highlights.length === 0) {
          splitBox.textContent = "Select text in the chapter to highlight or add Markdown notes.";
        } else {
          for (const hl of state.highlights) {
            const c = document.createElement("div");
            c.className = "list-card";
            const q = document.createElement("div");
            q.style.cssText = "border-left:3px solid var(--hl-" + hl.color + ");padding-left:8px;font-style:italic;";
            q.textContent = hl.text.slice(0, 180) + (hl.text.length > 180 ? "…" : "");
            c.appendChild(q);
            if (hl.note) {
              const n = document.createElement("div");
              n.style.marginTop = "6px";
              n.textContent = hl.note;
              c.appendChild(n);
            }
            splitBox.appendChild(c);
          }
        }
      }
    }

    function applyInlineHighlights() {
      const container = el("chapterContent");
      const chapterHls = state.highlights.filter((h) => h.chapter === state.currentIndex);
      if (chapterHls.length === 0) return;
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const hl of chapterHls) {
        const snippet = hl.text.slice(0, 120);
        for (const node of nodes) {
          if (!node.parentNode || node.parentNode.nodeName === "MARK") continue;
          const idx = node.nodeValue.indexOf(snippet);
          if (idx >= 0) {
            const range = document.createRange();
            range.setStart(node, idx);
            range.setEnd(node, Math.min(node.nodeValue.length, idx + snippet.length));
            const mark = document.createElement("mark");
            mark.className = "hl-" + hl.color;
            if (hl.note) mark.title = hl.note;
            try { range.surroundContents(mark); } catch {}
            break;
          }
        }
      }
    }

    function updateNavState(activeFragment = null) {
      let activeBtn = null;
      const allTocBtns = document.querySelectorAll(".toc-item");
      let exactMatchBtn = null;
      let firstChMatchBtn = null;
      allTocBtns.forEach((btn) => {
        btn.classList.remove("active");
        btn.removeAttribute("aria-current");
        if (Number(btn.dataset.index) === state.currentIndex) {
          if (!firstChMatchBtn) firstChMatchBtn = btn;
          if (!activeFragment ? !btn.dataset.fragment : btn.dataset.fragment === activeFragment) {
            if (!exactMatchBtn) exactMatchBtn = btn;
          }
        }
      });
      activeBtn = exactMatchBtn || firstChMatchBtn;
      if (activeBtn) {
        activeBtn.classList.add("active");
        activeBtn.setAttribute("aria-current", "page");
        let parent = activeBtn.closest(".toc-children");
        while (parent) {
          parent.hidden = false;
          const prevRow = parent.previousElementSibling;
          const tog = prevRow ? prevRow.querySelector(".toc-toggle") : null;
          if (tog) { tog.setAttribute("aria-expanded", "true"); tog.innerHTML = '__ICON_CHEVRON_DOWN__'; }
          parent = parent.parentElement ? parent.parentElement.closest(".toc-children") : null;
        }
        activeBtn.scrollIntoView({ block: "nearest" });
      }
    }

    function scrollToFragment(fragment) {
      if (!fragment) return false;
      const target = document.getElementById(fragment) || el("chapterContent").querySelector('[name="' + CSS.escape(fragment) + '"]');
      if (!target) return false;
      if (state.viewMode === "scroll") {
        target.scrollIntoView({ block: "start" });
        return true;
      }
      const content = el("chapterContent");
      const contentRect = content.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const relLeft = (targetRect.left - contentRect.left) + content.scrollLeft;
      const targetPage = Math.min(state.totalPages - 1, Math.max(0, Math.floor(relLeft / Math.max(1, state.pageStep))));
      state.currentPage = targetPage;
      content.scrollLeft = targetPage * state.pageStep;
      return true;
    }

    function prevPageOrChapter() {
      if (state.viewMode !== "scroll" && state.currentPage > 0) {
        state.currentPage--;
        el("chapterContent").scrollLeft = state.currentPage * state.pageStep;
        const ratio = currentScrollRatio();
        updateNavSummary(ratio);
        updateNavState();
        vscode.postMessage({ type: "saveScroll", chapter: state.currentIndex, scrollRatio: ratio, mins: state.currentMins });
        return;
      }
      if (state.currentIndex > 0) goToChapter(state.currentIndex - 1, state.viewMode === "scroll" ? 0 : 1);
    }

    function nextPageOrChapter() {
      if (state.viewMode !== "scroll" && state.currentPage < state.totalPages - 1) {
        state.currentPage++;
        el("chapterContent").scrollLeft = state.currentPage * state.pageStep;
        const ratio = currentScrollRatio();
        updateNavSummary(ratio);
        updateNavState();
        vscode.postMessage({ type: "saveScroll", chapter: state.currentIndex, scrollRatio: ratio, mins: state.currentMins });
        return;
      }
      if (state.currentIndex < state.chapterCount - 1) goToChapter(state.currentIndex + 1, 0);
    }

    function goToChapter(index, scrollRatio = 0, fragment = undefined) {
      if (index < 0 || index >= state.chapterCount) return;
      if (index === state.currentIndex && fragment && scrollToFragment(fragment)) {
        const ratio = currentScrollRatio();
        updateNavSummary(ratio);
        updateNavState(fragment);
        vscode.postMessage({ type: "saveScroll", chapter: state.currentIndex, scrollRatio: ratio, mins: state.currentMins });
        return;
      }
      state.currentIndex = index;
      vscode.postMessage({ type: "loadChapter", index, scrollRatio, fragment });
      updateNavState(fragment);
    }

    function toggleToc() {
      const hidden = el("workspace").classList.toggle("toc-hidden");
      el("toggleToc").setAttribute("aria-expanded", String(!hidden));
      applyPaginationLayout();
      updateNavSummary(currentScrollRatio());
    }

    function toggleFocusMode(forceOff = false) {
      const app = el("appRoot");
      const isFocus = forceOff ? false : !app.classList.contains("focus-mode");
      app.classList.toggle("focus-mode", isFocus);
      el("exitFocusBtn").hidden = !isFocus;
      el("toggleFocus").setAttribute("aria-pressed", String(isFocus));
      applyPaginationLayout();
      updateNavSummary(currentScrollRatio());
    }

    function addCurrentBookmark() {
      const ratio = currentScrollRatio();
      vscode.postMessage({
        type: "addBookmark",
        chapter: state.currentIndex,
        chapterTitle: state.currentTitle,
        scrollRatio: ratio,
        label: "Ch. " + (state.currentIndex + 1)
      });
      announce("Bookmark saved");
    }

    function closePopovers() {
      el("settingsPopover").hidden = true;
      el("exportPopover").hidden = true;
      el("settingsBtn").setAttribute("aria-expanded", "false");
      el("exportMenuBtn").setAttribute("aria-expanded", "false");
    }

    el("tabToc").addEventListener("click", () => switchTab("tabToc"));
    el("tabMarks").addEventListener("click", () => switchTab("tabMarks"));
    el("tabNotes").addEventListener("click", () => switchTab("tabNotes"));
    el("tabSearch").addEventListener("click", () => switchTab("tabSearch"));

    el("tocList").addEventListener("keydown", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement) || !target.classList.contains("toc-item")) return;
      const row = target.closest(".toc-row");
      const node = row ? row.parentElement : null;
      const toggle = row ? row.querySelector(".toc-toggle") : null;
      const childWrap = node ? node.querySelector(":scope > .toc-children") : null;
      if (e.key === "ArrowRight" && toggle && childWrap && childWrap.hidden) {
        e.preventDefault();
        toggle.click();
      } else if (e.key === "ArrowLeft" && toggle && childWrap && !childWrap.hidden) {
        e.preventDefault();
        toggle.click();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const visibleItems = [...el("tocList").querySelectorAll(".toc-item")].filter((btn) => btn.offsetParent !== null);
        const idx = visibleItems.indexOf(target);
        const nextIdx = e.key === "ArrowDown" ? Math.min(visibleItems.length - 1, idx + 1) : Math.max(0, idx - 1);
        visibleItems[nextIdx]?.focus();
      }
    });

    el("navSummary").addEventListener("click", () => { closePopovers(); el("gotoDialog").hidden = false; el("gotoInput").focus(); });
    el("toggleToc").addEventListener("click", toggleToc);
    el("toggleFocus").addEventListener("click", () => toggleFocusMode(false));
    el("exitFocusBtn").addEventListener("click", () => toggleFocusMode(true));
    el("bookmarkBtn").addEventListener("click", addCurrentBookmark);

    el("exportChBtn").addEventListener("click", () => { closePopovers(); vscode.postMessage({ type: "exportChapterMarkdown", chapter: state.currentIndex }); });
    el("exportBookBtn").addEventListener("click", () => { closePopovers(); vscode.postMessage({ type: "exportBookMarkdown" }); });
    el("exportNotesMenuBtn").addEventListener("click", () => { closePopovers(); vscode.postMessage({ type: "exportNotes" }); });
    el("exportNotesBtn").addEventListener("click", () => vscode.postMessage({ type: "exportNotes" }));
    el("setDefaultBtn").addEventListener("click", () => {
      vscode.postMessage({ type: "setDefaultPrefs", ...currentPrefsPayload() });
    });
    el("exportPrefsBtn").addEventListener("click", () => {
      vscode.postMessage({ type: "exportPrefs" });
    });
    el("importPrefsBtn").addEventListener("click", () => {
      vscode.postMessage({ type: "importPrefs" });
    });

    el("exportMenuBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      const wasHidden = el("exportPopover").hidden;
      closePopovers();
      el("exportPopover").hidden = !wasHidden;
      el("exportMenuBtn").setAttribute("aria-expanded", String(wasHidden));
      if (wasHidden) el("exportChBtn").focus();
    });
    el("settingsBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      const wasHidden = el("settingsPopover").hidden;
      closePopovers();
      el("settingsPopover").hidden = !wasHidden;
      el("settingsBtn").setAttribute("aria-expanded", String(wasHidden));
      if (wasHidden) el("themeSelect").focus();
    });
    document.addEventListener("click", (e) => {
      if (!el("settingsPopover").contains(e.target) && !el("exportPopover").contains(e.target)) {
        closePopovers();
      }
    });

    el("helpBtn").addEventListener("click", () => { closePopovers(); el("shortcutsDialog").hidden = false; el("closeHelpBtn").focus(); });
    el("closeHelpBtn").addEventListener("click", () => { el("shortcutsDialog").hidden = true; el("helpBtn").focus(); });
    el("gotoCancelBtn").addEventListener("click", () => { el("gotoDialog").hidden = true; });
    el("gotoConfirmBtn").addEventListener("click", () => {
      const val = el("gotoInput").value.trim();
      if (val.endsWith("%")) {
        const pct = Math.max(0, Math.min(100, parseFloat(val) || 0)) / 100;
        const target = Math.min(state.chapterCount - 1, Math.floor(pct * state.chapterCount));
        goToChapter(target, 0);
      } else {
        const num = parseInt(val, 10);
        if (!Number.isNaN(num)) goToChapter(Math.max(0, Math.min(state.chapterCount - 1, num - 1)));
      }
      el("gotoDialog").hidden = true;
    });

    el("themeSelect").addEventListener("change", (e) => { document.body.setAttribute("data-theme", e.target.value); savePrefs(); });
    el("fontFamilySelect").addEventListener("change", (e) => { state.fontFamily = e.target.value; applyTypography(); savePrefs(); });
    el("customFontInput").addEventListener("input", (e) => { state.customFont = e.target.value.trim(); applyTypography(); savePrefs(); });
    el("lineHeightSelect").addEventListener("change", (e) => {
      state.lineHeight = Number(e.target.value) || 1.75;
      applyTypography();
      savePrefs();
    });

    function bindHoldRepeat(btn, stepFn) {
      let delayTimer = null;
      let repeatTimer = null;
      let didHold = false;
      const stop = () => {
        clearTimeout(delayTimer);
        clearInterval(repeatTimer);
        delayTimer = null;
        repeatTimer = null;
        if (didHold) {
          savePrefs();
          didHold = false;
        }
      };
      btn.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        didHold = false;
        stepFn();
        savePrefs();
        delayTimer = setTimeout(() => {
          didHold = true;
          repeatTimer = setInterval(() => {
            stepFn();
          }, 55);
        }, 280);
      });
      btn.addEventListener("pointerup", stop);
      btn.addEventListener("pointerleave", stop);
      btn.addEventListener("pointercancel", stop);
    }

    bindHoldRepeat(el("fontDown"), () => { state.fontSize = Math.max(13, state.fontSize - 1); applyTypography(); });
    bindHoldRepeat(el("fontUp"), () => { state.fontSize = Math.min(28, state.fontSize + 1); applyTypography(); });
    bindHoldRepeat(el("marginDown"), () => { state.sideMargin = Math.max(8, state.sideMargin - 10); applyTypography(); });
    bindHoldRepeat(el("marginUp"), () => { state.sideMargin = Math.min(600, state.sideMargin + 10); applyTypography(); });

    el("widthSelect").addEventListener("change", (e) => {
      state.maxWidth = Number(e.target.value) || 680;
      const paneWidth = el("readerPane").clientWidth || 1000;
      if (state.maxWidth >= 9000) {
        state.sideMargin = 24;
      } else {
        const target = state.viewMode === "double-page" ? Math.round(state.maxWidth * 1.65) : state.maxWidth;
        state.sideMargin = Math.max(16, Math.min(480, Math.floor((paneWidth - target) / 2)));
      }
      applyTypography();
      savePrefs();
    });
    const VIEW_MODES = ["scroll", "single-page", "double-page"];
    const VIEW_LABELS = { "scroll": "Scroll", "single-page": "1 Page", "double-page": "2 Pages" };

    function updateViewModeButton() {
      el("viewModeLabel").textContent = VIEW_LABELS[state.viewMode] || "Scroll";
    }

    el("viewModeBtn").addEventListener("click", () => {
      const ratio = currentScrollRatio();
      const idx = VIEW_MODES.indexOf(state.viewMode);
      state.viewMode = VIEW_MODES[(idx + 1) % VIEW_MODES.length];
      updateViewModeButton();
      applyPaginationLayout(ratio);
      updateNavSummary(currentScrollRatio());
      updateNavState();
      savePrefs();
    });

    let wheelAccum = 0;
    let lastWheelTurn = 0;
    el("readerPane").addEventListener("wheel", (e) => {
      if (state.viewMode === "scroll") return;
      e.preventDefault();
      const now = Date.now();
      if (now - lastWheelTurn < 95) return;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if ((delta > 0 && wheelAccum < 0) || (delta < 0 && wheelAccum > 0)) {
        wheelAccum = 0;
      }
      wheelAccum += delta;
      if (Math.abs(wheelAccum) < 36) return;
      const dir = wheelAccum > 0 ? 1 : -1;
      wheelAccum = 0;
      lastWheelTurn = now;
      if (dir > 0) nextPageOrChapter();
      else prevPageOrChapter();
    }, { passive: false });
    window.addEventListener("resize", () => {
      applyPaginationLayout();
      updateNavSummary(currentScrollRatio());
    });

    el("searchInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") vscode.postMessage({ type: "search", query: e.target.value });
      else if (e.key === "Escape") { e.target.value = ""; el("searchResults").innerHTML = ""; el("readerPane").focus(); }
    });

    el("chapterContent").addEventListener("mouseup", () => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : "";
      if (text.length < 3) { el("selectionBar").hidden = true; return; }
      state.pendingSelection = text;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      const bar = el("selectionBar");
      bar.style.top = Math.max(8, rect.top - 40) + "px";
      bar.style.left = Math.max(8, Math.min(window.innerWidth - 240, rect.left)) + "px";
      bar.hidden = false;
    });

    document.querySelectorAll("#selectionBar [data-color]").forEach((btn) => {
      btn.addEventListener("click", () => {
        vscode.postMessage({
          type: "addHighlight",
          chapter: state.currentIndex,
          chapterTitle: state.currentTitle,
          text: state.pendingSelection,
          note: "",
          color: btn.dataset.color
        });
        el("selectionBar").hidden = true;
        window.getSelection()?.removeAllRanges();
      });
    });

    el("hlNoteBtn").addEventListener("click", () => {
      el("selectionBar").hidden = true;
      el("noteInput").value = "";
      el("noteDialog").hidden = false;
      el("noteInput").focus();
    });
    el("hlCopyBtn").addEventListener("click", async () => {
      const citation = '"' + state.pendingSelection + '" — ' + (state.currentTitle || "Book");
      try { await navigator.clipboard.writeText(citation); } catch {}
      el("selectionBar").hidden = true;
      announce("Quote copied with citation.");
    });
    el("dictCloseBtn").addEventListener("click", () => { el("dictPopover").hidden = true; });
    el("hlDefineBtn").addEventListener("click", async () => {
      const barRect = el("selectionBar").getBoundingClientRect();
      el("selectionBar").hidden = true;
      const word = (state.pendingSelection || "").split(/\s+/)[0].replace(/[^a-zA-Z'-]/g, "").toLowerCase();
      if (!word) return;
      el("dictWord").textContent = word;
      el("dictPhonetic").textContent = "";
      el("dictPos").textContent = "Looking up...";
      el("dictDef").textContent = "";
      const pop = el("dictPopover");
      pop.style.top = Math.min(window.innerHeight - 180, Math.max(54, barRect.bottom + 8)) + "px";
      pop.style.left = Math.min(window.innerWidth - 316, Math.max(12, barRect.left)) + "px";
      pop.hidden = false;
      try {
        const res = await fetch("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(word));
        if (!res.ok) throw new Error("not found");
        const data = await res.json();
        const entry = data && data[0];
        const meaning = entry?.meanings?.[0];
        el("dictPhonetic").textContent = entry?.phonetic || "";
        el("dictPos").textContent = meaning?.partOfSpeech || "word";
        el("dictDef").textContent = meaning?.definitions?.[0]?.definition || "No definition available.";
      } catch {
        el("dictPos").textContent = "Offline / Not Found";
        el("dictDef").textContent = 'No dictionary definition found for "' + word + '" (or offline).';
      }
    });
    el("rulerToggleBtn").addEventListener("click", () => {
      applyReadingRuler(!state.readingRuler);
      savePrefs();
    });
    el("chapterContent").addEventListener("click", (e) => {
      if (!state.readingRuler) return;
      document.querySelectorAll("#chapterContent .ruler-active").forEach((n) => n.classList.remove("ruler-active"));
      const target = e.target.closest("p, li, blockquote");
      if (target) target.classList.add("ruler-active");
    });
    el("splitNotesBtn").addEventListener("click", () => {
      const pane = el("splitNotesPane");
      const open = pane.hidden;
      pane.hidden = !open;
      el("workspace").classList.toggle("split-notes", open);
      el("splitNotesBtn").setAttribute("aria-expanded", String(open));
      el("splitNotesBtn").classList.toggle("active-btn", open);
    });
    el("splitExportNotesBtn").addEventListener("click", () => vscode.postMessage({ type: "exportNotes" }));
    el("importFontFileBtn").addEventListener("click", () => el("customFontFileInput").click());
    el("customFontFileInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const fontName = file.name.replace(/\.(ttf|otf|woff2)$/i, "");
      try {
        const buf = await file.arrayBuffer();
        const face = new FontFace(fontName, buf);
        await face.load();
        document.fonts.add(face);
        state.fontFamily = "custom";
        state.customFont = fontName;
        el("customFontInput").value = fontName;
        applyTypography();
        savePrefs();
      } catch {}
    });
    el("noteCancelBtn").addEventListener("click", () => { el("noteDialog").hidden = true; });
    el("noteSaveBtn").addEventListener("click", () => {
      const note = el("noteInput").value.trim();
      vscode.postMessage({
        type: "addHighlight",
        chapter: state.currentIndex,
        chapterTitle: state.currentTitle,
        text: state.pendingSelection,
        note,
        color: "yellow"
      });
      el("noteDialog").hidden = true;
      window.getSelection()?.removeAllRanges();
    });

    let scrollTimer = null;
    el("readerPane").addEventListener("scroll", () => {
      if (state.viewMode !== "scroll") return;
      const ratio = currentScrollRatio();
      updateNavSummary(ratio);
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        vscode.postMessage({ type: "saveScroll", chapter: state.currentIndex, scrollRatio: ratio, mins: state.currentMins });
      }, 250);
    });

    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        state.fontSize = Math.min(28, state.fontSize + 2);
        applyTypography();
        savePrefs();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "-") {
        e.preventDefault();
        state.fontSize = Math.max(13, state.fontSize - 2);
        applyTypography();
        savePrefs();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "0") {
        e.preventDefault();
        state.fontSize = 18;
        applyTypography();
        savePrefs();
        return;
      }
      if (e.key === "Escape") {
        const wasSettings = !el("settingsPopover").hidden;
        const wasExport = !el("exportPopover").hidden;
        closePopovers();
        el("selectionBar").hidden = true;
        if (!el("shortcutsDialog").hidden) { el("shortcutsDialog").hidden = true; el("helpBtn").focus(); return; }
        if (!el("gotoDialog").hidden) { el("gotoDialog").hidden = true; el("readerPane").focus(); return; }
        if (!el("noteDialog").hidden) { el("noteDialog").hidden = true; el("readerPane").focus(); return; }
        if (wasSettings) { el("settingsBtn").focus(); return; }
        if (wasExport) { el("exportMenuBtn").focus(); return; }
        if (el("appRoot").classList.contains("focus-mode")) { toggleFocusMode(true); return; }
      }
      if (document.activeElement && (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "SELECT")) return;
      if (e.key === "ArrowLeft") prevPageOrChapter();
      else if (e.key === "ArrowRight") nextPageOrChapter();
      else if (e.key.toLowerCase() === "t") toggleToc();
      else if (e.key.toLowerCase() === "f") toggleFocusMode(false);
      else if (e.key.toLowerCase() === "b") addCurrentBookmark();
      else if (e.key.toLowerCase() === "g") { el("gotoDialog").hidden = false; el("gotoInput").focus(); }
      else if (e.key === "/") { e.preventDefault(); switchTab("tabSearch"); el("searchInput").focus(); }
      else if (e.key === "?") { el("shortcutsDialog").hidden = !el("shortcutsDialog").hidden; }
    });

    window.addEventListener("message", (event) => {
      const msg = event.data;
      if (msg.type === "init") {
        state.chapterCount = msg.metadata.chapterCount;
        state.currentIndex = msg.initialChapter || 0;
        state.bookmarks = msg.bookmarks || [];
        state.highlights = msg.highlights || [];
        applyPrefsFromHost(msg.prefs);
        el("bookTitle").textContent = truncateMiddle(msg.metadata.title, 44);
        el("bookTitle").title = msg.metadata.title;
        el("bookAuthor").textContent = "— " + truncateMiddle(msg.metadata.creator, 26);
        el("bookAuthor").title = msg.metadata.creator;
        const tocList = el("tocList");
        tocList.innerHTML = "";
        renderToc(msg.toc, tocList);
        renderBookmarks();
        renderHighlights();
        updateNavState();
      } else if (msg.type === "chapter") {
        el("errorBanner").hidden = true;
        el("chapterContent").innerHTML = msg.chapter.html;
        state.currentIndex = msg.chapter.index;
        state.currentTitle = msg.chapter.title || ("Chapter " + (msg.chapter.index + 1));
        const words = typeof msg.chapter.wordCount === "number"
          ? msg.chapter.wordCount
          : (msg.chapter.markdown || "").trim().split(/\s+/).filter(Boolean).length;
        state.currentMins = Math.max(1, Math.round(words / 220));
        el("readTimeEta").textContent = "~" + state.currentMins + " min read";
        applyInlineHighlights();

        const lazyImgs = [...el("chapterContent").querySelectorAll("img[data-epub-asset]")];
        state.pendingAssetQueue = [...new Set(lazyImgs.map((img) => img.getAttribute("data-epub-asset")).filter(Boolean))];
        if (state.pendingAssetQueue.length > 0) {
          vscode.postMessage({ type: "loadAssets", paths: state.pendingAssetQueue.splice(0, 6) });
        }
        const pane = el("readerPane");
        const ratio = Number(msg.scrollRatio) || 0;
        if (state.viewMode === "scroll") {
          if (!msg.fragment || !scrollToFragment(msg.fragment)) {
            const maxScroll = Math.max(0, pane.scrollHeight - pane.clientHeight);
            pane.scrollTop = Math.round(maxScroll * ratio);
          }
          updateNavSummary(currentScrollRatio());
          updateNavState(msg.fragment);
        } else {
          state.currentPage = 0;
          requestAnimationFrame(() => {
            applyPaginationLayout(ratio);
            if (msg.fragment) scrollToFragment(msg.fragment);
            updateNavSummary(currentScrollRatio());
            updateNavState(msg.fragment);
          });
        }
        announce("Loaded chapter " + (state.currentIndex + 1) + " of " + state.chapterCount + ": " + state.currentTitle);
      } else if (msg.type === "assetsLoaded") {
        const resolved = msg.resolved || {};
        el("chapterContent").querySelectorAll("img[data-epub-asset]").forEach((img) => {
          const p = img.getAttribute("data-epub-asset");
          if (p && resolved[p]) {
            img.src = resolved[p];
            img.removeAttribute("data-epub-asset");
          }
        });
        if (state.pendingAssetQueue.length > 0) {
          vscode.postMessage({ type: "loadAssets", paths: state.pendingAssetQueue.splice(0, 6) });
        } else if (state.viewMode !== "scroll") {
          requestAnimationFrame(() => {
            applyPaginationLayout();
            updateNavSummary(currentScrollRatio());
            updateNavState();
          });
        }
      } else if (msg.type === "prefsLoaded") {
        applyPrefsFromHost(msg.prefs);
      } else if (msg.type === "openGoto") {
        el("gotoDialog").hidden = false;
        el("gotoInput").focus();
      } else if (msg.type === "bookmarksUpdated") {
        state.bookmarks = msg.bookmarks || [];
        renderBookmarks();
      } else if (msg.type === "highlightsUpdated") {
        state.highlights = msg.highlights || [];
        renderHighlights();
        applyInlineHighlights();
      } else if (msg.type === "error") {
        const banner = el("errorBanner");
        banner.textContent = "Error: " + (msg.message || "Could not load EPUB.");
        banner.hidden = false;
        el("bookTitle").textContent = "EPUB Error";
      } else if (msg.type === "searchResults") {
        const box = el("searchResults");
        box.innerHTML = "";
        if (msg.hits.length === 0) {
          const empty = document.createElement("div");
          empty.className = "muted";
          empty.textContent = "No matches found.";
          box.appendChild(empty);
          return;
        }
        for (const hit of msg.hits) {
          const item = document.createElement("button");
          item.className = "list-card";
          const strong = document.createElement("strong");
          strong.textContent = hit.chapterTitle;
          const br = document.createElement("br");
          const span = document.createElement("span");
          span.className = "muted";
          span.textContent = hit.snippet;
          item.append(strong, br, span);
          item.addEventListener("click", () => goToChapter(hit.chapterIndex));
          box.appendChild(item);
        }
        announce("Found " + msg.hits.length + " search results.");
      }
    });

    vscode.postMessage({ type: "ready" });
  </script>
</body>
</html>`;

  return html
    .replaceAll("__NONCE__", nonce)
    .replaceAll("__ICON_SIDEBAR__", ICONS.sidebar)
    .replaceAll("__ICON_FOCUS__", ICONS.focus)
    .replaceAll("__ICON_FOCUS_EXIT__", ICONS.focusExit)
    .replaceAll("__ICON_NEXT__", ICONS.next)
    .replaceAll("__ICON_BOOKMARK__", ICONS.bookmark)
    .replaceAll("__ICON_EXPORT__", ICONS.exportMd)
    .replaceAll("__ICON_FONT__", ICONS.font)
    .replaceAll("__ICON_HELP__", ICONS.help)
    .replaceAll("__ICON_FILE__", ICONS.fileText)
    .replaceAll("__ICON_BOOK__", ICONS.book)
    .replaceAll("__ICON_NOTES__", ICONS.notes)
    .replaceAll("__ICON_TOC__", ICONS.toc)
    .replaceAll("__ICON_CHEVRON_DOWN__", ICONS.chevronDown)
    .replaceAll("__ICON_SEARCH__", ICONS.search)
    .replaceAll("__ICON_CLOSE__", ICONS.close);
}

export function createNonce(): string {
  return crypto.randomBytes(16).toString("hex");
}
