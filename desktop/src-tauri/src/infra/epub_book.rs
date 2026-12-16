use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use quick_xml::events::Event;
use quick_xml::Reader;
use regex::Regex;
use std::collections::HashMap;
use std::fs::File;
use std::io::{BufReader, Read, Seek};
use std::path::Path;
use zip::ZipArchive;

use crate::domain::types::{
    EpubCacheStats, EpubChapterContent, EpubError, EpubMetadata, EpubSearchHit, EpubSpineItem,
    EpubTocItem,
};
use crate::infra::html::{
    count_words, get_image_mime_type, html_to_markdown, sanitize_chapter_html, strip_html_to_text,
};
use crate::infra::lru_cache::BoundedLruCache;

const MAX_CACHED_CHAPTERS: usize = 1;
const MAX_CHAPTER_CACHE_BYTES: usize = 512 * 1024;
const MAX_CACHED_ASSETS: usize = 4;
const MAX_ASSET_CACHE_BYTES: usize = 512 * 1024;

pub struct EpubBook<R: Read + Seek = BufReader<File>> {
    pub metadata: EpubMetadata,
    pub spine: Vec<EpubSpineItem>,
    pub toc: Vec<EpubTocItem>,
    archive: ZipArchive<R>,
    chapter_cache: BoundedLruCache<(usize, bool), EpubChapterContent>,
    asset_cache: BoundedLruCache<String, String>,
}

impl EpubBook<BufReader<File>> {
    pub fn open_file(path: &Path) -> Result<Self, EpubError> {
        let file = File::open(path)?;
        let fallback = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Untitled EPUB");
        Self::open_reader(BufReader::new(file), fallback)
    }
}

impl<R: Read + Seek> EpubBook<R> {
    pub fn open_reader(reader: R, fallback_title: &str) -> Result<Self, EpubError> {
        let mut archive = ZipArchive::new(reader)?;

        if let Ok(enc_xml) = read_zip_string(&mut archive, "META-INF/encryption.xml") {
            let lower = enc_xml.to_ascii_lowercase();
            if lower.contains("encrypteddata") && !lower.contains("font") {
                return Err(EpubError::DrmEncrypted);
            }
        }

        let container_xml = read_zip_string(&mut archive, "META-INF/container.xml")
            .map_err(|_| EpubError::InvalidArchive("missing META-INF/container.xml".into()))?;
        let opf_path = parse_container_opf(&container_xml)
            .ok_or_else(|| EpubError::InvalidArchive("missing rootfile full-path".into()))?;
        let opf_dir = posix_dirname(&opf_path);

        let opf_xml = read_zip_string(&mut archive, &opf_path)
            .map_err(|_| EpubError::InvalidArchive(format!("missing OPF at {opf_path}")))?;

        let (title, creator, language, manifest, spine_refs, toc_attr) =
            parse_opf(&opf_xml, &opf_dir, fallback_title);

        let mut spine = Vec::new();
        let mut href_to_spine = HashMap::new();
        for idref in spine_refs {
            if let Some((href, media_type)) = manifest.get(&idref) {
                let idx = spine.len();
                href_to_spine.insert(href.to_ascii_lowercase(), idx);
                spine.push(EpubSpineItem {
                    id: idref,
                    href: href.clone(),
                    media_type: media_type.clone(),
                });
            }
        }

        if spine.is_empty() {
            return Err(EpubError::InvalidArchive("OPF spine has no readable chapters".into()));
        }

        let nav_href = manifest.values().find_map(|(href, mt)| {
            if mt == "application/xhtml+xml" && href.to_ascii_lowercase().contains("nav") {
                Some(href.clone())
            } else {
                None
            }
        });
        let ncx_href = toc_attr
            .and_then(|id| manifest.get(&id).map(|(h, _)| h.clone()))
            .or_else(|| {
                manifest.values().find_map(|(h, mt)| {
                    if mt == "application/x-dtbncx+xml" {
                        Some(h.clone())
                    } else {
                        None
                    }
                })
            });

        let mut toc = if let Some(nav) = nav_href {
            read_zip_string(&mut archive, &nav)
                .map(|html| parse_nav_toc(&html, &posix_dirname(&nav), &href_to_spine))
                .unwrap_or_default()
        } else {
            Vec::new()
        };

        if toc.is_empty() {
            if let Some(ncx) = ncx_href {
                toc = read_zip_string(&mut archive, &ncx)
                    .map(|xml| parse_ncx_toc(&xml, &posix_dirname(&ncx), &href_to_spine))
                    .unwrap_or_default();
            }
        }

        if toc.is_empty() {
            toc = spine
                .iter()
                .enumerate()
                .map(|(i, s)| EpubTocItem {
                    title: format!("Chapter {}", i + 1),
                    href: s.href.clone(),
                    fragment: None,
                    chapter_index: i,
                    children: Vec::new(),
                })
                .collect();
        }

        let metadata = EpubMetadata {
            title,
            creator,
            language,
            chapter_count: spine.len(),
        };

        Ok(Self {
            metadata,
            spine,
            toc,
            archive,
            chapter_cache: BoundedLruCache::new(
                MAX_CACHED_CHAPTERS,
                MAX_CHAPTER_CACHE_BYTES,
                |ch| (ch.html.len() + ch.markdown.len()) * 2,
            ),
            asset_cache: BoundedLruCache::new(
                MAX_CACHED_ASSETS,
                MAX_ASSET_CACHE_BYTES,
                |uri| uri.len() * 2,
            ),
        })
    }

    pub fn read_chapter(
        &mut self,
        chapter_index: usize,
        include_markdown: bool,
    ) -> Result<EpubChapterContent, EpubError> {
        if chapter_index >= self.spine.len() {
            return Err(EpubError::ChapterOutOfRange {
                index: chapter_index,
                total: self.spine.len(),
            });
        }
        let cache_key = (chapter_index, include_markdown);
        if let Some(cached) = self.chapter_cache.get(&cache_key) {
            return Ok(cached.clone());
        }

        let href = self.spine[chapter_index].href.clone();
        let raw_html = read_zip_string(&mut self.archive, &href)
            .map_err(|_| EpubError::InvalidArchive(format!("missing chapter {href}")))?;

        let body_re = Regex::new(r"(?is)<body[^>]*>(.*?)</body>").unwrap();
        let inner = body_re
            .captures(&raw_html)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str())
            .unwrap_or(&raw_html);
        let clean = sanitize_chapter_html(inner);
        let word_count = count_words(&clean);
        let markdown = if include_markdown {
            html_to_markdown(&clean)
        } else {
            String::new()
        };
        let html = self.mark_lazy_assets(&clean, &href);

        let title = self
            .find_toc_title(chapter_index)
            .unwrap_or_else(|| format!("Chapter {}", chapter_index + 1));

        let chapter = EpubChapterContent {
            index: chapter_index,
            title,
            href,
            html,
            markdown,
            word_count,
        };
        self.chapter_cache.insert(cache_key, chapter.clone());
        Ok(chapter)
    }

    pub fn read_asset(&mut self, asset_path: &str) -> Option<String> {
        if let Some(cached) = self.asset_cache.get(&asset_path.to_string()) {
            return Some(cached.clone());
        }
        let bytes = read_zip_bytes_case_insensitive(&mut self.archive, asset_path)?;
        let data_uri = format!(
            "data:{};base64,{}",
            get_image_mime_type(asset_path),
            BASE64.encode(bytes)
        );
        self.asset_cache.insert(asset_path.to_string(), data_uri.clone());
        Some(data_uri)
    }

    pub fn search(&mut self, query: &str, max_hits: usize) -> Vec<EpubSearchHit> {
        let q = query.trim();
        if q.is_empty() {
            return Vec::new();
        }
        let Ok(q_re) = Regex::new(&format!("(?i){}", regex::escape(q))) else {
            return Vec::new();
        };
        let body_re = Regex::new(r"(?is)<body[^>]*>(.*?)</body>").unwrap();
        let mut hits = Vec::new();

        for i in 0..self.spine.len() {
            if hits.len() >= max_hits {
                break;
            }
            let href = self.spine[i].href.clone();
            let Ok(raw_html) = read_zip_string(&mut self.archive, &href) else {
                continue;
            };
            if !q_re.is_match(&raw_html) {
                continue;
            }
            let inner = body_re
                .captures(&raw_html)
                .and_then(|c| c.get(1))
                .map(|m| m.as_str())
                .unwrap_or(&raw_html);
            let text = strip_html_to_text(inner);
            if let Some(m) = q_re.find(&text) {
                let start = floor_char_boundary(&text, m.start().saturating_sub(80));
                let end = ceil_char_boundary(&text, (m.end() + 120).min(text.len()));
                let snippet = text[start..end].trim();
                let title = self
                    .find_toc_title(i)
                    .unwrap_or_else(|| format!("Chapter {}", i + 1));
                hits.push(EpubSearchHit {
                    chapter_index: i,
                    chapter_title: title,
                    href,
                    snippet: format!(
                        "{}{}{}",
                        if start > 0 { "..." } else { "" },
                        snippet,
                        if end < text.len() { "..." } else { "" }
                    ),
                });
            }
        }
        hits
    }

    pub fn cache_stats(&self) -> EpubCacheStats {
        EpubCacheStats {
            chapters: self.chapter_cache.len(),
            assets: self.asset_cache.len(),
            asset_bytes: self.asset_cache.bytes(),
        }
    }

    pub fn dispose(&mut self) {
        self.chapter_cache.clear();
        self.asset_cache.clear();
    }

    fn mark_lazy_assets(&mut self, html: &str, chapter_href: &str) -> String {
        let chapter_dir = posix_dirname(chapter_href);
        let re = Regex::new(r#"(?i)(<(?:img|image)\b[^>]*?)\b(?:src|(?:xlink:)?href)\s*=\s*(["'])([^"']+)["']"#).unwrap();
        re.replace_all(html, |caps: &regex::Captures| {
            let full = &caps[0];
            let prefix = &caps[1];
            let quote = &caps[2];
            let src = &caps[3];
            if src.starts_with("data:") || src.starts_with("http://") || src.starts_with("https://") {
                return full.to_string();
            }
            let asset_path = resolve_zip_path(&chapter_dir, src);
            if let Some(cached) = self.asset_cache.get(&asset_path) {
                let attr = if prefix.to_ascii_lowercase().starts_with("<image") {
                    "href"
                } else {
                    "src"
                };
                return format!("{prefix}{attr}={quote}{cached}{quote}");
            }
            format!("{prefix}data-epub-asset={quote}{asset_path}{quote}")
        })
        .into_owned()
    }

    fn find_toc_title(&self, chapter_index: usize) -> Option<String> {
        fn visit(items: &[EpubTocItem], target: usize) -> Option<String> {
            for item in items {
                if item.chapter_index == target {
                    return Some(item.title.clone());
                }
                if let Some(found) = visit(&item.children, target) {
                    return Some(found);
                }
            }
            None
        }
        visit(&self.toc, chapter_index)
    }
}

fn read_zip_string<R: Read + Seek>(archive: &mut ZipArchive<R>, name: &str) -> Result<String, EpubError> {
    let mut file = archive.by_name(name)?;
    let mut s = String::new();
    file.read_to_string(&mut s)?;
    Ok(s)
}

fn read_zip_bytes_case_insensitive<R: Read + Seek>(archive: &mut ZipArchive<R>, target: &str) -> Option<Vec<u8>> {
    if let Ok(mut file) = archive.by_name(target) {
        let mut buf = Vec::new();
        if file.read_to_end(&mut buf).is_ok() {
            return Some(buf);
        }
    }
    let matched_name = (0..archive.len())
        .filter_map(|i| archive.name_for_index(i).map(str::to_string))
        .find(|n| n.eq_ignore_ascii_case(target))?;
    let mut file = archive.by_name(&matched_name).ok()?;
    let mut buf = Vec::new();
    file.read_to_end(&mut buf).ok()?;
    Some(buf)
}

fn parse_container_opf(xml: &str) -> Option<String> {
    let mut reader = Reader::from_str(xml);
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Empty(e) | Event::Start(e)) if e.local_name().as_ref() == b"rootfile" => {
                for attr in e.attributes().flatten() {
                    if attr.key.as_ref() == b"full-path" {
                        return attr.unescape_value().ok().map(|v| v.into_owned());
                    }
                }
            }
            Ok(Event::Eof) | Err(_) => return None,
            _ => {}
        }
        buf.clear();
    }
}

type OpfParsed = (
    String,
    String,
    String,
    HashMap<String, (String, String)>,
    Vec<String>,
    Option<String>,
);

fn parse_opf(xml: &str, opf_dir: &str, fallback_title: &str) -> OpfParsed {
    let mut reader = Reader::from_str(xml);
    let mut buf = Vec::new();
    let mut title = String::new();
    let mut creator = String::new();
    let mut language = String::new();
    let mut manifest = HashMap::new();
    let mut spine = Vec::new();
    let mut toc_attr = None;
    let mut current_tag = String::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                current_tag = String::from_utf8_lossy(e.local_name().as_ref()).to_string();
                if current_tag == "spine" {
                    for attr in e.attributes().flatten() {
                        if attr.key.as_ref() == b"toc" {
                            toc_attr = attr.unescape_value().ok().map(|v| v.into_owned());
                        }
                    }
                }
            }
            Ok(Event::Empty(e)) => {
                let tag = String::from_utf8_lossy(e.local_name().as_ref()).to_string();
                if tag == "item" {
                    let mut id = String::new();
                    let mut href = String::new();
                    let mut mt = String::new();
                    for attr in e.attributes().flatten() {
                        match attr.key.as_ref() {
                            b"id" => id = attr.unescape_value().map(|v| v.into_owned()).unwrap_or_default(),
                            b"href" => href = attr.unescape_value().map(|v| v.into_owned()).unwrap_or_default(),
                            b"media-type" => mt = attr.unescape_value().map(|v| v.into_owned()).unwrap_or_default(),
                            _ => {}
                        }
                    }
                    if !id.is_empty() && !href.is_empty() {
                        manifest.insert(id, (resolve_zip_path(opf_dir, &href), mt));
                    }
                } else if tag == "itemref" {
                    for attr in e.attributes().flatten() {
                        if attr.key.as_ref() == b"idref" {
                            if let Ok(v) = attr.unescape_value() {
                                spine.push(v.into_owned());
                            }
                        }
                    }
                }
            }
            Ok(Event::Text(e)) => {
                if let Ok(txt) = e.unescape() {
                    let t = txt.trim();
                    if !t.is_empty() {
                        match current_tag.as_str() {
                            "title" if title.is_empty() => title = t.to_string(),
                            "creator" if creator.is_empty() => creator = t.to_string(),
                            "language" if language.is_empty() => language = t.to_string(),
                            _ => {}
                        }
                    }
                }
            }
            Ok(Event::End(_)) => current_tag.clear(),
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }

    if title.is_empty() {
        title = fallback_title.to_string();
    }
    if creator.is_empty() {
        creator = "Unknown".to_string();
    }
    if language.is_empty() {
        language = "en".to_string();
    }
    (title, creator, language, manifest, spine, toc_attr)
}

fn parse_nav_toc(html: &str, nav_dir: &str, href_to_spine: &HashMap<String, usize>) -> Vec<EpubTocItem> {
    let nav_re = Regex::new(r"(?is)<nav[^>]*>(.*?)</nav>").unwrap();
    let Some(nav_html) = nav_re.captures(html).and_then(|c| c.get(1)).map(|m| m.as_str()) else {
        return Vec::new();
    };
    let a_re = Regex::new(r#"(?is)<a\b[^>]*href=["']([^"']+)["'][^>]*>(.*?)</a>"#).unwrap();
    let tags_re = Regex::new(r"<[^>]+>").unwrap();
    let mut items = Vec::new();
    for caps in a_re.captures_iter(nav_html) {
        let (path_part, fragment) = split_href_fragment(&caps[1]);
        let full_href = resolve_zip_path(nav_dir, &path_part);
        if let Some(&idx) = href_to_spine.get(&full_href.to_ascii_lowercase()) {
            let clean_title = tags_re.replace_all(&caps[2], "").trim().to_string();
            items.push(EpubTocItem {
                title: if clean_title.is_empty() { full_href.clone() } else { clean_title },
                href: full_href,
                fragment,
                chapter_index: idx,
                children: Vec::new(),
            });
        }
    }
    items
}

fn parse_ncx_toc(xml: &str, ncx_dir: &str, href_to_spine: &HashMap<String, usize>) -> Vec<EpubTocItem> {
    let mut reader = Reader::from_str(xml);
    let mut buf = Vec::new();
    let mut stack: Vec<EpubTocItem> = Vec::new();
    let mut roots: Vec<EpubTocItem> = Vec::new();
    let mut in_text = false;

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => match e.local_name().as_ref() {
                b"navPoint" => stack.push(EpubTocItem {
                    title: String::new(),
                    href: String::new(),
                    fragment: None,
                    chapter_index: 0,
                    children: Vec::new(),
                }),
                b"text" => in_text = true,
                _ => {}
            },
            Ok(Event::Empty(e)) if e.local_name().as_ref() == b"content" => {
                if let Some(top) = stack.last_mut() {
                    for attr in e.attributes().flatten() {
                        if attr.key.as_ref() == b"src" {
                            if let Ok(src) = attr.unescape_value() {
                                let (path_part, fragment) = split_href_fragment(&src);
                                let full_href = resolve_zip_path(ncx_dir, &path_part);
                                top.chapter_index = *href_to_spine.get(&full_href.to_ascii_lowercase()).unwrap_or(&0);
                                top.href = full_href;
                                top.fragment = fragment;
                            }
                        }
                    }
                }
            }
            Ok(Event::Text(e)) if in_text => {
                if let (Some(top), Ok(t)) = (stack.last_mut(), e.unescape()) {
                    let s = t.trim();
                    if !s.is_empty() {
                        top.title = s.to_string();
                    }
                }
            }
            Ok(Event::End(e)) => match e.local_name().as_ref() {
                b"text" => in_text = false,
                b"navPoint" => {
                    if let Some(mut finished) = stack.pop() {
                        if finished.title.is_empty() {
                            finished.title = "Section".into();
                        }
                        if let Some(parent) = stack.last_mut() {
                            parent.children.push(finished);
                        } else {
                            roots.push(finished);
                        }
                    }
                }
                _ => {}
            },
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    roots
}

fn posix_dirname(p: &str) -> String {
    match p.rsplit_once('/') {
        Some((dir, _)) => dir.to_string(),
        None => String::new(),
    }
}

fn resolve_zip_path(base_dir: &str, rel_href: &str) -> String {
    let clean = rel_href.split('#').next().unwrap_or("").split('?').next().unwrap_or("");
    let joined = if base_dir.is_empty() {
        clean.to_string()
    } else {
        format!("{base_dir}/{clean}")
    };
    let mut parts = Vec::new();
    for seg in joined.split('/') {
        match seg {
            "" | "." => {}
            ".." => {
                parts.pop();
            }
            s => parts.push(s),
        }
    }
    parts.join("/")
}

fn split_href_fragment(href: &str) -> (String, Option<String>) {
    match href.split_once('#') {
        Some((p, f)) => (
            p.split('?').next().unwrap_or("").to_string(),
            if f.is_empty() { None } else { Some(f.to_string()) },
        ),
        None => (href.split('?').next().unwrap_or("").to_string(), None),
    }
}

fn floor_char_boundary(s: &str, mut idx: usize) -> usize {
    idx = idx.min(s.len());
    while idx > 0 && !s.is_char_boundary(idx) {
        idx -= 1;
    }
    idx
}

fn ceil_char_boundary(s: &str, mut idx: usize) -> usize {
    idx = idx.min(s.len());
    while idx < s.len() && !s.is_char_boundary(idx) {
        idx += 1;
    }
    idx
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;
    use zip::write::SimpleFileOptions;
    use zip::ZipWriter;

    fn build_test_epub(encrypted: bool) -> Vec<u8> {
        let mut buf = Cursor::new(Vec::new());
        {
            let mut zw = ZipWriter::new(&mut buf);
            let opts = SimpleFileOptions::default();
            if encrypted {
                zw.start_file("META-INF/encryption.xml", opts).unwrap();
                std::io::Write::write_all(&mut zw, b"<encryption><EncryptedData/></encryption>").unwrap();
            }
            zw.start_file("META-INF/container.xml", opts).unwrap();
            std::io::Write::write_all(&mut zw, br#"<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>"#).unwrap();
            zw.start_file("OEBPS/content.opf", opts).unwrap();
            std::io::Write::write_all(&mut zw, br#"<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Test Book</dc:title><dc:creator>Author</dc:creator></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml"/><item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="ch1"/></spine></package>"#).unwrap();
            zw.start_file("OEBPS/nav.xhtml", opts).unwrap();
            std::io::Write::write_all(&mut zw, br#"<html><nav><ol><li><a href="ch1.xhtml">Chapter One</a></li></ol></nav></html>"#).unwrap();
            zw.start_file("OEBPS/ch1.xhtml", opts).unwrap();
            std::io::Write::write_all(&mut zw, br#"<html><body><h1>Chapter One</h1><p>Clean Rust architecture.</p></body></html>"#).unwrap();
            zw.finish().unwrap();
        }
        buf.into_inner()
    }

    #[test]
    fn opens_reads_searches_and_disposes() {
        let bytes = build_test_epub(false);
        let mut book = EpubBook::open_reader(Cursor::new(bytes), "Fallback").unwrap();
        assert_eq!(book.metadata.title, "Test Book");
        assert_eq!(book.search("clean", 10).len(), 1);
        assert_eq!(book.cache_stats().chapters, 0);
        let ch = book.read_chapter(0, true).unwrap();
        assert!(ch.markdown.contains("Clean Rust architecture"));
        assert_eq!(book.cache_stats().chapters, 1);
        book.dispose();
        assert_eq!(book.cache_stats().chapters, 0);
    }

    #[test]
    fn rejects_drm_epub() {
        let bytes = build_test_epub(true);
        let err = EpubBook::open_reader(Cursor::new(bytes), "Fallback").err().unwrap();
        assert!(matches!(err, EpubError::DrmEncrypted));
    }
}
