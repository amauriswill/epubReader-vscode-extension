import type * as vscode from "vscode";
import {
  BUILTIN_DEFAULT_PREFS,
  BUILTIN_PRESETS,
  type BookmarkItem,
  type HighlightItem,
  type ReaderPrefs,
  type ReaderPreset,
  type ReadingProgress,
} from "../core/protocol";

const DEFAULT_PREFS_KEY = "epubReader:defaultPrefs";
const CUSTOM_PRESETS_KEY = "epubReader:customPresets";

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

  getCustomPresets(): ReaderPreset[] {
    return this.state.get<ReaderPreset[]>(CUSTOM_PRESETS_KEY, []);
  }

  getAllPresets(): ReaderPreset[] {
    return [...BUILTIN_PRESETS, ...this.getCustomPresets()];
  }

  findPreset(presetId: string): ReaderPreset | undefined {
    return this.getAllPresets().find((p) => p.id === presetId);
  }

  async saveCustomPreset(name: string, prefs: ReaderPrefs): Promise<ReaderPreset[]> {
    const cleanName = name.trim().slice(0, 48);
    if (!cleanName) return this.getAllPresets();
    const id = `custom:${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const existing = this.getCustomPresets().filter((p) => p.id !== id);
    const updated: ReaderPreset[] = [...existing, { id, name: cleanName, prefs }];
    await this.state.update(CUSTOM_PRESETS_KEY, updated);
    return [...BUILTIN_PRESETS, ...updated];
  }

  async deleteCustomPreset(presetId: string): Promise<ReaderPreset[]> {
    const updated = this.getCustomPresets().filter((p) => p.id !== presetId);
    await this.state.update(CUSTOM_PRESETS_KEY, updated);
    return [...BUILTIN_PRESETS, ...updated];
  }
}
