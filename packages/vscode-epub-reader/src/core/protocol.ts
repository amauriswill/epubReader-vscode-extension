import type {
  EpubChapterContent,
  EpubMetadata,
  EpubSearchHit,
  EpubTocItem,
} from "epub-core";

export type ViewMode = "scroll" | "single-page" | "double-page";

export interface BookmarkItem {
  id: string;
  chapter: number;
  chapterTitle: string;
  scrollRatio: number;
  label: string;
  createdAt: string;
}

export interface HighlightItem {
  id: string;
  chapter: number;
  chapterTitle: string;
  text: string;
  note: string;
  color: string;
  createdAt: string;
}

export interface ReaderPrefs {
  theme: string;
  fontSize: number;
  fontFamily: string;
  customFont: string;
  maxWidth: number;
  sideMargin: number;
  lineHeight: number;
  viewMode: ViewMode;
  readingRuler?: boolean;
}

export interface ReaderPreset {
  id: string;
  name: string;
  builtin?: boolean;
  prefs: ReaderPrefs;
}

export interface ReadingProgress {
  chapter: number;
  scrollRatio: number;
}

export const BUILTIN_DEFAULT_PREFS: ReaderPrefs = {
  theme: "light",
  fontSize: 18,
  fontFamily: "serif",
  customFont: "",
  maxWidth: 680,
  sideMargin: 270,
  lineHeight: 1.75,
  viewMode: "double-page",
  readingRuler: false,
};

export const BUILTIN_PRESETS: readonly ReaderPreset[] = [
  {
    id: "builtin:default",
    name: "Default",
    builtin: true,
    prefs: BUILTIN_DEFAULT_PREFS,
  },
  {
    id: "builtin:focused-ruler",
    name: "Focused Ruler",
    builtin: true,
    prefs: {
      theme: "sepia",
      fontSize: 18,
      fontFamily: "serif",
      customFont: "",
      maxWidth: 680,
      sideMargin: 270,
      lineHeight: 1.75,
      viewMode: "double-page",
      readingRuler: true,
    },
  },
  {
    id: "builtin:opendyslexic",
    name: "OpenDyslexic",
    builtin: true,
    prefs: {
      theme: "light",
      fontSize: 18,
      fontFamily: "opendyslexic",
      customFont: "",
      maxWidth: 680,
      sideMargin: 270,
      lineHeight: 2.0,
      viewMode: "single-page",
      readingRuler: false,
    },
  },
];

export function clampRatio(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

export function normalizeReaderPrefs(
  raw: Partial<Record<keyof ReaderPrefs, unknown>>,
  clampFontSize = false,
): ReaderPrefs {
  const vm = String(raw.viewMode || BUILTIN_DEFAULT_PREFS.viewMode);
  const rawFont = Number(raw.fontSize) || BUILTIN_DEFAULT_PREFS.fontSize;
  const fontSize = clampFontSize ? Math.max(13, Math.min(28, rawFont)) : rawFont;
  const rawMargin = Number(raw.sideMargin);
  const sideMargin = Math.max(
    8,
    Math.min(600, Number.isFinite(rawMargin) ? rawMargin : BUILTIN_DEFAULT_PREFS.sideMargin),
  );

  return {
    theme: String(raw.theme || BUILTIN_DEFAULT_PREFS.theme),
    fontSize,
    fontFamily: String(raw.fontFamily || BUILTIN_DEFAULT_PREFS.fontFamily),
    customFont: String(raw.customFont || ""),
    maxWidth: Number(raw.maxWidth) || BUILTIN_DEFAULT_PREFS.maxWidth,
    sideMargin,
    lineHeight: Number(raw.lineHeight) || BUILTIN_DEFAULT_PREFS.lineHeight,
    viewMode: vm === "scroll" || vm === "single-page" ? vm : "double-page",
    readingRuler: Boolean(raw.readingRuler),
  };
}

export type WebviewToHostMessage =
  | { type: "ready" }
  | { type: "loadChapter"; index: number; scrollRatio?: number; fragment?: string }
  | { type: "loadAssets"; paths: string[] }
  | { type: "saveScroll"; chapter: number; scrollRatio: number; mins?: number }
  | ({ type: "savePrefs" } & Partial<ReaderPrefs>)
  | ({ type: "setDefaultPrefs" } & Partial<ReaderPrefs>)
  | { type: "applyPreset"; presetId: string }
  | ({ type: "savePreset" } & Partial<ReaderPrefs>)
  | { type: "deletePreset"; presetId: string }
  | { type: "exportPrefs" }
  | { type: "importPrefs" }
  | { type: "addBookmark"; chapter: number; chapterTitle: string; scrollRatio: number; label: string }
  | { type: "removeBookmark"; id: string }
  | { type: "addHighlight"; chapter: number; chapterTitle: string; text: string; note?: string; color?: string }
  | { type: "removeHighlight"; id: string }
  | { type: "exportNotes" }
  | { type: "exportChapterMarkdown"; chapter: number }
  | { type: "exportBookMarkdown" }
  | { type: "search"; query: string };

export type HostToWebviewMessage =
  | {
      type: "init";
      metadata: EpubMetadata;
      toc: EpubTocItem[];
      initialChapter: number;
      initialScrollRatio: number;
      prefs: ReaderPrefs;
      presets: ReaderPreset[];
      bookmarks: BookmarkItem[];
      highlights: HighlightItem[];
    }
  | { type: "chapter"; chapter: EpubChapterContent; scrollRatio: number; fragment?: string }
  | { type: "assetsLoaded"; resolved: Record<string, string> }
  | { type: "prefsLoaded"; prefs: ReaderPrefs }
  | { type: "presetsUpdated"; presets: ReaderPreset[] }
  | { type: "bookmarksUpdated"; bookmarks: BookmarkItem[] }
  | { type: "highlightsUpdated"; highlights: HighlightItem[] }
  | { type: "searchResults"; hits: EpubSearchHit[] }
  | { type: "openGoto" }
  | { type: "error"; message: string };
