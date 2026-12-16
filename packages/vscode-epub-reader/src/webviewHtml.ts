import crypto from "node:crypto";
import { ICONS } from "./icons";
import { WEBVIEW_STYLES } from "./webview/styles";
import { WEBVIEW_MARKUP } from "./webview/markup";
import { WEBVIEW_SCRIPT } from "./webview/clientScript";

const ICON_TOKENS: ReadonlyArray<readonly [string, string]> = [
  ["__ICON_SIDEBAR__", ICONS.sidebar],
  ["__ICON_FOCUS__", ICONS.focus],
  ["__ICON_FOCUS_EXIT__", ICONS.focusExit],
  ["__ICON_NEXT__", ICONS.next],
  ["__ICON_BOOKMARK__", ICONS.bookmark],
  ["__ICON_EXPORT__", ICONS.exportMd],
  ["__ICON_FONT__", ICONS.font],
  ["__ICON_HELP__", ICONS.help],
  ["__ICON_FILE__", ICONS.fileText],
  ["__ICON_BOOK__", ICONS.book],
  ["__ICON_NOTES__", ICONS.notes],
  ["__ICON_TOC__", ICONS.toc],
  ["__ICON_CHEVRON_DOWN__", ICONS.chevronDown],
  ["__ICON_SEARCH__", ICONS.search],
  ["__ICON_CLOSE__", ICONS.close],
  ["__ICON_THUMBNAILS__", ICONS.thumbnails],
];

export function buildReaderHtml(nonce: string): string {
  let html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-__NONCE__';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>EPUB Reader</title>
  <style>
${WEBVIEW_STYLES.replace(/\n\s+/g, "\n")}
  </style>
</head>
<body data-theme="auto">
${WEBVIEW_MARKUP}
  <script nonce="__NONCE__">
${WEBVIEW_SCRIPT}
  </script>
</body>
</html>`;

  html = html.replaceAll("__NONCE__", nonce);
  for (const [token, svg] of ICON_TOKENS) {
    html = html.replaceAll(token, svg);
  }
  return html;
}

export function createNonce(): string {
  return crypto.randomBytes(16).toString("hex");
}
