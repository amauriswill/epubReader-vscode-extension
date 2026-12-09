use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use quick_xml::events::Event;
use quick_xml::Reader;
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Cursor, Read};
use std::path::Path;
use thiserror::Error;
use zip::ZipArchive;

#[derive(Debug, Error)]
pub enum EpubError {
    #[error("ZIP error: {0}")]
    Zip(#[from] zip::result::ZipError),
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("XML error: {0}")]
    Xml(#[from] quick_xml::Error),
    #[error("This EPUB appears to be DRM-encrypted and cannot be read.")]
    DrmEncrypted,
    #[error("Invalid EPUB: {0}")]
    InvalidStructure(&'static str),
    #[error("Chapter index {0} out of range")]
    ChapterOutOfRange(usize),
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubMetadata {
    pub title: String,
    pub creator: String,
    pub language: String,
    pub chapter_count: usize,
    pub cover_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubTocItem {
    pub title: String,
    pub href: String,
    pub fragment: Option<String>,
    pub chapter_index: usize,
    pub children: Vec<EpubTocItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubChapterContent {
    pub index: usize,
    pub title: String,
    pub href: String,
    pub html: String,
    pub word_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubSearchHit {
    pub chapter_index: usize,
    pub chapter_title: String,
    pub href: String,
    pub snippet: String,
}

pub struct EpubBook {
    pub path: String,
    pub metadata: EpubMetadata,
    pub spine: Vec<String>,
    pub toc: Vec<EpubTocItem>,
    archive: ZipArchive<Cursor<Vec<u8>>>,
    asset_cache: HashMap<String, String>,
    text_cache: HashMap<usize, String>,
}

impl EpubBook {
    pub fn read_metadata_only(file_path: &str) -> Result<EpubMetadata, EpubError> {
        let bytes = std::fs::read(file_path)?;
        let mut archive = ZipArchive::new(Cursor::new(bytes))?;
        let opf_path = {
            let mut container = archive
                .by_name("META-INF/container.xml")
                .map_err(|_| EpubError::InvalidStructure("missing META-INF/container.xml"))?;
            let mut xml = String::new();
            container.read_to_string(&mut xml)?;
            parse_rootfile_path(&xml)?
        };
        let opf_dir = opf_path
            .rsplit_once('/')
            .map(|(dir, _)| dir.to_string())
            .unwrap_or_default();
        let opf_xml = {
            let mut opf = archive
                .by_name(&opf_path)
                .map_err(|_| EpubError::InvalidStructure("missing OPF package"))?;
            let mut xml = String::new();
            opf.read_to_string(&mut xml)?;
            xml
        };
        let fallback_title = Path::new(file_path)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Untitled EPUB");
        let (mut metadata, manifest, spine_ids, _, _) = parse_opf(&opf_xml, &opf_dir, fallback_title)?;
        metadata.chapter_count = spine_ids.len();
        metadata.cover_data_url = extract_cover_data_url(&mut archive, &opf_xml, &opf_dir, &manifest);
        Ok(metadata)
    }

    pub fn open_file(file_path: &str) -> Result<Self, EpubError> {
        let bytes = std::fs::read(file_path)?;
        let mut archive = ZipArchive::new(Cursor::new(bytes))?;

        if let Ok(mut enc) = archive.by_name("META-INF/encryption.xml") {
            let mut xml = String::new();
            enc.read_to_string(&mut xml)?;
            if xml.contains("EncryptedData") && !xml.to_ascii_lowercase().contains("font") {
                return Err(EpubError::DrmEncrypted);
            }
        }

        let opf_path = {
            let mut container = archive
                .by_name("META-INF/container.xml")
                .map_err(|_| EpubError::InvalidStructure("missing META-INF/container.xml"))?;
            let mut xml = String::new();
            container.read_to_string(&mut xml)?;
            parse_rootfile_path(&xml)?
        };

        let opf_dir = opf_path
            .rsplit_once('/')
            .map(|(dir, _)| dir.to_string())
            .unwrap_or_default();

        let opf_xml = {
            let mut opf = archive
                .by_name(&opf_path)
                .map_err(|_| EpubError::InvalidStructure("missing OPF package"))?;
            let mut xml = String::new();
            opf.read_to_string(&mut xml)?;
            xml
        };

        let fallback_title = Path::new(file_path)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Untitled EPUB");

        let (mut metadata, manifest, spine_ids, nav_href, ncx_href) =
            parse_opf(&opf_xml, &opf_dir, fallback_title)?;

        let mut spine = Vec::with_capacity(spine_ids.len());
        let mut href_to_spine = HashMap::new();
        for idref in spine_ids {
            if let Some(href) = manifest.get(&idref) {
                let idx = spine.len();
                href_to_spine.insert(href.to_ascii_lowercase(), idx);
                spine.push(href.clone());
            }
        }
        metadata.chapter_count = spine.len();

        let mut toc = if let Some(nav) = nav_href {
            if let Ok(mut f) = archive.by_name(&nav) {
                let mut html = String::new();
                let _ = f.read_to_string(&mut html);
                let nav_dir = nav.rsplit_once('/').map(|(d, _)| d).unwrap_or("");
                parse_nav_toc(&html, nav_dir, &href_to_spine)
            } else {
                Vec::new()
            }
        } else {
            Vec::new()
        };

        if toc.is_empty() {
            if let Some(ncx) = ncx_href {
                if let Ok(mut f) = archive.by_name(&ncx) {
                    let mut xml = String::new();
                    let _ = f.read_to_string(&mut xml);
                    let ncx_dir = ncx.rsplit_once('/').map(|(d, _)| d).unwrap_or("");
                    toc = parse_ncx_toc(&xml, ncx_dir, &href_to_spine);
                }
            }
        }

        if toc.is_empty() {
            toc = spine
                .iter()
                .enumerate()
                .map(|(i, h)| EpubTocItem {
                    title: format!("Chapter {}", i + 1),
                    href: h.clone(),
                    fragment: None,
                    chapter_index: i,
                    children: Vec::new(),
                })
                .collect();
        }

        Ok(Self {
            path: file_path.to_string(),
            metadata,
            spine,
            toc,
            archive,
            asset_cache: HashMap::new(),
            text_cache: HashMap::new(),
        })
    }

    pub fn find_toc_title(&self, chapter_index: usize) -> Option<String> {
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

    pub fn read_chapter(&mut self, index: usize) -> Result<EpubChapterContent, EpubError> {
        let href = self
            .spine
            .get(index)
            .ok_or(EpubError::ChapterOutOfRange(index))?
            .clone();

        let raw_html = {
            let mut file = self.archive.by_name(&href)?;
            let mut s = String::new();
            file.read_to_string(&mut s)?;
            s
        };

        let body_html = extract_body(&raw_html);
        let sanitized = sanitize_html(&body_html);
        let chapter_dir = href.rsplit_once('/').map(|(d, _)| d).unwrap_or("");
        let with_lazy_imgs = mark_lazy_assets(&sanitized, chapter_dir, &self.asset_cache);

        let plain = strip_tags_to_text(&sanitized);
        let word_count = plain.split_whitespace().count();
        self.text_cache.insert(index, plain);

        let title = self
            .find_toc_title(index)
            .unwrap_or_else(|| format!("Chapter {}", index + 1));

        Ok(EpubChapterContent {
            index,
            title,
            href,
            html: with_lazy_imgs,
            word_count,
        })
    }

    pub fn read_asset(&mut self, asset_path: &str) -> Option<String> {
        if let Some(cached) = self.asset_cache.get(asset_path) {
            return Some(cached.clone());
        }
        let mut file = self.archive.by_name(asset_path).ok()?;
        let mut buf = Vec::new();
        file.read_to_end(&mut buf).ok()?;
        let ext = Path::new(asset_path)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        let mime = match ext.as_str() {
            "png" => "image/png",
            "webp" => "image/webp",
            "svg" => "image/svg+xml",
            "gif" => "image/gif",
            _ => "image/jpeg",
        };
        let uri = format!("data:{};base64,{}", mime, B64.encode(&buf));
        self.asset_cache.insert(asset_path.to_string(), uri.clone());
        Some(uri)
    }

    pub fn search(&mut self, query: &str, max_hits: usize) -> Result<Vec<EpubSearchHit>, EpubError> {
        let q = query.trim().to_ascii_lowercase();
        if q.is_empty() {
            return Ok(Vec::new());
        }
        let mut hits = Vec::new();
        for idx in 0..self.spine.len() {
            if hits.len() >= max_hits {
                break;
            }
            if !self.text_cache.contains_key(&idx) {
                let _ = self.read_chapter(idx)?;
            }
            let text = self.text_cache.get(&idx).cloned().unwrap_or_default();
            let lower = text.to_ascii_lowercase();
            if let Some(pos) = lower.find(&q) {
                let start = floor_char(&text, pos.saturating_sub(80));
                let end = ceil_char(&text, (pos + q.len() + 120).min(text.len()));
                let snippet = text[start..end].trim().to_string();
                let title = self
                    .find_toc_title(idx)
                    .unwrap_or_else(|| format!("Chapter {}", idx + 1));
                hits.push(EpubSearchHit {
                    chapter_index: idx,
                    chapter_title: title,
                    href: self.spine[idx].clone(),
                    snippet: format!(
                        "{}{}{}",
                        if start > 0 { "..." } else { "" },
                        snippet,
                        if end < text.len() { "..." } else { "" }
                    ),
                });
            }
        }
        Ok(hits)
    }

    pub fn chapter_markdown(&mut self, index: usize) -> Result<(String, String), EpubError> {
        let href = self
            .spine
            .get(index)
            .ok_or(EpubError::ChapterOutOfRange(index))?
            .clone();
        let raw = {
            let mut file = self.archive.by_name(&href)?;
            let mut s = String::new();
            file.read_to_string(&mut s)?;
            s
        };
        let title = self
            .find_toc_title(index)
            .unwrap_or_else(|| format!("Chapter {}", index + 1));
        let md = html_to_markdown(&extract_body(&raw));
        Ok((title, md))
    }
}

fn floor_char(s: &str, mut i: usize) -> usize {
    while i > 0 && !s.is_char_boundary(i) {
        i -= 1;
    }
    i
}

fn ceil_char(s: &str, mut i: usize) -> usize {
    while i < s.len() && !s.is_char_boundary(i) {
        i += 1;
    }
    i
}

fn resolve_zip_path(base_dir: &str, rel_href: &str) -> String {
    let clean = rel_href.split('#').next().unwrap_or(rel_href).split('?').next().unwrap_or("");
    let joined = if base_dir.is_empty() {
        clean.to_string()
    } else {
        format!("{}/{}", base_dir.trim_end_matches('/'), clean)
    };
    let mut parts: Vec<&str> = Vec::new();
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
    if let Some((p, f)) = href.split_once('#') {
        let path_part = p.split('?').next().unwrap_or("").to_string();
        let frag = if f.is_empty() { None } else { Some(f.to_string()) };
        (path_part, frag)
    } else {
        (href.split('?').next().unwrap_or("").to_string(), None)
    }
}

fn parse_rootfile_path(xml: &str) -> Result<String, EpubError> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf)? {
            Event::Empty(e) | Event::Start(e) if e.local_name().as_ref() == b"rootfile" => {
                for attr in e.attributes().flatten() {
                    if attr.key.as_ref() == b"full-path" {
                        return Ok(String::from_utf8_lossy(&attr.value).into_owned());
                    }
                }
            }
            Event::Eof => break,
            _ => {}
        }
        buf.clear();
    }
    Err(EpubError::InvalidStructure("rootfile full-path not found"))
}

fn parse_opf(
    xml: &str,
    opf_dir: &str,
    fallback_title: &str,
) -> Result<(EpubMetadata, HashMap<String, String>, Vec<String>, Option<String>, Option<String>), EpubError> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut title = String::new();
    let mut creator = String::new();
    let mut language = String::new();
    let mut active_tag: Option<&'static str> = None;
    let mut manifest = HashMap::new();
    let mut spine_ids = Vec::new();
    let mut nav_href = None;
    let mut ncx_href = None;

    loop {
        match reader.read_event_into(&mut buf)? {
            Event::Start(e) | Event::Empty(e) => match e.local_name().as_ref() {
                b"title" => active_tag = Some("title"),
                b"creator" => active_tag = Some("creator"),
                b"language" => active_tag = Some("language"),
                b"item" => {
                    let mut id = String::new();
                    let mut href = String::new();
                    let mut media_type = String::new();
                    let mut props = String::new();
                    for attr in e.attributes().flatten() {
                        match attr.key.as_ref() {
                            b"id" => id = String::from_utf8_lossy(&attr.value).into_owned(),
                            b"href" => href = String::from_utf8_lossy(&attr.value).into_owned(),
                            b"media-type" => media_type = String::from_utf8_lossy(&attr.value).into_owned(),
                            b"properties" => props = String::from_utf8_lossy(&attr.value).into_owned(),
                            _ => {}
                        }
                    }
                    if !id.is_empty() && !href.is_empty() {
                        let resolved = resolve_zip_path(opf_dir, &href);
                        if props.split_whitespace().any(|p| p == "nav") {
                            nav_href = Some(resolved.clone());
                        }
                        if media_type == "application/x-dtbncx+xml" {
                            ncx_href = Some(resolved.clone());
                        }
                        manifest.insert(id, resolved);
                    }
                }
                b"itemref" => {
                    for attr in e.attributes().flatten() {
                        if attr.key.as_ref() == b"idref" {
                            spine_ids.push(String::from_utf8_lossy(&attr.value).into_owned());
                        }
                    }
                }
                _ => {}
            },
            Event::Text(t) => {
                if let Some(tag) = active_tag {
                    let val = t.unescape()?.into_owned();
                    match tag {
                        "title" if title.is_empty() => title = val,
                        "creator" if creator.is_empty() => creator = val,
                        "language" if language.is_empty() => language = val,
                        _ => {}
                    }
                }
            }
            Event::End(_) => active_tag = None,
            Event::Eof => break,
            _ => {}
        }
        buf.clear();
    }

    Ok((
        EpubMetadata {
            title: if title.is_empty() { fallback_title.to_string() } else { title },
            creator: if creator.is_empty() { "Unknown Author".to_string() } else { creator },
            language: if language.is_empty() { "en".to_string() } else { language },
            chapter_count: 0,
            cover_data_url: None,
        },
        manifest,
        spine_ids,
        nav_href,
        ncx_href,
    ))
}

fn extract_cover_data_url(
    archive: &mut ZipArchive<Cursor<Vec<u8>>>,
    opf_xml: &str,
    opf_dir: &str,
    manifest: &HashMap<String, String>,
) -> Option<String> {
    let mut reader = Reader::from_str(opf_xml);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut cover_href: Option<String> = None;
    let mut meta_cover_id: Option<String> = None;

    while let Ok(ev) = reader.read_event_into(&mut buf) {
        match ev {
            Event::Start(e) | Event::Empty(e) => match e.local_name().as_ref() {
                b"item" => {
                    let mut href = String::new();
                    let mut props = String::new();
                    for attr in e.attributes().flatten() {
                        match attr.key.as_ref() {
                            b"href" => href = String::from_utf8_lossy(&attr.value).into_owned(),
                            b"properties" => props = String::from_utf8_lossy(&attr.value).into_owned(),
                            _ => {}
                        }
                    }
                    if props.split_whitespace().any(|p| p == "cover-image") && !href.is_empty() {
                        cover_href = Some(resolve_zip_path(opf_dir, &href));
                        break;
                    }
                }
                b"meta" => {
                    let mut name = String::new();
                    let mut content = String::new();
                    for attr in e.attributes().flatten() {
                        match attr.key.as_ref() {
                            b"name" => name = String::from_utf8_lossy(&attr.value).into_owned(),
                            b"content" => content = String::from_utf8_lossy(&attr.value).into_owned(),
                            _ => {}
                        }
                    }
                    if name == "cover" && !content.is_empty() {
                        meta_cover_id = Some(content);
                    }
                }
                _ => {}
            },
            Event::Eof => break,
            _ => {}
        }
        buf.clear();
    }

    if cover_href.is_none() {
        if let Some(cid) = meta_cover_id {
            cover_href = manifest.get(&cid).cloned();
        }
    }
    if cover_href.is_none() {
        cover_href = manifest
            .iter()
            .find(|(k, v)| {
                let kl = k.to_ascii_lowercase();
                let vl = v.to_ascii_lowercase();
                (kl.contains("cover") || vl.contains("cover"))
                    && (vl.ends_with(".jpg") || vl.ends_with(".jpeg") || vl.ends_with(".png") || vl.ends_with(".webp"))
            })
            .map(|(_, v)| v.clone());
    }

    let path = cover_href?;
    let mut entry = archive.by_name(&path).ok()?;
    if entry.size() > 750_000 {
        return None;
    }
    let mut bytes = Vec::with_capacity(entry.size() as usize);
    entry.read_to_end(&mut bytes).ok()?;
    let lower = path.to_ascii_lowercase();
    let mime = if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".webp") {
        "image/webp"
    } else {
        "image/jpeg"
    };
    Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

fn parse_nav_toc(html: &str, nav_dir: &str, href_to_spine: &HashMap<String, usize>) -> Vec<EpubTocItem> {
    let mut reader = Reader::from_str(html);
    reader.config_mut().trim_text(false);
    let mut buf = Vec::new();
    let mut in_nav = false;
    let mut stack: Vec<Vec<EpubTocItem>> = vec![Vec::new()];
    let mut in_anchor = false;
    let mut anchor_href = String::new();
    let mut anchor_text = String::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let name = e.local_name();
                if name.as_ref() == b"nav" {
                    in_nav = true;
                } else if in_nav && (name.as_ref() == b"ol" || name.as_ref() == b"ul") {
                    if stack.last().map(|v| !v.is_empty()).unwrap_or(false) {
                        stack.push(Vec::new());
                    }
                } else if in_nav && name.as_ref() == b"a" {
                    in_anchor = true;
                    anchor_href.clear();
                    anchor_text.clear();
                    for attr in e.attributes().flatten() {
                        if attr.key.as_ref() == b"href" {
                            anchor_href = String::from_utf8_lossy(&attr.value).into_owned();
                        }
                    }
                }
            }
            Ok(Event::Text(t)) if in_anchor => {
                if let Ok(s) = t.unescape() {
                    anchor_text.push_str(&s);
                }
            }
            Ok(Event::End(e)) => {
                let name = e.local_name();
                if name.as_ref() == b"nav" && in_nav {
                    break;
                } else if in_nav && name.as_ref() == b"a" && in_anchor {
                    in_anchor = false;
                    let (path_part, fragment) = split_href_fragment(&anchor_href);
                    let full_href = resolve_zip_path(nav_dir, &path_part);
                    if let Some(&idx) = href_to_spine.get(&full_href.to_ascii_lowercase()) {
                        let clean_title = anchor_text.split_whitespace().collect::<Vec<_>>().join(" ");
                        if let Some(current) = stack.last_mut() {
                            current.push(EpubTocItem {
                                title: if clean_title.is_empty() { full_href.clone() } else { clean_title },
                                href: full_href,
                                fragment,
                                chapter_index: idx,
                                children: Vec::new(),
                            });
                        }
                    }
                } else if in_nav && (name.as_ref() == b"ol" || name.as_ref() == b"ul") {
                    if stack.len() > 1 {
                        let children = stack.pop().unwrap_or_default();
                        if let Some(parent_list) = stack.last_mut() {
                            if let Some(last_parent) = parent_list.last_mut() {
                                last_parent.children.extend(children);
                            }
                        }
                    }
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    stack.into_iter().next().unwrap_or_default()
}

fn parse_ncx_toc(xml: &str, ncx_dir: &str, href_to_spine: &HashMap<String, usize>) -> Vec<EpubTocItem> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut stack: Vec<(String, String, Vec<EpubTocItem>)> = Vec::new();
    let mut root_items: Vec<EpubTocItem> = Vec::new();
    let mut in_text = false;

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => match e.local_name().as_ref() {
                b"navPoint" => stack.push((String::new(), String::new(), Vec::new())),
                b"text" if !stack.is_empty() => in_text = true,
                b"content" if !stack.is_empty() => {
                    for attr in e.attributes().flatten() {
                        if attr.key.as_ref() == b"src" {
                            if let Some(top) = stack.last_mut() {
                                top.1 = String::from_utf8_lossy(&attr.value).into_owned();
                            }
                        }
                    }
                }
                _ => {}
            },
            Ok(Event::Empty(e)) if e.local_name().as_ref() == b"content" && !stack.is_empty() => {
                for attr in e.attributes().flatten() {
                    if attr.key.as_ref() == b"src" {
                        if let Some(top) = stack.last_mut() {
                            top.1 = String::from_utf8_lossy(&attr.value).into_owned();
                        }
                    }
                }
            }
            Ok(Event::Text(t)) if in_text => {
                if let (Ok(s), Some(top)) = (t.unescape(), stack.last_mut()) {
                    if top.0.is_empty() {
                        top.0 = s.into_owned();
                    }
                }
            }
            Ok(Event::End(e)) => match e.local_name().as_ref() {
                b"text" => in_text = false,
                b"navPoint" => {
                    if let Some((label, src, children)) = stack.pop() {
                        let (path_part, fragment) = split_href_fragment(&src);
                        let full_href = resolve_zip_path(ncx_dir, &path_part);
                        let chapter_index = href_to_spine.get(&full_href.to_ascii_lowercase()).copied().unwrap_or(0);
                        let item = EpubTocItem {
                            title: if label.is_empty() { "Section".to_string() } else { label },
                            href: full_href,
                            fragment,
                            chapter_index,
                            children,
                        };
                        if let Some(parent) = stack.last_mut() {
                            parent.2.push(item);
                        } else {
                            root_items.push(item);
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
    root_items
}

fn extract_body(raw_html: &str) -> String {
    let lower = raw_html.to_ascii_lowercase();
    if let Some(start) = lower.find("<body") {
        if let Some(gt) = lower[start..].find('>') {
            let body_start = start + gt + 1;
            if let Some(end) = lower[body_start..].rfind("</body>") {
                return raw_html[body_start..body_start + end].to_string();
            }
            return raw_html[body_start..].to_string();
        }
    }
    raw_html.to_string()
}

fn strip_tag_block(html: &str, tag: &str) -> String {
    let open = format!("<{}", tag);
    let close = format!("</{}>", tag);
    let mut out = String::with_capacity(html.len());
    let mut rest = html;
    loop {
        let lower = rest.to_ascii_lowercase();
        if let Some(start) = lower.find(&open) {
            out.push_str(&rest[..start]);
            if let Some(end) = lower[start..].find(&close) {
                rest = &rest[start + end + close.len()..];
            } else {
                break;
            }
        } else {
            out.push_str(rest);
            break;
        }
    }
    out
}

fn sanitize_html(html: &str) -> String {
    let mut s = strip_tag_block(html, "script");
    s = strip_tag_block(&s, "style");
    s = strip_tag_block(&s, "iframe");
    s = strip_tag_block(&s, "object");
    s = strip_tag_block(&s, "embed");
    s.replace("javascript:", "#")
}

fn mark_lazy_assets(html: &str, chapter_dir: &str, asset_cache: &HashMap<String, String>) -> String {
    let mut out = String::with_capacity(html.len());
    let mut rest = html;
    while let Some(pos) = rest.to_ascii_lowercase().find("<img") {
        out.push_str(&rest[..pos]);
        let after_img = &rest[pos..];
        if let Some(gt) = after_img.find('>') {
            let tag = &after_img[..gt + 1];
            let replaced = rewrite_img_tag(tag, chapter_dir, asset_cache);
            out.push_str(&replaced);
            rest = &after_img[gt + 1..];
        } else {
            out.push_str(after_img);
            rest = "";
            break;
        }
    }
    out.push_str(rest);
    out
}

fn rewrite_img_tag(tag: &str, chapter_dir: &str, asset_cache: &HashMap<String, String>) -> String {
    let lower = tag.to_ascii_lowercase();
    for pat in ["src=\"", "src='"] {
        if let Some(idx) = lower.find(pat) {
            let quote = pat.chars().last().unwrap_or('"');
            let val_start = idx + pat.len();
            if let Some(end_rel) = tag[val_start..].find(quote) {
                let src = &tag[val_start..val_start + end_rel];
                if src.starts_with("data:") || src.starts_with("http://") || src.starts_with("https://") {
                    return tag.to_string();
                }
                let asset_path = resolve_zip_path(chapter_dir, src);
                if let Some(cached) = asset_cache.get(&asset_path) {
                    return format!("{}{}{}{}", &tag[..val_start], cached, quote, &tag[val_start + end_rel + 1..]);
                }
                return format!(
                    "{}data-epub-asset={}{}{}{}",
                    &tag[..idx],
                    quote,
                    asset_path,
                    quote,
                    &tag[val_start + end_rel + 1..]
                );
            }
        }
    }
    tag.to_string()
}

fn strip_tags_to_text(html: &str) -> String {
    let mut out = String::with_capacity(html.len() / 2);
    let mut in_tag = false;
    let mut prev_space = false;
    for ch in html.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => {
                in_tag = false;
                if !prev_space {
                    out.push(' ');
                    prev_space = true;
                }
            }
            _ if !in_tag => {
                if ch.is_whitespace() {
                    if !prev_space {
                        out.push(' ');
                        prev_space = true;
                    }
                } else {
                    out.push(ch);
                    prev_space = false;
                }
            }
            _ => {}
        }
    }
    out.trim().to_string()
}

fn html_to_markdown(html: &str) -> String {
    let clean = sanitize_html(html);
    let text = strip_tags_to_text(&clean);
    text.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
}
