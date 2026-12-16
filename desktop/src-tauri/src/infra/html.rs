use regex::Regex;
use std::sync::OnceLock;

pub fn get_image_mime_type(asset_path: &str) -> &'static str {
    let ext = asset_path.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "png" => "image/png",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "gif" => "image/gif",
        "avif" => "image/avif",
        _ => "image/jpeg",
    }
}

pub fn sanitize_chapter_html(html: &str) -> String {
    static RE_SCRIPT: OnceLock<Regex> = OnceLock::new();
    static RE_STYLE: OnceLock<Regex> = OnceLock::new();
    static RE_DANGEROUS: OnceLock<Regex> = OnceLock::new();
    static RE_HANDLERS: OnceLock<Regex> = OnceLock::new();
    static RE_JS_URL: OnceLock<Regex> = OnceLock::new();

    let re_script = RE_SCRIPT.get_or_init(|| Regex::new(r"(?is)<script\b.*?(?:</script>|/>)").unwrap());
    let re_style = RE_STYLE.get_or_init(|| Regex::new(r"(?is)<style\b.*?(?:</style>|/>)").unwrap());
    let re_dangerous = RE_DANGEROUS.get_or_init(|| {
        Regex::new(r"(?is)<(?:iframe|object|embed|applet|base|meta|link|foreignObject|form)\b.*?(?:</(?:iframe|object|embed|applet|base|meta|link|foreignObject|form)>|/>)").unwrap()
    });
    let re_handlers = RE_HANDLERS.get_or_init(|| {
        Regex::new(r#"(?i)\s(?:on\w+|formaction)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)"#).unwrap()
    });
    let re_js_url = RE_JS_URL.get_or_init(|| {
        Regex::new(r#"(?i)(\b(?:href|src|xlink:href)\s*=\s*["'])\s*(?:javascript:|vbscript:|data:text/html)[^"']*(["'])"#).unwrap()
    });

    let s1 = re_script.replace_all(html, "");
    let s2 = re_style.replace_all(&s1, "");
    let s3 = re_dangerous.replace_all(&s2, "");
    let s4 = re_handlers.replace_all(&s3, "");
    re_js_url.replace_all(&s4, "$1#$2").into_owned()
}

pub fn count_words(html: &str) -> usize {
    let mut count = 0usize;
    let mut in_tag = false;
    let mut in_word = false;
    for b in html.bytes() {
        match b {
            b'<' => {
                in_tag = true;
                in_word = false;
            }
            b'>' => in_tag = false,
            _ if in_tag => {}
            b' ' | b'\n' | b'\r' | b'\t' => in_word = false,
            _ if !in_word => {
                in_word = true;
                count += 1;
            }
            _ => {}
        }
    }
    count
}

fn decode_entities(text: &str) -> String {
    text.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
}

pub fn strip_html_to_text(html: &str) -> String {
    static RE_SCRIPT: OnceLock<Regex> = OnceLock::new();
    static RE_STYLE: OnceLock<Regex> = OnceLock::new();
    static RE_TAGS: OnceLock<Regex> = OnceLock::new();
    static RE_WS: OnceLock<Regex> = OnceLock::new();

    let s1 = RE_SCRIPT.get_or_init(|| Regex::new(r"(?is)<script\b.*?</script>").unwrap()).replace_all(html, " ");
    let s2 = RE_STYLE.get_or_init(|| Regex::new(r"(?is)<style\b.*?</style>").unwrap()).replace_all(&s1, " ");
    let s3 = RE_TAGS.get_or_init(|| Regex::new(r"<[^>]+>").unwrap()).replace_all(&s2, " ");
    let decoded = decode_entities(&s3);
    RE_WS.get_or_init(|| Regex::new(r"\s+").unwrap()).replace_all(&decoded, " ").trim().to_owned()
}

pub fn html_to_markdown(html: &str) -> String {
    static RE_STRIP: OnceLock<Regex> = OnceLock::new();
    static RE_H: OnceLock<Regex> = OnceLock::new();
    static RE_BQ: OnceLock<Regex> = OnceLock::new();
    static RE_LI: OnceLock<Regex> = OnceLock::new();
    static RE_BR: OnceLock<Regex> = OnceLock::new();
    static RE_BLK: OnceLock<Regex> = OnceLock::new();
    static RE_STRONG: OnceLock<Regex> = OnceLock::new();
    static RE_EM: OnceLock<Regex> = OnceLock::new();
    static RE_CODE: OnceLock<Regex> = OnceLock::new();
    static RE_A: OnceLock<Regex> = OnceLock::new();
    static RE_TAGS: OnceLock<Regex> = OnceLock::new();
    static RE_NL: OnceLock<Regex> = OnceLock::new();

    let s0 = RE_STRIP
        .get_or_init(|| Regex::new(r"(?is)<(?:script|style|head)\b.*?</(?:script|style|head)>").unwrap())
        .replace_all(html, "");
    let s1 = RE_H
        .get_or_init(|| Regex::new(r"(?is)<h([1-6])[^>]*>(.*?)</h[1-6]>").unwrap())
        .replace_all(&s0, |caps: &regex::Captures| {
            let lvl = caps[1].parse::<usize>().unwrap_or(1);
            format!("\n{} {}\n\n", "#".repeat(lvl), &caps[2])
        });
    let s2 = RE_BQ.get_or_init(|| Regex::new(r"(?is)<blockquote[^>]*>(.*?)</blockquote>").unwrap()).replace_all(&s1, "\n> $1\n\n");
    let s3 = RE_LI.get_or_init(|| Regex::new(r"(?is)<li[^>]*>(.*?)</li>").unwrap()).replace_all(&s2, "- $1\n");
    let s4 = RE_BR.get_or_init(|| Regex::new(r"(?i)<br\s*/?>").unwrap()).replace_all(&s3, "\n");
    let s5 = RE_BLK.get_or_init(|| Regex::new(r"(?i)</(p|div|section|article|tr)>").unwrap()).replace_all(&s4, "\n\n");
    let s6 = RE_STRONG.get_or_init(|| Regex::new(r"(?is)<(?:strong|b)[^>]*>(.*?)</(?:strong|b)>").unwrap()).replace_all(&s5, "**$1**");
    let s7 = RE_EM.get_or_init(|| Regex::new(r"(?is)<(?:em|i)[^>]*>(.*?)</(?:em|i)>").unwrap()).replace_all(&s6, "*$1*");
    let s8 = RE_CODE.get_or_init(|| Regex::new(r"(?is)<code[^>]*>(.*?)</code>").unwrap()).replace_all(&s7, "`$1`");
    let s9 = RE_A.get_or_init(|| Regex::new(r#"(?is)<a[^>]*href=["']([^"']+)["'][^>]*>(.*?)</a>"#).unwrap()).replace_all(&s8, "[$2]($1)");
    let s10 = RE_TAGS.get_or_init(|| Regex::new(r"<[^>]+>").unwrap()).replace_all(&s9, "");
    let decoded = decode_entities(&s10);
    RE_NL.get_or_init(|| Regex::new(r"\n{3,}").unwrap()).replace_all(&decoded, "\n\n").trim().to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_dangerous_html() {
        let dirty = r#"<script>alert(1)</script><p onclick="steal()">Hello <a href="javascript:alert(2)">x</a></p>"#;
        let clean = sanitize_chapter_html(dirty);
        assert!(!clean.contains("<script"));
        assert!(!clean.contains("onclick="));
        assert!(!clean.contains("javascript:"));
        assert!(clean.contains("Hello"));
    }

    #[test]
    fn converts_html_to_markdown() {
        let md = html_to_markdown(r#"<h1>Title</h1><p>Hello <strong>World</strong></p>"#);
        assert!(md.contains("# Title"));
        assert!(md.contains("**World**"));
    }
}
