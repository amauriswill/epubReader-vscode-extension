import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import type {
  EpubCacheStats,
  EpubChapterContent,
  EpubMetadata,
  EpubSearchHit,
  EpubSpineItem,
  EpubTocItem,
} from "./domain/types.js";
import { BoundedLruCache } from "./infra/lruCache.js";
import {
  countWords,
  getImageMimeType,
  htmlToMarkdown,
  sanitizeChapterHtml,
  stripHtmlToText,
} from "./infra/html.js";

export type {
  EpubCacheStats,
  EpubChapterContent,
  EpubMetadata,
  EpubSearchHit,
  EpubSpineItem,
  EpubTocItem,
} from "./domain/types.js";
export { BoundedLruCache } from "./infra/lruCache.js";
export {
  countWords,
  getImageMimeType,
  htmlToMarkdown,
  sanitizeChapterHtml,
  stripHtmlToText,
} from "./infra/html.js";

const MAX_CACHED_CHAPTERS = 1;
const MAX_CHAPTER_CACHE_BYTES = 512 * 1024;
const MAX_CACHED_ASSETS = 4;
const MAX_ASSET_CACHE_BYTES = 512 * 1024;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  trimValues: true,
});

/**
 * In-memory EPUB archive aggregate with bounded LRU caches so reading large or
 * illustrated books stays within a strict 256 MB RAM budget.
 */
export class EpubBook {
  readonly metadata: EpubMetadata;
  readonly spine: EpubSpineItem[];
  readonly toc: EpubTocItem[];
  private readonly zip: JSZip;
  private readonly chapterCache = new BoundedLruCache<string, EpubChapterContent>({
    maxEntries: MAX_CACHED_CHAPTERS,
    maxBytes: MAX_CHAPTER_CACHE_BYTES,
    sizeOf: (ch) => (ch.html.length + ch.markdown.length) * 2,
  });
  private readonly assetCache = new BoundedLruCache<string, string>({
    maxEntries: MAX_CACHED_ASSETS,
    maxBytes: MAX_ASSET_CACHE_BYTES,
    sizeOf: (value) => value.length * 2,
  });

  private constructor(
    zip: JSZip,
    metadata: EpubMetadata,
    spine: EpubSpineItem[],
    toc: EpubTocItem[],
  ) {
    this.zip = zip;
    this.metadata = metadata;
    this.spine = spine;
    this.toc = toc;
  }

  static async openFile(filePath: string): Promise<EpubBook> {
    const bytes = await fs.readFile(filePath);
    return EpubBook.openBytes(bytes, path.basename(filePath, ".epub"));
  }

  static async openBytes(bytes: Uint8Array | Buffer, fallbackTitle = "Untitled EPUB"): Promise<EpubBook> {
    const zip = await JSZip.loadAsync(bytes);

    if (zip.file("META-INF/encryption.xml")) {
      const encXml = await zip.file("META-INF/encryption.xml")!.async("string");
      if (/EncryptedData/i.test(encXml) && !/font/i.test(encXml)) {
        throw new Error("This EPUB appears to be DRM-encrypted and cannot be read.");
      }
    }

    const containerFile = zip.file("META-INF/container.xml");
    if (!containerFile) {
      throw new Error("Invalid EPUB: missing META-INF/container.xml");
    }
    const containerXml = await containerFile.async("string");
    const containerObj = xmlParser.parse(containerXml);
    const rootfiles = asArray(containerObj?.container?.rootfiles?.rootfile);
    const opfPath = rootfiles[0]?.["@_full-path"];
    if (!opfPath || typeof opfPath !== "string") {
      throw new Error("Invalid EPUB: cannot find OPF rootfile path");
    }

    const opfFile = zip.file(opfPath);
    if (!opfFile) {
      throw new Error(`Invalid EPUB: OPF file not found at ${opfPath}`);
    }
    const opfDir = path.posix.dirname(opfPath) === "." ? "" : path.posix.dirname(opfPath);
    const opfXml = await opfFile.async("string");
    const opfObj = xmlParser.parse(opfXml);
    const pkg = opfObj?.package ?? opfObj?.["opf:package"] ?? {};

    const rawMeta = pkg.metadata ?? pkg["opf:metadata"] ?? {};
    const title = extractText(rawMeta["dc:title"] ?? rawMeta.title) || fallbackTitle;
    const creator = extractText(rawMeta["dc:creator"] ?? rawMeta.creator) || "Unknown Author";
    const language = extractText(rawMeta["dc:language"] ?? rawMeta.language) || "en";
    const publisher = extractText(rawMeta["dc:publisher"] ?? rawMeta.publisher) || undefined;
    const identifier = extractText(rawMeta["dc:identifier"] ?? rawMeta.identifier) || undefined;

    const manifestById = new Map<string, { href: string; mediaType: string; properties?: string }>();
    const rawItems = asArray(pkg.manifest?.item);
    let navHref: string | undefined;
    let ncxHref: string | undefined;

    for (const item of rawItems) {
      const id = String(item["@_id"] ?? "");
      const href = String(item["@_href"] ?? "");
      const mediaType = String(item["@_media-type"] ?? "");
      const properties = item["@_properties"] ? String(item["@_properties"]) : undefined;
      if (!id || !href) continue;

      const resolvedHref = resolveZipPath(opfDir, href);
      manifestById.set(id, { href: resolvedHref, mediaType, properties });

      if (properties?.split(/\s+/).includes("nav")) {
        navHref = resolvedHref;
      }
      if (mediaType === "application/x-dtbncx+xml") {
        ncxHref = resolvedHref;
      }
    }

    const spineRefs = asArray(pkg.spine?.itemref);
    const spine: EpubSpineItem[] = [];
    const hrefToSpineIndex = new Map<string, number>();

    for (const ref of spineRefs) {
      const idref = String(ref["@_idref"] ?? "");
      const item = manifestById.get(idref);
      if (!item) continue;
      const idx = spine.length;
      spine.push({ index: idx, id: idref, href: item.href, mediaType: item.mediaType });
      hrefToSpineIndex.set(item.href.toLowerCase(), idx);
    }

    let toc: EpubTocItem[] = [];
    if (navHref) {
      toc = await EpubBook.parseNavToc(zip, navHref, hrefToSpineIndex);
    }
    if (toc.length === 0 && ncxHref) {
      toc = await EpubBook.parseNcxToc(zip, ncxHref, hrefToSpineIndex);
    }
    if (toc.length === 0) {
      toc = spine.map((s, i) => ({
        title: `Chapter ${i + 1}`,
        href: s.href,
        chapterIndex: i,
        children: [],
      }));
    }

    return new EpubBook(
      zip,
      { title, creator, language, publisher, identifier, chapterCount: spine.length },
      spine,
      toc,
    );
  }

  private static async parseNavToc(
    zip: JSZip,
    navPath: string,
    hrefToSpineIndex: Map<string, number>,
  ): Promise<EpubTocItem[]> {
    const file = zip.file(navPath);
    if (!file) return [];
    const navDir = path.posix.dirname(navPath) === "." ? "" : path.posix.dirname(navPath);
    const html = await file.async("string");
    const navMatch =
      html.match(/<nav[^>]*epub:type=["'][^"']*toc[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i) ??
      html.match(/<nav[^>]*>([\s\S]*?)<\/nav>/i);
    if (!navMatch) return [];

    const navHtml = navMatch[1];
    const items: EpubTocItem[] = [];
    const stack: { children: EpubTocItem[]; lastItem: EpubTocItem | null }[] = [{ children: items, lastItem: null }];

    const tokenRegex = /<(\/?)(ol|ul|li)\b[^>]*>|<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = tokenRegex.exec(navHtml)) !== null) {
      if (m[2]) {
        const isClose = m[1] === "/";
        const tag = m[2].toLowerCase();
        if (tag === "ol" || tag === "ul") {
          if (!isClose) {
            const parent = stack[stack.length - 1];
            if (parent.lastItem) {
              stack.push({ children: parent.lastItem.children, lastItem: null });
            }
          } else if (stack.length > 1) {
            stack.pop();
          }
        }
      } else if (m[3] !== undefined) {
        const { pathPart, fragment } = splitHrefFragment(m[3]);
        const title = m[4].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
        const fullHref = resolveZipPath(navDir, pathPart);
        const chapterIndex = hrefToSpineIndex.get(fullHref.toLowerCase()) ?? -1;
        if (chapterIndex >= 0) {
          const item: EpubTocItem = {
            title: title || path.posix.basename(fullHref),
            href: fullHref,
            fragment,
            chapterIndex,
            children: [],
          };
          const current = stack[stack.length - 1];
          current.children.push(item);
          current.lastItem = item;
        }
      }
    }

    return items;
  }

  private static async parseNcxToc(
    zip: JSZip,
    ncxPath: string,
    hrefToSpineIndex: Map<string, number>,
  ): Promise<EpubTocItem[]> {
    const file = zip.file(ncxPath);
    if (!file) return [];
    const ncxDir = path.posix.dirname(ncxPath) === "." ? "" : path.posix.dirname(ncxPath);
    const xml = await file.async("string");
    const parsed = xmlParser.parse(xml);

    const mapPoint = (pt: Record<string, unknown>): EpubTocItem | null => {
      const label = extractText((pt.navLabel as Record<string, unknown> | undefined)?.text) || "Section";
      const src = String((pt.content as Record<string, unknown> | undefined)?.["@_src"] ?? "");
      if (!src) return null;
      const { pathPart, fragment } = splitHrefFragment(src);
      const fullHref = resolveZipPath(ncxDir, pathPart);
      const chapterIndex = hrefToSpineIndex.get(fullHref.toLowerCase()) ?? 0;
      const children = asArray(pt.navPoint as Record<string, unknown> | Record<string, unknown>[])
        .map(mapPoint)
        .filter((x): x is EpubTocItem => x !== null);
      return { title: label, href: fullHref, fragment, chapterIndex, children };
    };

    const points = asArray(parsed?.ncx?.navMap?.navPoint);
    return points.map(mapPoint).filter((x): x is EpubTocItem => x !== null);
  }

  async readChapter(chapterIndex: number, inlineImages = true, includeMarkdown = true): Promise<EpubChapterContent> {
    if (chapterIndex < 0 || chapterIndex >= this.spine.length) {
      throw new Error(`Chapter index ${chapterIndex} out of range (0..${this.spine.length - 1})`);
    }
    const cacheKey = `${chapterIndex}:${inlineImages ? 1 : 0}:${includeMarkdown ? 1 : 0}`;
    const cached = this.chapterCache.get(cacheKey);
    if (cached) return cached;

    const item = this.spine[chapterIndex];
    const file = this.zip.file(item.href);
    if (!file) {
      throw new Error(`Chapter file missing in archive: ${item.href}`);
    }
    const rawHtml = await file.async("string");
    const bodyMatch = rawHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    let bodyHtml = sanitizeChapterHtml(bodyMatch ? bodyMatch[1] : rawHtml);

    const tocMatch = this.findTocTitle(chapterIndex);
    const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim();
    const title = tocMatch || titleMatch || `Chapter ${chapterIndex + 1}`;
    const markdown = includeMarkdown ? htmlToMarkdown(bodyHtml) : "";
    const wordCount = countWords(bodyHtml);

    if (inlineImages) {
      bodyHtml = await this.inlineAssets(bodyHtml, item.href);
    } else {
      bodyHtml = this.markLazyAssets(bodyHtml, item.href);
    }

    const result: EpubChapterContent = {
      index: chapterIndex,
      title,
      href: item.href,
      html: bodyHtml,
      markdown,
      wordCount,
    };
    this.chapterCache.set(cacheKey, result);
    return result;
  }

  private markLazyAssets(html: string, chapterHref: string): string {
    const chapterDir = path.posix.dirname(chapterHref) === "." ? "" : path.posix.dirname(chapterHref);
    return html.replace(/(<(?:img|image)\b[^>]*?)\b(?:src|(?:xlink:)?href)\s*=\s*(["'])([^"']+)\2/gi, (full, prefix, quote, src) => {
      if (src.startsWith("data:") || src.startsWith("http://") || src.startsWith("https://")) return full;
      const assetPath = resolveZipPath(chapterDir, src);
      const cached = this.assetCache.get(assetPath);
      if (cached) {
        const attr = /^<image\b/i.test(prefix) ? "href" : "src";
        return `${prefix}${attr}=${quote}${cached}${quote}`;
      }
      return `${prefix}data-epub-asset=${quote}${assetPath}${quote}`;
    });
  }

  async readAsset(assetPath: string): Promise<string | null> {
    const cached = this.assetCache.get(assetPath);
    if (cached) return cached;
    const escaped = assetPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const assetFile = this.zip.file(assetPath) ?? this.zip.file(new RegExp(`^${escaped}$`, "i"))[0];
    if (!assetFile) return null;
    const b64 = await assetFile.async("base64");
    const dataUri = `data:${getImageMimeType(assetPath)};base64,${b64}`;
    this.assetCache.set(assetPath, dataUri);
    return dataUri;
  }

  async search(query: string, maxHits = 20): Promise<EpubSearchHit[]> {
    const q = query.trim();
    if (!q) return [];
    const qRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const hits: EpubSearchHit[] = [];
    for (let i = 0; i < this.spine.length && hits.length < maxHits; i++) {
      const item = this.spine[i];
      const file = this.zip.file(item.href);
      if (!file) continue;
      const rawHtml = await file.async("string");
      // Skip expensive tag-stripping regexes without allocating a lowercased copy.
      if (!qRegex.test(rawHtml)) continue;
      const bodyMatch = rawHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const text = stripHtmlToText(bodyMatch ? bodyMatch[1] : rawHtml);
      const match = qRegex.exec(text);
      if (match) {
        const start = Math.max(0, match.index - 80);
        const end = Math.min(text.length, match.index + q.length + 120);
        const snippet = text.slice(start, end).trim();
        const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim();
        hits.push({
          chapterIndex: i,
          chapterTitle: this.findTocTitle(i) || titleMatch || `Chapter ${i + 1}`,
          href: item.href,
          snippet: `${start > 0 ? "..." : ""}${snippet}${end < text.length ? "..." : ""}`,
        });
      }
    }
    return hits;
  }

  getCacheStats(): EpubCacheStats {
    return {
      chapters: this.chapterCache.size,
      assets: this.assetCache.size,
      assetBytes: this.assetCache.bytes,
    };
  }

  dispose(): void {
    this.chapterCache.clear();
    this.assetCache.clear();
  }

  private findTocTitle(chapterIndex: number): string | undefined {
    const visit = (items: EpubTocItem[]): string | undefined => {
      for (const item of items) {
        if (item.chapterIndex === chapterIndex) return item.title;
        const nested = visit(item.children);
        if (nested) return nested;
      }
      return undefined;
    };
    return visit(this.toc);
  }

  private async inlineAssets(html: string, chapterHref: string): Promise<string> {
    const chapterDir = path.posix.dirname(chapterHref) === "." ? "" : path.posix.dirname(chapterHref);
    const imgRegex = /(<img\b[^>]*\bsrc\s*=\s*)(["'])([^"']+)\2/gi;
    const loaded = new Map<string, string>();
    const pathsToLoad: string[] = [];

    let m: RegExpExecArray | null;
    while ((m = imgRegex.exec(html)) !== null) {
      const src = m[3];
      if (src.startsWith("data:") || src.startsWith("http://") || src.startsWith("https://")) continue;
      const assetPath = resolveZipPath(chapterDir, src);
      const cached = this.assetCache.get(assetPath);
      if (cached) {
        loaded.set(assetPath, cached);
      } else if (!loaded.has(assetPath)) {
        loaded.set(assetPath, "");
        pathsToLoad.push(assetPath);
      }
    }
    if (loaded.size === 0) return html;

    await Promise.all(
      pathsToLoad.map(async (assetPath) => {
        const dataUri = await this.readAsset(assetPath);
        if (dataUri) loaded.set(assetPath, dataUri);
      }),
    );

    return html.replace(/(<img\b[^>]*\bsrc\s*=\s*)(["'])([^"']+)\2/gi, (full, prefix, quote, src) => {
      if (src.startsWith("data:") || src.startsWith("http://") || src.startsWith("https://")) return full;
      const dataUri = loaded.get(resolveZipPath(chapterDir, src));
      return dataUri ? `${prefix}${quote}${dataUri}${quote}` : full;
    });
  }
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val == null) return [];
  return Array.isArray(val) ? val : [val];
}

function extractText(val: unknown): string {
  if (val == null) return "";
  if (typeof val === "string" || typeof val === "number") return String(val).trim();
  if (Array.isArray(val)) return val.map(extractText).filter(Boolean).join(", ");
  if (typeof val === "object" && "#text" in (val as Record<string, unknown>)) {
    return String((val as Record<string, unknown>)["#text"] ?? "").trim();
  }
  return "";
}

function resolveZipPath(baseDir: string, relHref: string): string {
  const clean = relHref.split("#")[0].split("?")[0];
  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    decoded = clean;
  }
  const joined = baseDir ? path.posix.join(baseDir, decoded) : decoded;
  return path.posix.normalize(joined).replace(/^(\.\.\/)+/, "").replace(/^\/+/, "");
}

function splitHrefFragment(href: string): { pathPart: string; fragment?: string } {
  const hashIdx = href.indexOf("#");
  if (hashIdx < 0) return { pathPart: href.split("?")[0] };
  return {
    pathPart: href.slice(0, hashIdx).split("?")[0],
    fragment: href.slice(hashIdx + 1) || undefined,
  };
}
