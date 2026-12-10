import * as vscode from "vscode";
import fs from "node:fs/promises";
import path from "node:path";
import { EpubBook } from "epub-core";
import { buildReaderHtml, createNonce } from "./webviewHtml";
import {
  clampRatio,
  normalizeReaderPrefs,
  type BookmarkItem,
  type HostToWebviewMessage,
  type HighlightItem,
  type WebviewToHostMessage,
} from "./core/protocol";
import { ReaderStorage } from "./adapters/readerStorage";
import {
  exportBookToFile,
  exportChapterToEditor,
  exportPrefsToFile,
  formatNotesMarkdown,
  importPrefsFromFile,
  openMarkdownSideTab,
} from "./adapters/markdownExporter";

/**
 * Extension entrypoint. Suspends hidden webviews (`retainContextWhenHidden: false`)
 * to keep idle RAM low on 256 MB hosts; state is restored from ReaderStorage on focus.
 */
export function activate(context: vscode.ExtensionContext): void {
  const provider = new EpubEditorProvider(context);
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      EpubEditorProvider.viewType,
      provider,
      {
        webviewOptions: { retainContextWhenHidden: false },
        supportsMultipleEditorsPerDocument: false,
      },
    ),
    vscode.commands.registerCommand("epubReader.goTo", () => provider.openGoToInActive()),
    vscode.commands.registerCommand("epubReader.openBook", async () => {
      const picked = await vscode.window.showOpenDialog({
        canSelectMany: false,
        filters: { "EPUB Books": ["epub"] },
        openLabel: "Open EPUB",
      });
      if (picked?.[0]) {
        await vscode.commands.executeCommand("vscode.openWith", picked[0], EpubEditorProvider.viewType);
      }
    }),
  );
}

export function deactivate(): void {}

class EpubDocument implements vscode.CustomDocument {
  constructor(
    public readonly uri: vscode.Uri,
    public readonly book: EpubBook | null,
    public readonly loadError?: string,
  ) {}

  dispose(): void {
    this.book?.dispose();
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
    void this.activePanel?.webview.postMessage({ type: "openGoto" } satisfies HostToWebviewMessage);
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
    const storage = new ReaderStorage(this.context.globalState, document.uri.toString());
    const post = (msg: HostToWebviewMessage) => webviewPanel.webview.postMessage(msg);

    const updateStatus = (chapter: number, total: number, mins: number, scrollRatio: number) => {
      if (total <= 0) {
        this.statusBar.hide();
        return;
      }
      const pct = Math.min(100, Math.max(0, ((chapter + scrollRatio) / total) * 100)).toFixed(1);
      this.statusBar.text = `$(book) Ch ${chapter + 1}/${total} · ~${mins}m · ${pct}%`;
      if (webviewPanel.active) this.statusBar.show();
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

    // Register message listener before setting webview.html so an immediate "ready" ping is never missed.
    webviewPanel.webview.onDidReceiveMessage(async (msg: WebviewToHostMessage) => {
      try {
        if (!document.book) {
          await post({ type: "error", message: document.loadError || "Failed to open EPUB file." });
          return;
        }
        await this.handleMessage(document, msg, storage, post, updateStatus);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await post({ type: "error", message });
      }
    });

    webviewPanel.webview.options = { enableScripts: true, localResourceRoots: [] };
    webviewPanel.webview.html = buildReaderHtml(createNonce());
  }

  private async handleMessage(
    document: EpubDocument,
    msg: WebviewToHostMessage,
    storage: ReaderStorage,
    post: (msg: HostToWebviewMessage) => Thenable<boolean>,
    updateStatus: (chapter: number, total: number, mins: number, scrollRatio: number) => void,
  ): Promise<void> {
    const book = document.book!;
    const totalChapters = book.metadata.chapterCount;

    switch (msg.type) {
      case "ready": {
        const savedProgress = storage.getProgress();
        const safeIndex = Math.max(0, Math.min(savedProgress.chapter, Math.max(0, totalChapters - 1)));
        const chapterPromise = book.readChapter(safeIndex, false, false);
        await post({
          type: "init",
          metadata: book.metadata,
          toc: book.toc,
          initialChapter: safeIndex,
          initialScrollRatio: savedProgress.scrollRatio,
          prefs: storage.getBookPrefs(),
          presets: storage.getAllPresets(),
          bookmarks: storage.getBookmarks(),
          highlights: storage.getHighlights(),
        });
        const chapter = await chapterPromise;
        const mins = Math.max(1, Math.round(chapter.wordCount / 220));
        updateStatus(safeIndex, totalChapters, mins, savedProgress.scrollRatio);
        await post({ type: "chapter", chapter, scrollRatio: savedProgress.scrollRatio });
        book.prefetch(safeIndex + 1);
        return;
      }
      case "loadChapter": {
        const index = Math.max(0, Math.min(Number(msg.index) || 0, Math.max(0, totalChapters - 1)));
        const scrollRatio = clampRatio(msg.scrollRatio);
        const fragment = typeof msg.fragment === "string" ? msg.fragment : undefined;
        const [chapter] = await Promise.all([
          book.readChapter(index, false, false),
          storage.saveProgress({ chapter: index, scrollRatio }),
        ]);
        const mins = Math.max(1, Math.round(chapter.wordCount / 220));
        updateStatus(index, totalChapters, mins, scrollRatio);
        await post({ type: "chapter", chapter, scrollRatio, fragment });
        book.prefetch(index + 1);
        book.prefetch(index - 1);
        return;
      }
      case "loadAssets": {
        const paths = Array.isArray(msg.paths) ? msg.paths.slice(0, 24).map(String) : [];
        const resolved: Record<string, string> = {};
        await Promise.all(
          paths.map(async (assetPath) => {
            const dataUri = await book.readAsset(assetPath);
            if (dataUri) resolved[assetPath] = dataUri;
          }),
        );
        await post({ type: "assetsLoaded", resolved });
        return;
      }
      case "saveScroll": {
        const chapter = Number(msg.chapter) || 0;
        const scrollRatio = clampRatio(msg.scrollRatio);
        await storage.saveProgress({ chapter, scrollRatio });
        updateStatus(chapter, totalChapters, Number(msg.mins) || 1, scrollRatio);
        return;
      }
      case "savePrefs": {
        await storage.saveBookPrefs(normalizeReaderPrefs(msg));
        return;
      }
      case "setDefaultPrefs": {
        await storage.saveDefaultPrefs(normalizeReaderPrefs(msg));
        void vscode.window.showInformationMessage("Saved current reading settings as default for new books.");
        return;
      }
      case "applyPreset": {
        const preset = storage.findPreset(String(msg.presetId || ""));
        if (!preset) return;
        const normalized = normalizeReaderPrefs(preset.prefs);
        await storage.saveBookPrefs(normalized);
        await post({ type: "prefsLoaded", prefs: normalized });
        return;
      }
      case "savePreset": {
        const name = await vscode.window.showInputBox({
          prompt: "Name this reading preset",
          placeHolder: "e.g. Late Night Serif",
          validateInput: (val) => (val.trim() ? undefined : "Preset name cannot be empty"),
        });
        if (!name) return;
        const presets = await storage.saveCustomPreset(name, normalizeReaderPrefs(msg));
        await post({ type: "presetsUpdated", presets });
        void vscode.window.showInformationMessage(`Saved preset "${name.trim()}".`);
        return;
      }
      case "deletePreset": {
        const id = String(msg.presetId || "");
        if (!id.startsWith("custom:")) return;
        const presets = await storage.deleteCustomPreset(id);
        await post({ type: "presetsUpdated", presets });
        return;
      }
      case "exportPrefs": {
        await exportPrefsToFile(storage.getBookPrefs(), document.uri);
        return;
      }
      case "importPrefs": {
        const imported = await importPrefsFromFile();
        if (!imported) return;
        await storage.saveBookPrefs(imported);
        await post({ type: "prefsLoaded", prefs: imported });
        void vscode.window.showInformationMessage("Reading preset applied to this book.");
        return;
      }
      case "addBookmark": {
        const next: BookmarkItem = {
          id: String(Date.now()),
          chapter: Number(msg.chapter) || 0,
          chapterTitle: String(msg.chapterTitle || "Chapter"),
          scrollRatio: clampRatio(msg.scrollRatio),
          label: String(msg.label || "Bookmark"),
          createdAt: new Date().toISOString(),
        };
        const bookmarks = [next, ...storage.getBookmarks()];
        await storage.saveBookmarks(bookmarks);
        await post({ type: "bookmarksUpdated", bookmarks });
        return;
      }
      case "removeBookmark": {
        const bookmarks = storage.getBookmarks().filter((b) => b.id !== String(msg.id));
        await storage.saveBookmarks(bookmarks);
        await post({ type: "bookmarksUpdated", bookmarks });
        return;
      }
      case "addHighlight": {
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
        const highlights = [next, ...storage.getHighlights()];
        await storage.saveHighlights(highlights);
        await post({ type: "highlightsUpdated", highlights });
        return;
      }
      case "removeHighlight": {
        const highlights = storage.getHighlights().filter((h) => h.id !== String(msg.id));
        await storage.saveHighlights(highlights);
        await post({ type: "highlightsUpdated", highlights });
        return;
      }
      case "exportNotes": {
        const content = formatNotesMarkdown(
          book.metadata,
          storage.getBookmarks(),
          storage.getHighlights(),
        );
        await openMarkdownSideTab(content);
        return;
      }
      case "exportChapterMarkdown": {
        await exportChapterToEditor(book, Number(msg.chapter) || 0);
        return;
      }
      case "exportBookMarkdown": {
        await exportBookToFile(book, document.uri);
        return;
      }
      case "search": {
        const hits = await book.search(String(msg.query ?? ""), 20);
        await post({ type: "searchResults", hits });
        return;
      }
    }
  }
}
