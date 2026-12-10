import * as vscode from "vscode";
import path from "node:path";
import type { EpubBook, EpubMetadata } from "epub-core";
import {
  normalizeReaderPrefs,
  type BookmarkItem,
  type HighlightItem,
  type ReaderPrefs,
} from "../core/protocol";

export function formatNotesMarkdown(
  meta: EpubMetadata,
  bookmarks: BookmarkItem[],
  highlights: HighlightItem[],
): string {
  const lines: string[] = [
    `# ${meta.title} — Notes & Highlights`,
    `*Author:* ${meta.creator}`,
    "",
    `## Highlights (${highlights.length})`,
    "",
  ];

  if (highlights.length === 0) {
    lines.push("_No highlights saved yet._", "");
  } else {
    for (const h of highlights) {
      lines.push(`### ${h.chapterTitle} (Ch. ${h.chapter + 1})`, `> ${h.text}`);
      if (h.note) lines.push("", `**Note:** ${h.note}`);
      lines.push("");
    }
  }

  lines.push(`## Bookmarks (${bookmarks.length})`, "");
  if (bookmarks.length === 0) {
    lines.push("_No bookmarks saved yet._");
  } else {
    for (const b of bookmarks) {
      lines.push(`- **${b.label}** — ${b.chapterTitle} (${Math.round(b.scrollRatio * 100)}%)`);
    }
  }

  return lines.join("\n");
}

export async function openMarkdownSideTab(content: string): Promise<void> {
  const doc = await vscode.workspace.openTextDocument({ language: "markdown", content });
  await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
}

export async function exportChapterToEditor(book: EpubBook, chapterIndex: number): Promise<void> {
  const ch = await book.readChapter(chapterIndex, false, true);
  const content = `# ${ch.title}\n_Book: ${book.metadata.title} — ${book.metadata.creator}_\n\n${ch.markdown}\n`;
  await openMarkdownSideTab(content);
}

export async function exportBookToFile(book: EpubBook, sourceUri: vscode.Uri): Promise<void> {
  const meta = book.metadata;
  const defaultUri = vscode.Uri.file(sourceUri.fsPath.replace(/\.epub$/i, ".md"));
  const target = await vscode.window.showSaveDialog({
    defaultUri,
    filters: { Markdown: ["md"] },
    saveLabel: "Export Full Book to Markdown",
  });
  if (!target) return;

  const parts: string[] = [
    `# ${meta.title}`,
    `*Author:* ${meta.creator}  `,
    `*Language:* ${meta.language}`,
    "",
    "---",
    "",
  ];
  for (let i = 0; i < meta.chapterCount; i++) {
    const ch = await book.readChapter(i, false, true);
    if (!ch.markdown.trim()) continue;
    parts.push(`<!-- Chapter ${i + 1}: ${ch.title} -->`, "", ch.markdown, "");
  }

  await vscode.workspace.fs.writeFile(target, Buffer.from(parts.join("\n"), "utf8"));
  const doc = await vscode.workspace.openTextDocument(target);
  await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
}

export async function exportPrefsToFile(prefs: ReaderPrefs, sourceUri: vscode.Uri): Promise<void> {
  const target = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(path.join(path.dirname(sourceUri.fsPath), "epub-reader-preset.json")),
    filters: { "EPUB Reader Preset": ["json"] },
    saveLabel: "Export Reading Preset",
  });
  if (!target) return;

  await vscode.workspace.fs.writeFile(target, Buffer.from(JSON.stringify(prefs, null, 2), "utf8"));
  void vscode.window.showInformationMessage("Reading preset exported.");
}

export async function importPrefsFromFile(): Promise<ReaderPrefs | null> {
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    filters: { "EPUB Reader Preset": ["json"] },
    openLabel: "Import Reading Preset",
  });
  if (!picked || !picked[0]) return null;

  const raw = await vscode.workspace.fs.readFile(picked[0]);
  const parsed = JSON.parse(Buffer.from(raw).toString("utf8")) as Partial<ReaderPrefs>;
  return normalizeReaderPrefs(parsed, true);
}
