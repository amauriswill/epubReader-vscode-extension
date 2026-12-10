import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {
  BoundedLruCache,
  EpubBook,
  getImageMimeType,
  htmlToMarkdown,
  sanitizeChapterHtml,
} from "./index.js";

test("sanitizeChapterHtml strips scripts, styles, iframes, event handlers, and javascript URLs", () => {
  const dirty = `
    <style>body { color: red; }</style>
    <script>alert(1)</script>
    <iframe src="https://evil.test"></iframe>
    <foreignObject><p>x</p></foreignObject>
    <p onclick="steal()">Hello <a href="javascript:alert(2)">link</a> <a href="vbscript:msgbox(1)">vb</a></p>
  `;
  const clean = sanitizeChapterHtml(dirty);
  assert.doesNotMatch(clean, /<style/i);
  assert.doesNotMatch(clean, /<script/i);
  assert.doesNotMatch(clean, /<iframe/i);
  assert.doesNotMatch(clean, /<foreignObject/i);
  assert.doesNotMatch(clean, /onclick=/i);
  assert.doesNotMatch(clean, /javascript:/i);
  assert.doesNotMatch(clean, /vbscript:/i);
  assert.match(clean, /Hello/);
});

test("htmlToMarkdown converts headings, emphasis, links, and lists cleanly", () => {
  const md = htmlToMarkdown("<h1>Title</h1><p>Hello <strong>World</strong> and <a href=\"https://example.com\">link</a>.</p><ul><li>One</li></ul>");
  assert.match(md, /# Title/);
  assert.match(md, /\*\*World\*\*/);
  assert.match(md, /\[link\]\(https:\/\/example\.com\)/);
  assert.match(md, /- One/);
});

test("BoundedLruCache evicts oldest entries by count and byte budget", () => {
  const cache = new BoundedLruCache<string, string>({
    maxEntries: 3,
    maxBytes: 10,
    sizeOf: (v) => v.length,
  });
  cache.set("a", "1234");
  cache.set("b", "5678");
  assert.equal(cache.get("a"), "1234");
  cache.set("c", "9012");
  assert.equal(cache.has("b"), false);
  assert.equal(cache.has("a"), true);
  assert.equal(cache.has("c"), true);
  assert.ok(cache.bytes <= 10);
});

test("getImageMimeType resolves common EPUB image extensions", () => {
  assert.equal(getImageMimeType("images/cover.png"), "image/png");
  assert.equal(getImageMimeType("images/fig.SVG"), "image/svg+xml");
  assert.equal(getImageMimeType("images/photo.webp"), "image/webp");
  assert.equal(getImageMimeType("images/unknown.bin"), "image/jpeg");
});

test("EpubBook parses a minimal valid EPUB archive, searches without cache bloat, and disposes", async () => {
  const zip = new JSZip();
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
  );
  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0"?>
    <package xmlns="http://www.idpf.org/2007/opf" version="3.0">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>Test Book</dc:title>
        <dc:creator>Test Author</dc:creator>
        <dc:language>en</dc:language>
      </metadata>
      <manifest>
        <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
        <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine><itemref idref="ch1"/></spine>
    </package>`,
  );
  zip.file(
    "OEBPS/nav.xhtml",
    `<html xmlns="http://www.w3.org/1999/xhtml"><nav><ol><li><a href="ch1.xhtml">Chapter One</a><ol><li><a href="ch1.xhtml#sec-a">Section A</a></li></ol></li></ol></nav></html>`,
  );
  zip.file(
    "OEBPS/ch1.xhtml",
    `<html><body><h1>Chapter One</h1><h2 id="sec-a">Section A</h2><p>Hexagonal architecture keeps domain logic clean.</p></body></html>`,
  );

  const bytes = await zip.generateAsync({ type: "uint8array" });
  const book = await EpubBook.openBytes(bytes);

  assert.equal(book.metadata.title, "Test Book");
  assert.equal(book.metadata.creator, "Test Author");
  assert.equal(book.metadata.chapterCount, 1);
  assert.equal(book.toc[0]?.title, "Chapter One");
  assert.equal(book.toc[0]?.children[0]?.title, "Section A");
  assert.equal(book.toc[0]?.children[0]?.fragment, "sec-a");

  const hits = await book.search("hexagonal");
  assert.equal(hits.length, 1);
  assert.equal(hits[0]?.chapterIndex, 0);
  assert.equal(book.getCacheStats().chapters, 0);

  const ch = await book.readChapter(0);
  assert.match(ch.markdown, /Hexagonal architecture/);
  assert.equal(book.getCacheStats().chapters, 1);

  book.dispose();
  assert.deepEqual(book.getCacheStats(), { chapters: 0, assets: 0, assetBytes: 0 });
});

test("EpubBook rejects DRM-encrypted EPUBs with a clear error", async () => {
  const zip = new JSZip();
  zip.file("META-INF/encryption.xml", `<encryption><EncryptedData/></encryption>`);
  const bytes = await zip.generateAsync({ type: "uint8array" });
  await assert.rejects(() => EpubBook.openBytes(bytes), /DRM-encrypted/);
});
