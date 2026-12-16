export const WEBVIEW_STYLES = String.raw`    :root, [data-theme="auto"] {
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
      --reader-font: "Sitka Text", "Charter", "Cambria", Georgia, serif;
      --reader-font-size: 18px;
      --reader-line-height: 1.75;
      --reader-side-margin: 270px;
      --reader-gutter: 48px;
    }
    [data-theme="light"] {
      --bg: #ffffff;
      --fg: #1a1d24;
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
      --fg: #eef1f6;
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
      --fg: #2c2216;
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
    .settings-popover { width: min(344px, calc(100vw - 24px)); right: 12px; }
    .export-popover { width: 232px; right: 12px; padding: 6px; gap: 4px; }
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
    .preset-controls {
      display: flex;
      align-items: center;
      gap: 4px;
      width: 100%;
      min-width: 0;
    }
    .preset-controls > select,
    .preset-controls > input {
      flex: 1;
      min-width: 0;
    }
    .preset-controls > button {
      height: 26px;
      padding: 0 7px;
      font-size: 11.5px;
      white-space: nowrap;
      flex-shrink: 0;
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
      grid-template-columns: 44px 288px 1fr;
      min-height: 0;
    }
    .workspace.thumbs-single { grid-template-columns: 44px 148px 1fr; }
    .workspace.thumbs-double { grid-template-columns: 44px 190px 1fr; }
    .workspace.toc-hidden,
    .workspace.toc-hidden.thumbs-single,
    .workspace.toc-hidden.thumbs-double { grid-template-columns: 1fr; }
    .workspace.toc-hidden .icon-rail,
    .workspace.toc-hidden .sidebar { display: none; }
    .workspace.thumbs-single .tab-btn span,
    .workspace.thumbs-double .tab-btn span { display: none; }
    .icon-rail {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 10px 0;
      background: var(--panel);
      border-right: 1px solid var(--border);
    }
    .rail-btn {
      position: relative;
      width: 30px;
      height: 30px;
      border-radius: 6px;
      border-color: transparent;
      background: transparent;
    }
    .rail-btn.active-btn {
      background: color-mix(in srgb, var(--accent) 12%, transparent);
      color: var(--accent);
      border-color: transparent;
    }
    .rail-btn.active-btn::before {
      content: "";
      position: absolute;
      left: -7px;
      top: 4px;
      bottom: 4px;
      width: 3px;
      border-radius: 2px;
      background: var(--accent);
    }
    .thumbs-grid {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .thumb-card {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      justify-content: space-between;
      width: 100px;
      height: 141px;
      padding: 9px;
      border-radius: 6px;
      background: var(--bg);
      border: 1px solid var(--border);
      text-align: left;
      overflow: hidden;
      flex-shrink: 0;
    }
    .thumb-card.active, .thumb-spread-pair.active {
      border: 2px solid var(--accent);
    }
    .thumb-snippet {
      font-family: var(--reader-font);
      font-size: 6.5px;
      line-height: 1.4;
      color: var(--muted);
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 9;
      -webkit-box-orient: vertical;
      word-break: break-word;
    }
    .thumb-page-num {
      font-size: 10px;
      font-weight: 600;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
      text-align: center;
      margin-top: 4px;
    }
    .thumb-card.active .thumb-page-num, .thumb-spread-wrap.active .thumb-page-num {
      color: var(--accent);
      font-weight: 700;
    }
    .thumb-spread-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      background: transparent;
      border: none;
      padding: 0;
      height: auto;
      flex-shrink: 0;
    }
    .thumb-spread-pair {
      display: grid;
      grid-template-columns: 1fr 1px 1fr;
      width: 168px;
      height: 119px;
      border-radius: 6px;
      background: var(--bg);
      border: 1px solid var(--border);
      overflow: hidden;
    }
    .thumb-spread-half {
      padding: 7px;
      overflow: hidden;
      text-align: left;
    }
    .thumb-spread-spine {
      background: var(--border);
    }
    .thumb-spread-half .thumb-snippet {
      font-size: 5px;
      -webkit-line-clamp: 10;
    }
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
      letter-spacing: 0;
      text-rendering: optimizeLegibility;
      font-optical-sizing: auto;
      font-kerning: normal;
      font-variant-ligatures: common-ligatures;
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
      line-height: 1.25;
      letter-spacing: -0.015em;
      font-weight: 700;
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
    .chapter-content p { margin: 0 0 1.05em !important; text-align: justify; hyphens: auto; }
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
    .chapter-content img, .chapter-content svg {
      display: block;
      max-width: 100%;
      height: auto;
      margin: 1.4em auto;
      border-radius: 5px;
    }
    .reader-pane.paginated svg {
      max-height: 70vh;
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
      max-height: 85vh;
      overflow-y: auto;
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
    .workspace.split-notes { grid-template-columns: 44px 270px 1fr 330px; }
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
    }`;
