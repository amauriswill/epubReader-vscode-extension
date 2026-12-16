const { invoke } = window.__TAURI__.core;
const { open, save } = window.__TAURI__.dialog;

const el = (id) => document.getElementById(id);
const FONT_STACKS = {
  serif: '"Sitka Text", "Charter", "Cambria", Georgia, serif',
  editorial: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  mono: '"JetBrainsMono NF", ui-monospace, Consolas, monospace'
};
const VIEW_MODES = ["scroll", "single-page", "double-page"];
const VIEW_LABELS = { scroll: "Scroll", "single-page": "1 Page", "double-page": "2 Pages" };
const SIDEBAR_TABS = [["tabToc", "panelToc"], ["tabMarks", "panelMarks"], ["tabNotes", "panelNotes"], ["tabSearch", "panelSearch"]];

const state = {
  chapterCount: 0,
  currentIndex: 0,
  currentPage: 0,
  totalPages: 1,
  pageStep: 0,
  toc: [],
  fontSize: 18,
  fontFamily: "serif",
  maxWidth: 680,
  sideMargin: 140,
  viewMode: "double-page",
  readingRuler: false,
  pendingAssets: []
};

function currentScrollRatio() {
  if (state.viewMode !== "scroll") {
    return state.totalPages <= 1 ? 0 : state.currentPage / (state.totalPages - 1);
  }
  const p = el("readerPane");
  const max = Math.max(1, p.scrollHeight - p.clientHeight);
  return Math.min(1, Math.max(0, p.scrollTop / max));
}

function updateNavSummary() {
  const ratio = currentScrollRatio();
  const total = Math.max(1, state.chapterCount);
  const overall = Math.round(((state.currentIndex + ratio) / total) * 100);
  el("progressFill").style.transform = `scaleX(${Math.max(0, Math.min(1, overall / 100))})`;
  el("navSummary").textContent = state.viewMode !== "scroll"
    ? `p.${state.currentPage + 1}/${state.totalPages} · ${overall}%`
    : `Ch ${state.currentIndex + 1}/${state.chapterCount} · ${overall}%`;
}

function syncSideMarginToViewMode() {
  const pw = el("readerPane").clientWidth || 1000;
  if (state.maxWidth >= 9000) {
    state.sideMargin = 24;
  } else {
    const target = state.viewMode === "double-page" ? Math.round(state.maxWidth * 1.65) : state.maxWidth;
    state.sideMargin = Math.max(16, Math.min(480, Math.floor((pw - target) / 2)));
  }
  document.documentElement.style.setProperty("--reader-side-margin", state.sideMargin + "px");
}

function applyPaginationLayout(restoreRatio = null) {
  const pane = el("readerPane");
  const content = el("chapterContent");
  const isPaginated = state.viewMode !== "scroll";
  pane.classList.toggle("paginated", isPaginated);
  pane.classList.toggle("double-page", state.viewMode === "double-page");

  if (!isPaginated) {
    content.style.width = content.style.height = content.style.columnWidth = content.style.columnCount = "";
    content.scrollLeft = 0;
    if (!el("panelThumbs").hidden) renderThumbnails();
    return;
  }

  const gutter = 48;
  const innerWidth = Math.max(220, pane.clientWidth - state.sideMargin * 2);
  const boxHeight = Math.max(260, pane.clientHeight - 60);
  if (state.viewMode === "double-page" && innerWidth >= 460) {
    const colW = Math.floor((innerWidth - gutter) / 2);
    const exactInner = colW * 2 + gutter;
    content.style.width = exactInner + "px";
    content.style.height = boxHeight + "px";
    content.style.columnWidth = colW + "px";
    content.style.columnGap = gutter + "px";
    state.pageStep = exactInner + gutter;
  } else {
    content.style.width = innerWidth + "px";
    content.style.height = boxHeight + "px";
    content.style.columnWidth = innerWidth + "px";
    content.style.columnGap = gutter + "px";
    state.pageStep = innerWidth + gutter;
  }
  const maxScroll = Math.max(0, content.scrollWidth - content.clientWidth);
  state.totalPages = maxScroll <= 4 ? 1 : Math.floor((maxScroll + state.pageStep - 4) / state.pageStep) + 1;
  state.currentPage = restoreRatio !== null
    ? Math.min(state.totalPages - 1, Math.max(0, Math.round(restoreRatio * (state.totalPages - 1))))
    : Math.min(state.totalPages - 1, Math.max(0, state.currentPage));
  content.scrollLeft = state.currentPage * state.pageStep;
  if (!el("panelThumbs").hidden) renderThumbnails();
}

function applyTypography() {
  document.documentElement.style.setProperty("--reader-font-size", state.fontSize + "px");
  document.documentElement.style.setProperty("--reader-font", FONT_STACKS[state.fontFamily] || FONT_STACKS.serif);
  el("fontSizeLabel").textContent = state.fontSize + "px";
  requestAnimationFrame(() => {
    applyPaginationLayout();
    updateNavSummary();
  });
}

function setRailActive(mode) {
  const isThumbs = mode === "thumbs";
  el("railThumbsBtn").classList.toggle("active-btn", isThumbs);
  el("railTocBtn").classList.toggle("active-btn", !isThumbs);
  const ws = el("workspace");
  ws.classList.toggle("thumbs-single", isThumbs && state.viewMode !== "double-page");
  ws.classList.toggle("thumbs-double", isThumbs && state.viewMode === "double-page");
}

function setTabs(activeId) {
  for (const [t, p] of SIDEBAR_TABS) {
    el(t).setAttribute("aria-selected", String(t === activeId));
    el(p).hidden = t !== activeId;
  }
}

function renderThumbnails() {
  const box = el("thumbsList");
  box.innerHTML = "";
  const isPaginated = state.viewMode !== "scroll";
  const raw = (el("chapterContent").textContent || "").replace(/\s+/g, " ").trim();
  if (state.viewMode === "double-page") {
    const total = Math.min(40, Math.max(1, state.totalPages));
    const chunk = Math.max(40, Math.floor(raw.length / (total * 2)));
    for (let i = 0; i < total; i++) {
      const active = i === state.currentPage;
      const btn = document.createElement("button");
      btn.className = "thumb-spread-wrap" + (active ? " active" : "");
      btn.innerHTML = `<div class="thumb-spread-pair${active ? " active" : ""}"><div class="thumb-spread-half"><span class="thumb-snippet"></span></div><div class="thumb-spread-spine"></div><div class="thumb-spread-half"><span class="thumb-snippet"></span></div></div><span class="thumb-page-num">${i * 2 + 1} – ${i * 2 + 2}</span>`;
      const snips = btn.querySelectorAll(".thumb-snippet");
      snips[0].textContent = raw.slice(i * 2 * chunk, i * 2 * chunk + 88) || `Page ${i * 2 + 1}`;
      snips[1].textContent = raw.slice((i * 2 + 1) * chunk, (i * 2 + 1) * chunk + 88) || `Page ${i * 2 + 2}`;
      btn.onclick = () => { state.currentPage = i; el("chapterContent").scrollLeft = i * state.pageStep; updateNavSummary(); renderThumbnails(); };
      box.appendChild(btn);
    }
    return;
  }
  const total = isPaginated ? Math.min(60, Math.max(1, state.totalPages)) : Math.min(60, Math.max(1, state.chapterCount));
  const chunk = Math.max(40, Math.floor(raw.length / total));
  for (let i = 0; i < total; i++) {
    const btn = document.createElement("button");
    btn.className = "thumb-card" + ((isPaginated ? i === state.currentPage : i === state.currentIndex) ? " active" : "");
    btn.innerHTML = `<span class="thumb-snippet"></span><span class="thumb-page-num">${isPaginated ? i + 1 : "Ch " + (i + 1)}</span>`;
    btn.querySelector(".thumb-snippet").textContent = isPaginated ? (raw.slice(i * chunk, i * chunk + 96) || `Page ${i + 1}`) : (state.toc.find((t) => t.chapterIndex === i)?.title || `Chapter ${i + 1}`);
    btn.onclick = () => isPaginated ? (state.currentPage = i, el("chapterContent").scrollLeft = i * state.pageStep, updateNavSummary(), renderThumbnails()) : loadChapter(i, 0);
    box.appendChild(btn);
  }
}

async function resolveNextAssets() {
  if (state.pendingAssets.length === 0) return;
  const resolved = await invoke("load_assets", { paths: state.pendingAssets.splice(0, 6) });
  el("chapterContent").querySelectorAll("img[data-epub-asset], image[data-epub-asset]").forEach((node) => {
    const p = node.getAttribute("data-epub-asset");
    if (p && resolved[p]) {
      if (node.tagName.toLowerCase() === "image") {
        node.setAttribute("href", resolved[p]);
        node.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", resolved[p]);
      } else {
        node.src = resolved[p];
      }
      node.removeAttribute("data-epub-asset");
    }
  });
  if (state.pendingAssets.length > 0) await resolveNextAssets();
  else applyPaginationLayout();
}

async function loadChapter(index, scrollRatio = 0) {
  const ch = await invoke("read_chapter", { index });
  state.currentIndex = ch.index;
  el("emptyState").hidden = true;
  el("chapterContent").innerHTML = ch.html;
  el("readTimeEta").textContent = `~${Math.max(1, Math.round(ch.wordCount / 220))} min read`;
  const lazy = [...el("chapterContent").querySelectorAll("img[data-epub-asset], image[data-epub-asset]")];
  state.pendingAssets = [...new Set(lazy.map((n) => n.getAttribute("data-epub-asset")).filter(Boolean))];
  if (state.pendingAssets.length > 0) void resolveNextAssets();
  state.currentPage = 0;
  requestAnimationFrame(() => { applyPaginationLayout(scrollRatio); updateNavSummary(); });
  void invoke("save_progress", { chapter: index, scrollRatio });
}

async function openEpubDialog() {
  const picked = await open({ multiple: false, filters: [{ name: "EPUB", extensions: ["epub"] }] });
  if (!picked) return;
  const session = await invoke("open_epub_file", { path: picked });
  state.chapterCount = session.metadata.chapterCount;
  state.toc = session.toc;
  el("bookTitle").textContent = session.metadata.title;
  el("bookAuthor").textContent = "— " + session.metadata.creator;
  const tocBox = el("tocList");
  tocBox.innerHTML = "";
  session.toc.forEach((item) => {
    const b = document.createElement("button");
    b.className = "toc-item";
    b.textContent = item.title;
    b.onclick = () => loadChapter(item.chapterIndex, 0);
    tocBox.appendChild(b);
  });
  syncSideMarginToViewMode();
  applyTypography();
  await loadChapter(session.initialChapter, session.initialScrollRatio);
}

el("openFileBtn").onclick = openEpubDialog;
el("emptyOpenBtn").onclick = openEpubDialog;
el("toggleToc").onclick = () => { el("workspace").classList.toggle("toc-hidden"); applyPaginationLayout(); };
el("toggleFocus").onclick = () => { el("appRoot").classList.toggle("focus-mode"); el("exitFocusBtn").hidden = !el("appRoot").classList.contains("focus-mode"); applyPaginationLayout(); };
el("exitFocusBtn").onclick = () => { el("appRoot").classList.remove("focus-mode"); el("exitFocusBtn").hidden = true; applyPaginationLayout(); };
el("railThumbsBtn").onclick = () => { setTabs(null); el("panelThumbs").hidden = false; setRailActive("thumbs"); renderThumbnails(); el("workspace").classList.remove("toc-hidden"); applyPaginationLayout(); };
el("railTocBtn").onclick = () => { setTabs("tabToc"); el("panelThumbs").hidden = true; setRailActive("toc"); el("workspace").classList.remove("toc-hidden"); applyPaginationLayout(); };
SIDEBAR_TABS.forEach(([t]) => { el(t).onclick = () => { setTabs(t); el("panelThumbs").hidden = true; setRailActive("toc"); applyPaginationLayout(); }; });
el("viewModeBtn").onclick = () => {
  const r = currentScrollRatio();
  state.viewMode = VIEW_MODES[(VIEW_MODES.indexOf(state.viewMode) + 1) % VIEW_MODES.length];
  el("viewModeLabel").textContent = VIEW_LABELS[state.viewMode];
  syncSideMarginToViewMode();
  if (!el("panelThumbs").hidden) setRailActive("thumbs");
  applyPaginationLayout(r);
  updateNavSummary();
};
el("settingsBtn").onclick = () => { el("settingsPopover").hidden = !el("settingsPopover").hidden; el("exportPopover").hidden = true; };
el("exportMenuBtn").onclick = () => { el("exportPopover").hidden = !el("exportPopover").hidden; el("settingsPopover").hidden = true; };
el("themeSelect").onchange = (e) => document.body.setAttribute("data-theme", e.target.value);
el("fontFamilySelect").onchange = (e) => { state.fontFamily = e.target.value; applyTypography(); };
el("fontDown").onclick = () => { state.fontSize = Math.max(13, state.fontSize - 1); applyTypography(); };
el("fontUp").onclick = () => { state.fontSize = Math.min(28, state.fontSize + 1); applyTypography(); };
el("widthSelect").onchange = (e) => { state.maxWidth = Number(e.target.value); syncSideMarginToViewMode(); applyTypography(); };
el("rulerToggleBtn").onclick = () => { state.readingRuler = !state.readingRuler; document.body.classList.toggle("reading-ruler", state.readingRuler); el("rulerToggleBtn").textContent = state.readingRuler ? "On" : "Off"; };

for (const [btnId, mode] of [["exportChBtn", "chapter"], ["exportBookBtn", "book"], ["exportNotesMenuBtn", "notes"]]) {
  el(btnId).onclick = async () => {
    el("exportPopover").hidden = true;
    const out = await save({ filters: [{ name: "Markdown", extensions: ["md"] }] });
    if (out) await invoke("export_markdown_file", { outPath: out, mode, chapterIndex: state.currentIndex });
  };
}

el("searchInput").onkeydown = async (e) => {
  if (e.key !== "Enter") return;
  const hits = await invoke("search_book", { query: e.target.value });
  const box = el("searchResults");
  box.innerHTML = "";
  hits.forEach((h) => {
    const b = document.createElement("button");
    b.className = "toc-item";
    b.textContent = `${h.chapterTitle}: ${h.snippet}`;
    b.onclick = () => loadChapter(h.chapterIndex, 0);
    box.appendChild(b);
  });
};

window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o") { e.preventDefault(); void openEpubDialog(); }
  else if (e.key === "ArrowRight") {
    if (state.viewMode !== "scroll" && state.currentPage < state.totalPages - 1) { state.currentPage++; el("chapterContent").scrollLeft = state.currentPage * state.pageStep; updateNavSummary(); if (!el("panelThumbs").hidden) renderThumbnails(); }
    else if (state.currentIndex + 1 < state.chapterCount) void loadChapter(state.currentIndex + 1, 0);
  } else if (e.key === "ArrowLeft") {
    if (state.viewMode !== "scroll" && state.currentPage > 0) { state.currentPage--; el("chapterContent").scrollLeft = state.currentPage * state.pageStep; updateNavSummary(); if (!el("panelThumbs").hidden) renderThumbnails(); }
    else if (state.currentIndex > 0) void loadChapter(state.currentIndex - 1, 0);
  }
});
