export const WEBVIEW_MARKUP = String.raw`  <div class="progress-track" aria-hidden="true"><div class="progress-fill" id="progressFill"></div></div>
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

        <button id="viewModeBtn" aria-label="Cycle Page View Mode" title="Click to switch: Scroll → 1 Page → 2 Pages">__ICON_FILE__<span id="viewModeLabel">2 Pages</span></button>
        <button id="settingsBtn" class="icon-btn" aria-expanded="false" aria-controls="settingsPopover" aria-label="Typography and Theme" title="Typography, Margins & Theme">__ICON_FONT__</button>

        <span class="toolbar-divider" aria-hidden="true"></span>

        <button id="bookmarkBtn" class="icon-btn" aria-label="Bookmark current position" title="Bookmark position (B)">__ICON_BOOKMARK__</button>
        <button id="splitNotesBtn" class="icon-btn" aria-expanded="false" aria-controls="splitNotesPane" aria-label="Split View Notes" title="Split View: Book + Notes">__ICON_NOTES__</button>

        <span class="toolbar-divider" aria-hidden="true"></span>

        <button id="helpBtn" class="icon-btn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">__ICON_HELP__</button>
        <button id="exportMenuBtn" aria-expanded="false" aria-controls="exportPopover" aria-label="Export to Markdown" title="Export Chapter, Book, or Notes to Markdown">__ICON_EXPORT__<span>Export</span></button>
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
          <div class="preset-controls">
            <input id="customFontInput" type="text" placeholder="e.g. Literata" />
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
            <span id="marginLabel" class="muted setting-val">270px</span>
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
          <label for="presetSelect">Preset</label>
          <div class="preset-controls">
            <select id="presetSelect" aria-label="Select reading preset"></select>
            <button id="savePresetBtn" type="button" title="Save current settings as a named preset">Save</button>
            <button id="deletePresetBtn" type="button" title="Delete selected custom preset" disabled>Del</button>
          </div>
        </div>
        <div class="setting-row">
          <span>Actions</span>
          <div class="preset-actions">
            <button id="setDefaultBtn" title="Save current settings as default for new books">Set Default</button>
            <button id="exportPrefsBtn" title="Export reading preset (.json) to share">Export</button>
            <button id="importPrefsBtn" title="Import reading preset (.json)">Import</button>
          </div>
        </div>
      </div>
    </header>

    <div class="workspace" id="workspace">
      <nav class="icon-rail" aria-label="Sidebar Views">
        <button id="railThumbsBtn" class="icon-btn rail-btn" aria-pressed="false" aria-label="Page Thumbnails" title="Page Thumbnails">__ICON_THUMBNAILS__</button>
        <button id="railTocBtn" class="icon-btn rail-btn active-btn" aria-pressed="true" aria-label="Table of Contents" title="Table of Contents">__ICON_TOC__</button>
      </nav>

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

        <div id="panelThumbs" class="tab-panel" role="tabpanel" aria-labelledby="railThumbsBtn" hidden>
          <div id="thumbsList" class="thumbs-grid"></div>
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
      <div class="shortcut-row"><span>Keyboard shortcuts</span><kbd>?</kbd></div>
      <div class="shortcut-row"><span>Close dialog / Exit Focus</span><kbd>Esc</kbd></div>
      <div style="margin-top:14px;text-align:right;">
        <button id="closeHelpBtn">__ICON_CLOSE__<span>Close</span></button>
      </div>
    </div>
  </div>
`;
