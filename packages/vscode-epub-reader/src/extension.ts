import * as vscode from "vscode";
import fs from "node:fs/promises";
import path from "node:path";
import { EpubBook } from "epub-core";
import { buildReaderHtml, createNonce } from "./webviewHtml";

interface BookmarkItem {
  id: string;
  chapter: number;
  chapterTitle: string;
  scrollRatio: number;
  label: string;
  createdAt: string;
}

interface HighlightItem {
  id: string;
  chapter: number;
  chapterTitle: string;
  text: string;
  note: string;
  color: string;
  createdAt: string;
}

interface ReaderPrefs {
  theme: string;
  fontSize: number;
  fontFamily: string;
  customFont: string;
  maxWidth: number;
  sideMargin: number;
  lineHeight: number;
  viewMode: string;
}

class EpubDocument implements vscode.CustomDocument {
  constructor(
    public readonly uri: vscode.Uri,
    public readonly book: EpubBook | null,
    public readonly loadError?: string,
  ) {}

  dispose(): void {
    // No external file handles held open
  }
}

class EpubEditorProvider implements vscode.CustomReadonlyEditorProvider<EpubDocument> {
  static readonly viewType = "epubReader.viewer";
  private readonly statusBar: vscode.StatusBarItem;
  private activePanel: vscode.WebviewPanel | undefined;

  constructor(private readonly context: vscode.ExtensionContext) {
    this.statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.statusBar.tooltip = "EPUB Reading Progress — Click to jump to chapter or %";
    this.statusBar.command = "epubReader.goTo";
    context.subscriptions.push(this.statusBar);
  }

  openGoToInActive(): void {
    void this.activePanel?.webview.postMessage({ type: "openGoto" });
  }

  async openCustomDocument(uri: vscode.Uri): Promise<EpubDocument> {
    try {
      const bytes =
        uri.scheme === "file"
          ? await fs.readFile(uri.fsPath)
          : await vscode.workspace.fs.readFile(uri);
      const fallbackTitle = path.basename(uri.fsPath, ".epub");
      const book = await EpubBook.openBytes(bytes, fallbackTitle);
      return new EpubDocument(uri, book);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return new EpubDocument(uri, null, msg);
    }
  }

  async resolveCustomEditor(
    document: EpubDocument,
    webviewPanel: vscode.WebviewPanel,
  ): Promise<void> {
    webviewPanel.webview.options = { enableScripts: true, localResourceRoots: [] };
    webviewPanel.webview.html = buildReaderHtml(createNonce());

    const uriKey = document.uri.toString();
    const progressKey = `epubProgress:${uriKey}`;
    const bookPrefsKey = `epubPrefs:${uriKey}`;
    const defaultPrefsKey = "epubReader:defaultPrefs";
    const bookmarksKey = `epubBookmarks:${uriKey}`;
    const highlightsKey = `epubHighlights:${uriKey}`;

    const builtinDefaults: ReaderPrefs = {
      theme: "auto",
      fontSize: 18,
      fontFamily: "serif",
      customFont: "",
      maxWidth: 680,
      sideMargin: 48,
      lineHeight: 1.75,
      viewMode: "scroll",
    };

    const savedProgress = this.context.globalState.get<{ chapter: number; scrollRatio: number }>(
      progressKey,
      { chapter: 0, scrollRatio: 0 },
    );
    const defaultPrefs = this.context.globalState.get<ReaderPrefs>(defaultPrefsKey, builtinDefaults);
    const savedPrefs = this.context.globalState.get<ReaderPrefs>(bookPrefsKey, defaultPrefs);

    const updateStatus = (chapter: number, total: number, mins: number, scrollRatio: number) => {
      if (total <= 0) {
        this.statusBar.hide();
        return;
      }
      const pct = Math.min(100, Math.max(0, ((chapter + scrollRatio) / total) * 100)).toFixed(1);
      this.statusBar.text = `$(book) Ch ${chapter + 1}/${total} · ~${mins}m · ${pct}%`;
      if (webviewPanel.active) {
        this.statusBar.show();
      }
    };

    this.activePanel = webviewPanel;
    webviewPanel.onDidChangeViewState((e) => {
      if (e.webviewPanel.active) {
        this.activePanel = e.webviewPanel;
        if (this.statusBar.text) this.statusBar.show();
      } else if (this.activePanel === e.webviewPanel) {
        this.statusBar.hide();
      }
    });
    webviewPanel.onDidDispose(() => {
      if (this.activePanel === webviewPanel) {
        this.activePanel = undefined;
        this.statusBar.hide();
      }
    });

    const getBookmarks = () => this.context.globalState.get<BookmarkItem[]>(bookmarksKey, []);
    const getHighlights = () => this.context.globalState.get<HighlightItem[]>(highlightsKey, []);

    webviewPanel.webview.onDidReceiveMessage(async (msg) => {
      try {
        if (!document.book) {
          await webviewPanel.webview.postMessage({
            type: "error",
            message: document.loadError || "Failed to open EPUB file.",
          });
          return;
        }

        if (msg.type === "ready") {
          const safeIndex = Math.max(
            0,
            Math.min(savedProgress.chapter, Math.max(0, document.book.metadata.chapterCount - 1)),
          );
          await webviewPanel.webview.postMessage({
            type: "init",
            metadata: document.book.metadata,
            toc: document.book.toc,
            initialChapter: safeIndex,
            initialScrollRatio: savedProgress.scrollRatio,
            prefs: savedPrefs,
            bookmarks: getBookmarks(),
            highlights: getHighlights(),
          });
          const chapter = await document.book.readChapter(safeIndex, false, false);
          const mins = Math.max(1, Math.round(chapter.wordCount / 220));
          updateStatus(safeIndex, document.book.metadata.chapterCount, mins, savedProgress.scrollRatio);
          await webviewPanel.webview.postMessage({
            type: "chapter",
            chapter,
            scrollRatio: savedProgress.scrollRatio,
          });
        } else if (msg.type === "loadChapter") {
          const index = Math.max(
            0,
            Math.min(Number(msg.index) || 0, Math.max(0, document.book.metadata.chapterCount - 1)),
          );
          const scrollRatio = Math.max(0, Math.min(1, Number(msg.scrollRatio) || 0));
          const fragment = typeof msg.fragment === "string" ? msg.fragment : undefined;
          await this.context.globalState.update(progressKey, { chapter: index, scrollRatio });
          const chapter = await document.book.readChapter(index, false, false);
          const mins = Math.max(1, Math.round(chapter.wordCount / 220));
          updateStatus(index, document.book.metadata.chapterCount, mins, scrollRatio);
          await webviewPanel.webview.postMessage({ type: "chapter", chapter, scrollRatio, fragment });
        } else if (msg.type === "loadAssets") {
          const paths: string[] = Array.isArray(msg.paths) ? msg.paths.slice(0, 24).map(String) : [];
          const resolved: Record<string, string> = {};
          await Promise.all(
            paths.map(async (assetPath: string) => {
              const dataUri = await document.book!.readAsset(assetPath);
              if (dataUri) resolved[assetPath] = dataUri;
            }),
          );
          await webviewPanel.webview.postMessage({ type: "assetsLoaded", resolved });
        } else if (msg.type === "saveScroll") {
          const index = Number(msg.chapter) || 0;
          const scrollRatio = Math.max(0, Math.min(1, Number(msg.scrollRatio) || 0));
          await this.context.globalState.update(progressKey, { chapter: index, scrollRatio });
          const mins = Number(msg.mins) || 1;
          updateStatus(index, document.book.metadata.chapterCount, mins, scrollRatio);
        } else if (msg.type === "savePrefs") {
          const vm = String(msg.viewMode || "scroll");
          const nextPrefs: ReaderPrefs = {
            theme: String(msg.theme || "auto"),
            fontSize: Number(msg.fontSize) || 18,
            fontFamily: String(msg.fontFamily || "serif"),
            customFont: String(msg.customFont || ""),
            maxWidth: Number(msg.maxWidth) || 680,
            sideMargin: Math.max(8, Math.min(600, Number(msg.sideMargin) ?? 48)),
            lineHeight: Number(msg.lineHeight) || 1.75,
            viewMode: vm === "single-page" || vm === "double-page" ? vm : "scroll",
          };
          await this.context.globalState.update(bookPrefsKey, nextPrefs);
        } else if (msg.type === "setDefaultPrefs") {
          const vm = String(msg.viewMode || "scroll");
          const nextPrefs: ReaderPrefs = {
            theme: String(msg.theme || "auto"),
            fontSize: Number(msg.fontSize) || 18,
            fontFamily: String(msg.fontFamily || "serif"),
            customFont: String(msg.customFont || ""),
            maxWidth: Number(msg.maxWidth) || 680,
            sideMargin: Math.max(8, Math.min(600, Number(msg.sideMargin) ?? 48)),
            lineHeight: Number(msg.lineHeight) || 1.75,
            viewMode: vm === "single-page" || vm === "double-page" ? vm : "scroll",
          };
          await this.context.globalState.update(defaultPrefsKey, nextPrefs);
          await this.context.globalState.update(bookPrefsKey, nextPrefs);
          void vscode.window.showInformationMessage("Saved current reading settings as default for new books.");
        } else if (msg.type === "exportPrefs") {
          const current = this.context.globalState.get<ReaderPrefs>(bookPrefsKey, defaultPrefs);
          const target = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file(path.join(path.dirname(document.uri.fsPath), "epub-reader-preset.json")),
            filters: { "EPUB Reader Preset": ["json"] },
            saveLabel: "Export Reading Preset",
          });
          if (!target) return;
          await vscode.workspace.fs.writeFile(
            target,
            Buffer.from(JSON.stringify(current, null, 2), "utf8"),
          );
          void vscode.window.showInformationMessage("Reading preset exported.");
        } else if (msg.type === "importPrefs") {
          const picked = await vscode.window.showOpenDialog({
            canSelectMany: false,
            filters: { "EPUB Reader Preset": ["json"] },
            openLabel: "Import Reading Preset",
          });
          if (!picked || !picked[0]) return;
          const raw = await vscode.workspace.fs.readFile(picked[0]);
          const parsed = JSON.parse(Buffer.from(raw).toString("utf8")) as Partial<ReaderPrefs>;
          const vm = String(parsed.viewMode || "scroll");
          const imported: ReaderPrefs = {
            theme: String(parsed.theme || "auto"),
            fontSize: Math.max(13, Math.min(28, Number(parsed.fontSize) || 18)),
            fontFamily: String(parsed.fontFamily || "serif"),
            customFont: String(parsed.customFont || ""),
            maxWidth: Number(parsed.maxWidth) || 680,
            sideMargin: Math.max(8, Math.min(600, Number(parsed.sideMargin) ?? 48)),
            lineHeight: Number(parsed.lineHeight) || 1.75,
            viewMode: vm === "single-page" || vm === "double-page" ? vm : "scroll",
          };
          await this.context.globalState.update(bookPrefsKey, imported);
          await webviewPanel.webview.postMessage({ type: "prefsLoaded", prefs: imported });
          void vscode.window.showInformationMessage("Reading preset applied to this book.");
        } else if (msg.type === "addBookmark") {
          const next: BookmarkItem = {
            id: String(Date.now()),
            chapter: Number(msg.chapter) || 0,
            chapterTitle: String(msg.chapterTitle || "Chapter"),
            scrollRatio: Math.max(0, Math.min(1, Number(msg.scrollRatio) || 0)),
            label: String(msg.label || "Bookmark"),
            createdAt: new Date().toISOString(),
          };
          const updated = [next, ...getBookmarks()];
          await this.context.globalState.update(bookmarksKey, updated);
          await webviewPanel.webview.postMessage({ type: "bookmarksUpdated", bookmarks: updated });
        } else if (msg.type === "removeBookmark") {
          const updated = getBookmarks().filter((b) => b.id !== String(msg.id));
          await this.context.globalState.update(bookmarksKey, updated);
          await webviewPanel.webview.postMessage({ type: "bookmarksUpdated", bookmarks: updated });
        } else if (msg.type === "addHighlight") {
          const next: HighlightItem = {
            id: String(Date.now()),
            chapter: Number(msg.chapter) || 0,
            chapterTitle: String(msg.chapterTitle || "Chapter"),
            text: String(msg.text || "").trim(),
            note: String(msg.note || "").trim(),
            color: String(msg.color || "yellow"),
            createdAt: new Date().toISOString(),
          };
          if (!next.text) return;
          const updated = [next, ...getHighlights()];
          await this.context.globalState.update(highlightsKey, updated);
          await webviewPanel.webview.postMessage({ type: "highlightsUpdated", highlights: updated });
        } else if (msg.type === "removeHighlight") {
          const updated = getHighlights().filter((h) => h.id !== String(msg.id));
          await this.context.globalState.update(highlightsKey, updated);
          await webviewPanel.webview.postMessage({ type: "highlightsUpdated", highlights: updated });
        } else if (msg.type === "exportNotes") {
          const meta = document.book.metadata;
          const bms = getBookmarks();
          const hls = getHighlights();
          const lines: string[] = [
            `# ${meta.title} — Notes & Highlights`,
            `*Author:* ${meta.creator}`,
            "",
            `## Highlights (${hls.length})`,
            "",
          ];
          if (hls.length === 0) {
            lines.push("_No highlights saved yet._", "");
          } else {
            for (const h of hls) {
              lines.push(`### ${h.chapterTitle} (Ch. ${h.chapter + 1})`);
              lines.push(`> ${h.text}`);
              if (h.note) lines.push("", `**Note:** ${h.note}`);
              lines.push("");
            }
          }
          lines.push(`## Bookmarks (${bms.length})`, "");
          if (bms.length === 0) {
            lines.push("_No bookmarks saved yet._");
          } else {
            for (const b of bms) {
              lines.push(`- **${b.label}** — ${b.chapterTitle} (${Math.round(b.scrollRatio * 100)}%)`);
            }
          }
          const doc = await vscode.workspace.openTextDocument({
            language: "markdown",
            content: lines.join("\n"),
          });
          await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
        } else if (msg.type === "exportChapterMarkdown") {
          const index = Number(msg.chapter) || 0;
          const ch = await document.book.readChapter(index, false);
          const content = `# ${ch.title}\n_Book: ${document.book.metadata.title} — ${document.book.metadata.creator}_\n\n${ch.markdown}\n`;
          const doc = await vscode.workspace.openTextDocument({
            language: "markdown",
            content,
          });
          await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
        } else if (msg.type === "exportBookMarkdown") {
          const meta = document.book.metadata;
          const defaultUri = vscode.Uri.file(
            document.uri.fsPath.replace(/\.epub$/i, ".md"),
          );
          const target = await vscode.window.showSaveDialog({
            defaultUri,
            filters: { Markdown: ["md"] },
            saveLabel: "Export Full Book to Markdown",
          });
          if (!target) return;
          const parts: string[] = [
            `# ${meta.title}`,
            `*Author:* ${meta.creator}  `,
            `*Language:* ${meta.language}`,
            "",
            "---",
            "",
          ];
          for (let i = 0; i < meta.chapterCount; i++) {
            const ch = await document.book.readChapter(i, false);
            if (!ch.markdown.trim()) continue;
            parts.push(`<!-- Chapter ${i + 1}: ${ch.title} -->`, "", ch.markdown, "");
          }
          await vscode.workspace.fs.writeFile(
            target,
            Buffer.from(parts.join("\n"), "utf8"),
          );
          const doc = await vscode.workspace.openTextDocument(target);
          await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
        } else if (msg.type === "search") {
          const hits = await document.book.search(String(msg.query ?? ""), 20);
          await webviewPanel.webview.postMessage({ type: "searchResults", hits });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await webviewPanel.webview.postMessage({ type: "error", message });
      }
    });
  }
}

export function activate(context: vscode.ExtensionContext): void {
  const provider = new EpubEditorProvider(context);
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      EpubEditorProvider.viewType,
      provider,
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      },
    ),
    vscode.commands.registerCommand("epubReader.goTo", () => {
      provider.openGoToInActive();
    }),
    vscode.commands.registerCommand("epubReader.openBook", async () => {
      const picked = await vscode.window.showOpenDialog({
        canSelectMany: false,
        filters: { "EPUB Books": ["epub"] },
        openLabel: "Open EPUB",
      });
      if (picked && picked[0]) {
        await vscode.commands.executeCommand("vscode.openWith", picked[0], EpubEditorProvider.viewType);
      }
    }),
  );
}

export function deactivate(): void {}
