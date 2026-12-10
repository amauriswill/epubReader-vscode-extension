export interface EpubMetadata {
  title: string;
  creator: string;
  language: string;
  publisher?: string;
  identifier?: string;
  chapterCount: number;
}

export interface EpubTocItem {
  title: string;
  href: string;
  fragment?: string;
  chapterIndex: number;
  children: EpubTocItem[];
}

export interface EpubSpineItem {
  index: number;
  id: string;
  href: string;
  mediaType: string;
}

export interface EpubChapterContent {
  index: number;
  title: string;
  href: string;
  html: string;
  markdown: string;
  wordCount: number;
}

export interface EpubSearchHit {
  chapterIndex: number;
  chapterTitle: string;
  href: string;
  snippet: string;
}

export interface EpubCacheStats {
  chapters: number;
  assets: number;
  assetBytes: number;
}
