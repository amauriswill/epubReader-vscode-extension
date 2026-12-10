import type * as vscode from "vscode";
import {
  BUILTIN_DEFAULT_PREFS,
  type BookmarkItem,
  type HighlightItem,
  type ReaderPrefs,
  type ReadingProgress,
} from "../core/protocol";

const DEFAULT_PREFS_KEY = "epubReader:defaultPrefs";

export class ReaderStorage {
  private readonly progressKey: string;
  private readonly bookPrefsKey: string;
  private readonly bookmarksKey: string;
  private readonly highlightsKey: string;

  constructor(
    private readonly state: vscode.Memento,
    uriKey: string,
  ) {
    this.progressKey = `epubProgress:${uriKey}`;
    this.bookPrefsKey = `epubPrefs:${uriKey}`;
    this.bookmarksKey = `epubBookmarks:${uriKey}`;
    this.highlightsKey = `epubHighlights:${uriKey}`;
  }

  getProgress(): ReadingProgress {
    return this.state.get<ReadingProgress>(this.progressKey, { chapter: 0, scrollRatio: 0 });
  }

  async saveProgress(progress: ReadingProgress): Promise<void> {
    await this.state.update(this.progressKey, progress);
  }

  getDefaultPrefs(): ReaderPrefs {
    return this.state.get<ReaderPrefs>(DEFAULT_PREFS_KEY, BUILTIN_DEFAULT_PREFS);
  }

  getBookPrefs(): ReaderPrefs {
    return this.state.get<ReaderPrefs>(this.bookPrefsKey, this.getDefaultPrefs());
  }

  async saveBookPrefs(prefs: ReaderPrefs): Promise<void> {
    await this.state.update(this.bookPrefsKey, prefs);
  }

  async saveDefaultPrefs(prefs: ReaderPrefs): Promise<void> {
    await this.state.update(DEFAULT_PREFS_KEY, prefs);
    await this.state.update(this.bookPrefsKey, prefs);
  }

  getBookmarks(): BookmarkItem[] {
    return this.state.get<BookmarkItem[]>(this.bookmarksKey, []);
  }

  async saveBookmarks(items: BookmarkItem[]): Promise<void> {
    await this.state.update(this.bookmarksKey, items);
  }

  getHighlights(): HighlightItem[] {
    return this.state.get<HighlightItem[]>(this.highlightsKey, []);
  }

  async saveHighlights(items: HighlightItem[]): Promise<void> {
    await this.state.update(this.highlightsKey, items);
  }
}
