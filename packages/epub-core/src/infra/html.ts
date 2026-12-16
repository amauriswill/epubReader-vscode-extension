import path from "node:path";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".gif": "image/gif",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".avif": "image/avif",
};

export function getImageMimeType(assetPath: string): string {
  const ext = path.posix.extname(assetPath).toLowerCase();
  return MIME_BY_EXT[ext] ?? "image/jpeg";
}

export function sanitizeChapterHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?(?:<\/script>|\/?>)/gi, "")
    .replace(/<style[\s\S]*?(?:<\/style>|\/?>)/gi, "")
    .replace(/<(iframe|object|embed|applet|base|meta|link|foreignObject|form)\b[\s\S]*?(?:<\/\1>|\/?>)/gi, "")
    .replace(/\s(?:on\w+|formaction)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(\b(?:href|src|xlink:href)\s*=\s*["'])\s*(?:javascript:|vbscript:|data:text\/html)[^"']*(["'])/gi, "$1#$2");
}

/**
 * Single-pass word counter skipping HTML tags with zero intermediate string allocations.
 */
export function countWords(html: string): number {
  let count = 0;
  let inTag = false;
  let inWord = false;
  for (let i = 0; i < html.length; i++) {
    const ch = html.charCodeAt(i);
    if (ch === 60) { // '<'
      inTag = true;
      if (inWord) inWord = false;
      continue;
    }
    if (ch === 62) { // '>'
      inTag = false;
      continue;
    }
    if (inTag) continue;
    const isSpace = ch === 32 || ch === 10 || ch === 13 || ch === 9;
    if (isSpace) {
      inWord = false;
    } else if (!inWord) {
      inWord = true;
      count++;
    }
  }
  return count;
}

const HTML_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
};

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, key) => HTML_ENTITIES[key] ?? _);
}

export function stripHtmlToText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function htmlToMarkdown(html: string): string {
  const md = html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvl, txt) => `\n${"#".repeat(Number(lvl))} ${txt}\n\n`)
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, "\n> $1\n\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|tr)>/gi, "\n\n")
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)")
    .replace(/<[^>]+>/g, "");

  return decodeHtmlEntities(md)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
