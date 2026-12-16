export const WEBVIEW_SCRIPT = String.raw`    const vscode = acquireVsCodeApi();
    const FONT_STACKS = {
      serif: '"Sitka Text", "Charter", "Cambria", Georgia, serif',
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
      sideMargin: 270,
      lineHeight: 1.75,
      viewMode: "double-page",
      currentPage: 0,
      totalPages: 1,
      pageStep: 0,
      bookmarks: [],
      highlights: [],
      presets: [],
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
        if (el("panelThumbs") && !el("panelThumbs").hidden) renderThumbnails();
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
      if (el("panelThumbs") && !el("panelThumbs").hidden) renderThumbnails();
    }

    const RETINA_PIXEL_SCALE = 3 * 1.618;

    function applyTypography() {
      const custom = state.customFont ? ('"' + state.customFont.replace(/["\\]/g, "") + '", serif') : FONT_STACKS.serif;
      const fontStack = state.fontFamily === "custom" ? custom : (FONT_STACKS[state.fontFamily] || FONT_STACKS.serif);
      const retinaFontPx = Math.round(state.fontSize * RETINA_PIXEL_SCALE) / RETINA_PIXEL_SCALE;
      document.documentElement.style.setProperty("--reader-font-size", retinaFontPx + "px");
      document.documentElement.style.setProperty("--reader-font", fontStack);
      document.documentElement.style.setProperty("--reader-side-margin", state.sideMargin + "px");
      document.documentElement.style.setProperty("--reader-line-height", String(state.lineHeight));
      el("fontSizeLabel").textContent = state.fontSize + "px";
      el("marginLabel").textContent = Number(state.sideMargin.toFixed(3)) + "px";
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

    function renderPresets(presets) {
      state.presets = presets || [];
      const select = el("presetSelect");
      if (!select) return;
      const prev = select.value;
      select.innerHTML = "";
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Choose preset...";
      select.appendChild(placeholder);

      const builtins = state.presets.filter((p) => p.builtin);
      const customs = state.presets.filter((p) => !p.builtin);

      if (builtins.length > 0) {
        const g1 = document.createElement("optgroup");
        g1.label = "Built-in";
        for (const p of builtins) {
          const opt = document.createElement("option");
          opt.value = p.id;
          opt.textContent = p.name;
          g1.appendChild(opt);
        }
        select.appendChild(g1);
      }

      if (customs.length > 0) {
        const g2 = document.createElement("optgroup");
        g2.label = "Saved";
        for (const p of customs) {
          const opt = document.createElement("option");
          opt.value = p.id;
          opt.textContent = p.name;
          g2.appendChild(opt);
        }
        select.appendChild(g2);
      }

      if (prev && state.presets.some((p) => p.id === prev)) {
        select.value = prev;
      }
      el("deletePresetBtn").disabled = !select.value.startsWith("custom:");
    }

    function applyPrefsFromHost(prefs) {
      if (!prefs) return;
      state.fontSize = prefs.fontSize || 18;
      state.fontFamily = prefs.fontFamily || "serif";
      state.customFont = prefs.customFont || "";
      state.maxWidth = prefs.maxWidth || 680;
      state.sideMargin = typeof prefs.sideMargin === "number" ? prefs.sideMargin : 270;
      state.lineHeight = prefs.lineHeight || 1.75;
      state.viewMode = prefs.viewMode || "double-page";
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

    function setRailActive(mode) {
      const isThumbs = mode === "thumbs";
      el("railThumbsBtn").classList.toggle("active-btn", isThumbs);
      el("railThumbsBtn").setAttribute("aria-pressed", String(isThumbs));
      el("railTocBtn").classList.toggle("active-btn", !isThumbs);
      el("railTocBtn").setAttribute("aria-pressed", String(!isThumbs));
      const ws = el("workspace");
      ws.classList.toggle("thumbs-single", isThumbs && state.viewMode !== "double-page");
      ws.classList.toggle("thumbs-double", isThumbs && state.viewMode === "double-page");
    }

    const SIDEBAR_TABS = [
      ["tabToc", "panelToc"],
      ["tabMarks", "panelMarks"],
      ["tabNotes", "panelNotes"],
      ["tabSearch", "panelSearch"]
    ];

    function setSidebarTabs(activeTabId) {
      for (const [t, p] of SIDEBAR_TABS) {
        const active = t === activeTabId;
        el(t).setAttribute("aria-selected", String(active));
        el(p).hidden = !active;
      }
    }

    function jumpToPage(pageIdx) {
      state.currentPage = pageIdx;
      el("chapterContent").scrollLeft = pageIdx * state.pageStep;
      const ratio = currentScrollRatio();
      updateNavSummary(ratio);
      renderThumbnails();
      vscode.postMessage({ type: "saveScroll", chapter: state.currentIndex, scrollRatio: ratio, mins: state.currentMins });
    }

    function renderThumbnails() {
      const container = el("thumbsList");
      if (!container) return;
      container.innerHTML = "";
      const isPaginated = state.viewMode !== "scroll";
      const isDouble = state.viewMode === "double-page";
      const rawText = (el("chapterContent").textContent || "").replace(/\s+/g, " ").trim();

      if (isDouble) {
        const totalSpreads = Math.min(40, Math.max(1, state.totalPages));
        const chunkLen = Math.max(40, Math.floor(rawText.length / (totalSpreads * 2)));
        for (let i = 0; i < totalSpreads; i++) {
          const active = i === state.currentPage;
          const wrap = document.createElement("button");
          wrap.type = "button";
          wrap.className = "thumb-spread-wrap" + (active ? " active" : "");

          const pair = document.createElement("div");
          pair.className = "thumb-spread-pair" + (active ? " active" : "");

          const leftH = document.createElement("div");
          leftH.className = "thumb-spread-half";
          const leftS = document.createElement("span");
          leftS.className = "thumb-snippet";
          leftS.textContent = rawText.slice(i * 2 * chunkLen, i * 2 * chunkLen + 88) || "Page " + (i * 2 + 1);
          leftH.appendChild(leftS);

          const spine = document.createElement("div");
          spine.className = "thumb-spread-spine";

          const rightH = document.createElement("div");
          rightH.className = "thumb-spread-half";
          const rightS = document.createElement("span");
          rightS.className = "thumb-snippet";
          rightS.textContent = rawText.slice((i * 2 + 1) * chunkLen, (i * 2 + 1) * chunkLen + 88) || "Page " + (i * 2 + 2);
          rightH.appendChild(rightS);

          pair.append(leftH, spine, rightH);
          const lbl = document.createElement("span");
          lbl.className = "thumb-page-num";
          lbl.textContent = (i * 2 + 1) + " – " + (i * 2 + 2);

          wrap.append(pair, lbl);
          wrap.addEventListener("click", () => jumpToPage(i));
          container.appendChild(wrap);
        }
        return;
      }

      const total = isPaginated ? Math.min(60, Math.max(1, state.totalPages)) : Math.min(60, Math.max(1, state.chapterCount));
      const chunkLen = Math.max(40, Math.floor(rawText.length / total));
      for (let i = 0; i < total; i++) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "thumb-card";
        if (isPaginated ? i === state.currentPage : i === state.currentIndex) card.classList.add("active");

        const snippet = document.createElement("span");
        snippet.className = "thumb-snippet";
        if (isPaginated) {
          snippet.textContent = rawText.slice(i * chunkLen, i * chunkLen + 96) || "Page " + (i + 1);
        } else {
          const tocHit = state.toc.find((t) => t.chapterIndex === i);
          snippet.textContent = (tocHit && tocHit.title) ? tocHit.title : ("Chapter " + (i + 1));
        }

        const num = document.createElement("span");
        num.className = "thumb-page-num";
        num.textContent = isPaginated ? String(i + 1) : ("Ch " + (i + 1));

        card.append(snippet, num);
        card.addEventListener("click", () => (isPaginated ? jumpToPage(i) : goToChapter(i, 0)));
        container.appendChild(card);
      }
    }

    function openThumbsPanel() {
      setSidebarTabs(null);
      el("panelThumbs").hidden = false;
      setRailActive("thumbs");
      renderThumbnails();
      if (el("workspace").classList.contains("toc-hidden")) toggleToc();
      else applyPaginationLayout();
    }

    function switchTab(tabId) {
      setSidebarTabs(tabId);
      el("panelThumbs").hidden = true;
      setRailActive("toc");
      if (el("workspace").classList.contains("toc-hidden")) toggleToc();
      else applyPaginationLayout();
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
    el("railThumbsBtn").addEventListener("click", () => {
      const hidden = el("workspace").classList.contains("toc-hidden");
      if (!hidden && !el("panelThumbs").hidden) toggleToc();
      else openThumbsPanel();
    });
    el("railTocBtn").addEventListener("click", () => {
      const hidden = el("workspace").classList.contains("toc-hidden");
      if (!hidden && !el("panelToc").hidden) toggleToc();
      else switchTab("tabToc");
    });
    el("toggleFocus").addEventListener("click", () => toggleFocusMode(false));
    el("exitFocusBtn").addEventListener("click", () => toggleFocusMode(true));
    el("bookmarkBtn").addEventListener("click", addCurrentBookmark);

    el("exportChBtn").addEventListener("click", () => { closePopovers(); vscode.postMessage({ type: "exportChapterMarkdown", chapter: state.currentIndex }); });
    el("exportBookBtn").addEventListener("click", () => { closePopovers(); vscode.postMessage({ type: "exportBookMarkdown" }); });
    el("exportNotesMenuBtn").addEventListener("click", () => { closePopovers(); vscode.postMessage({ type: "exportNotes" }); });
    el("exportNotesBtn").addEventListener("click", () => vscode.postMessage({ type: "exportNotes" }));
    el("presetSelect").addEventListener("change", (e) => {
      const id = e.target.value;
      el("deletePresetBtn").disabled = !id.startsWith("custom:");
      if (id) vscode.postMessage({ type: "applyPreset", presetId: id });
    });
    el("savePresetBtn").addEventListener("click", () => {
      vscode.postMessage({ type: "savePreset", ...currentPrefsPayload() });
    });
    el("deletePresetBtn").addEventListener("click", () => {
      const id = el("presetSelect").value;
      if (id.startsWith("custom:")) {
        vscode.postMessage({ type: "deletePreset", presetId: id });
        el("presetSelect").value = "";
        el("deletePresetBtn").disabled = true;
      }
    });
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

    function toggleShortcutsDialog(open) {
      const dialog = el("shortcutsDialog");
      const next = typeof open === "boolean" ? open : dialog.hidden;
      if (next) {
        closePopovers();
        dialog.hidden = false;
        el("closeHelpBtn").focus();
      } else {
        dialog.hidden = true;
        el("helpBtn").focus();
      }
    }

    el("helpBtn").addEventListener("click", () => toggleShortcutsDialog(true));
    el("closeHelpBtn").addEventListener("click", () => toggleShortcutsDialog(false));
    el("shortcutsDialog").addEventListener("click", (e) => {
      if (e.target === el("shortcutsDialog")) toggleShortcutsDialog(false);
    });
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
    const MARGIN_STEP = 16.18;
    bindHoldRepeat(el("marginDown"), () => {
      state.sideMargin = Math.max(8, Math.round((state.sideMargin - MARGIN_STEP) * 1000) / 1000);
      applyTypography();
    });
    bindHoldRepeat(el("marginUp"), () => {
      state.sideMargin = Math.min(600, Math.round((state.sideMargin + MARGIN_STEP) * 1000) / 1000);
      applyTypography();
    });

    function syncSideMarginToViewMode() {
      const paneWidth = el("readerPane").clientWidth || 1000;
      if (state.maxWidth >= 9000) {
        state.sideMargin = 24;
      } else {
        const target = state.viewMode === "double-page" ? Math.round(state.maxWidth * 1.65) : state.maxWidth;
        state.sideMargin = Math.max(16, Math.min(480, Math.floor((paneWidth - target) / 2)));
      }
      document.documentElement.style.setProperty("--reader-side-margin", state.sideMargin + "px");
      el("marginLabel").textContent = Number(state.sideMargin.toFixed(3)) + "px";
    }

    el("widthSelect").addEventListener("change", (e) => {
      state.maxWidth = Number(e.target.value) || 680;
      syncSideMarginToViewMode();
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
      syncSideMarginToViewMode();
      if (!el("panelThumbs").hidden) setRailActive("thumbs");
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
        if (!el("shortcutsDialog").hidden) { toggleShortcutsDialog(false); return; }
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
      else if (e.key === "?") { toggleShortcutsDialog(); }
    });

    window.addEventListener("message", (event) => {
      const msg = event.data;
      if (msg.type === "init") {
        state.chapterCount = msg.metadata.chapterCount;
        state.currentIndex = msg.initialChapter || 0;
        state.bookmarks = msg.bookmarks || [];
        state.highlights = msg.highlights || [];
        renderPresets(msg.presets || []);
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

        const lazyImgs = [...el("chapterContent").querySelectorAll("img[data-epub-asset], image[data-epub-asset]")];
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
        el("chapterContent").querySelectorAll("img[data-epub-asset], image[data-epub-asset]").forEach((img) => {
          const p = img.getAttribute("data-epub-asset");
          if (p && resolved[p]) {
            if (img.tagName.toLowerCase() === "image") {
              img.setAttribute("href", resolved[p]);
              img.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", resolved[p]);
            } else {
              img.src = resolved[p];
            }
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
      } else if (msg.type === "presetsUpdated") {
        renderPresets(msg.presets || []);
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

    vscode.postMessage({ type: "ready" });`;
