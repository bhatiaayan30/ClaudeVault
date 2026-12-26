// Articulated by Ayan Bhatia

import { strToU8, zipSync } from 'fflate';
import { DEFAULT_FILENAME_TEMPLATE, renderFilename } from '../filename';
import { EXPORTERS, type ExportFormat } from '../exporters/registry';
import { renderNotionCsv, renderNotionPage, notionFileName, type NotionRow } from '../exporters/notion';
import { renderObsidianIndex, renderObsidianNote, type RelatedNote } from '../exporters/obsidian';
import { renderRagJsonl, type RagOptions } from '../exporters/rag';
import { toTag, topicsFor } from '../exporters/topics';
import type { Conversation } from '../types';

/** Every bulk format: the single-conversation formats (except PDF, which needs the print dialog) plus Notion's import bundle. */
export type PackageFormat = Exclude<ExportFormat, 'pdf'> | 'notion';
export const PACKAGE_FORMATS: Array<{ id: PackageFormat; label: string; hint: string }> = [
  { id: 'md', label: 'Markdown', hint: 'One .md per conversation' },
  { id: 'obsidian', label: 'Obsidian vault', hint: 'Notes with properties, tags, related-note links and an index' },
  { id: 'notion', label: 'Notion import', hint: 'Markdown pages plus a CSV database (Import > Markdown & CSV)' },
  { id: 'rag', label: 'RAG chunks (JSONL)', hint: 'Embedding-ready chunks of every message' },
  { id: 'context', label: 'Context prompts', hint: 'Paste-ready prompts for other AIs' },
  { id: 'json', label: 'JSON', hint: 'Full structured data' },
  { id: 'html', label: 'HTML', hint: 'Standalone, styled pages' },
  { id: 'docx', label: 'DOCX', hint: 'Word documents' },
  { id: 'txt', label: 'TXT', hint: 'Plain text' },
  { id: 'csv', label: 'CSV', hint: 'One row per message' },
];

export interface PackageFile {
  path: string;
  data: string | Uint8Array;
}

export interface PackageOptions {
  /** Filename template, e.g. "{date}_{title}_{model}". */
  template?: string;
  handoff?: boolean;
  now?: Date;
  rag?: RagOptions;
  /** Marks this as one part of a split export, e.g. { index: 2, total: 3 }. */
  part?: { index: number; total: number };
}

export interface BuiltPackage {
  /** Top-level folder inside the ZIP. */
  folder: string;
  files: PackageFile[];
}

const FIXED_MTIME = new Date('2026-01-01T00:00:00Z'); // identical input gives an identical ZIP

function unique(name: string, used: Set<string>): string {
  const dot = name.lastIndexOf('.');
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  let out = name;
  for (let n = 2; used.has(out.toLowerCase()); n++) out = `${stem}-${n}${ext}`;
  used.add(out.toLowerCase());
  return out;
}

const month = (c: Conversation): string => (c.createdAt ?? c.exportedAt).slice(0, 7);

/** Related notes: conversations that share at least two topics, strongest first. */
function relatedFor(i: number, topics: string[][], names: string[], convs: Conversation[]): RelatedNote[] {
  const mine = new Set(topics[i]);
  return topics
    .map((t, j) => ({ j, shared: t.filter((w) => mine.has(w)) }))
    .filter((x) => x.j !== i && x.shared.length >= 2)
    .sort((a, b) => b.shared.length - a.shared.length || names[a.j].localeCompare(names[b.j]))
    .slice(0, 5)
    .map((x) => ({ name: names[x.j], title: convs[x.j].title, shared: x.shared }));
}

/** Rough bytes each output format makes out of the same text (HTML and JSON are wordier, DOCX is zipped XML). */
const SIZE_FACTOR: Partial<Record<PackageFormat, number>> = { html: 1.7, json: 1.6, docx: 1.4, rag: 2.2, csv: 1.1 };

/**
 * Split a big export into parts that each stay under `maxBytes` (estimated), so one ZIP never has to hold hundreds of
 * megabytes in memory. Order is preserved; a single huge conversation gets a part of its own.
 */
export function planParts(convs: Conversation[], format: PackageFormat, maxBytes = 100 * 1024 * 1024): Conversation[][] {
  const factor = SIZE_FACTOR[format] ?? 1.15;
  const size = (c: Conversation): number => Math.ceil(c.messages.reduce((n, m) => n + m.markdown.length, 0) * factor) + 2048;
  const parts: Conversation[][] = [];
  let cur: Conversation[] = [];
  let used = 0;
  for (const c of convs) {
    const s = size(c);
    if (cur.length && used + s > maxBytes) { parts.push(cur); cur = []; used = 0; }
    cur.push(c);
    used += s;
  }
  if (cur.length) parts.push(cur);
  return parts;
}

export async function buildPackage(convs: Conversation[], format: PackageFormat, opts: PackageOptions = {}): Promise<BuiltPackage> {
  const now = opts.now ?? new Date();
  const template = opts.template ?? DEFAULT_FILENAME_TEMPLATE;
  const date = now.toISOString().slice(0, 10);
  const folder = `claude-export-${format}-${date}${opts.part && opts.part.total > 1 ? `-part-${opts.part.index}-of-${opts.part.total}` : ''}`;
  const used = new Set<string>();
  const files: PackageFile[] = [];
  const manifest = (extra: Record<string, unknown>, items: Array<{ c: Conversation; file?: string }>): string =>
    JSON.stringify({ tool: 'claude-chat-exporter', format, exportedAt: now.toISOString(), count: convs.length, ...extra, conversations: items.map(({ c, file }) => ({ id: c.id, title: c.title, file, messages: c.messages.length, createdAt: c.createdAt, updatedAt: c.updatedAt })) }, null, 2) + '\n';

  if (format === 'obsidian') {
    const topics = topicsFor(convs, 8);
    const names = convs.map((c) => unique(renderFilename('{date}_{title}', c, 'md'), used).replace(/\.md$/, ''));
    convs.forEach((c, i) => files.push({ path: `Claude Archive/${names[i]}.md`, data: renderObsidianNote(c, { topics: topics[i], related: relatedFor(i, topics, names, convs) }) }));
    files.push({ path: 'Claude Archive/Claude Index.md', data: renderObsidianIndex(convs.map((c, i) => ({ name: names[i], conv: c, topics: topics[i] })), now.toISOString()) });
    files.push({ path: 'manifest.json', data: manifest({}, convs.map((c, i) => ({ c, file: `Claude Archive/${names[i]}.md` }))) });
  } else if (format === 'notion') {
    const topics = topicsFor(convs, 5);
    const rows: NotionRow[] = [];
    convs.forEach((c, i) => {
      const name = unique(notionFileName(c.title) + '.md', used).replace(/\.md$/, '');
      rows.push({ name, conv: c, tags: ['claude', ...topics[i].map(toTag)] });
      files.push({ path: `Claude Conversations/${name}.md`, data: renderNotionPage(c) });
    });
    files.push({ path: 'Claude Conversations.csv', data: renderNotionCsv(rows) });
    files.push({ path: 'README.txt', data: 'Import into Notion:\n1. Notion > Settings > Import (or "+ New page" > Import).\n2. Choose "Markdown & CSV".\n3. Select this ZIP file.\n\nThe CSV becomes a database (date, model, message count, tags, link back to Claude); each row\'s page holds the conversation.\n' });
    files.push({ path: 'manifest.json', data: manifest({}, rows.map((r) => ({ c: r.conv, file: `Claude Conversations/${r.name}.md` }))) });
  } else if (format === 'rag') {
    files.push({ path: 'chunks.jsonl', data: renderRagJsonl(convs, opts.rag) });
    files.push({ path: 'manifest.json', data: manifest({ chunking: { targetTokens: opts.rag?.targetTokens ?? 350, maxTokens: opts.rag?.maxTokens ?? 500, overlapTokens: opts.rag?.overlapTokens ?? 40, contextPrefix: opts.rag?.contextPrefix ?? true }, fields: ['id', 'conversation_id', 'title', 'role', 'message_index', 'chunk_index', 'chunk_count', 'created_at', 'model', 'source', 'tokens', 'has_code', 'text', 'embed_text'] }, convs.map((c) => ({ c, file: 'chunks.jsonl' }))) });
  } else {
    const ex = EXPORTERS.find((e) => e.id === format);
    if (!ex) throw new Error(`Unknown format: ${format}`);
    const items: Array<{ c: Conversation; file: string }> = [];
    for (const c of convs) {
      const file = unique(renderFilename(template, c, ex.extension, ex.suffix), used);
      const data = format === 'docx' ? await (await import('../exporters/docx')).renderDocx(c) : ex.render!(c, { handoff: opts.handoff });
      files.push({ path: file, data });
      items.push({ c, file });
    }
    const idx = ['# Claude export', '', `${convs.length} conversations as ${ex.label}, exported ${date}.`, ''];
    for (const m of [...new Set(convs.map(month))].sort().reverse()) {
      idx.push(`## ${m}`, '');
      for (const { c, file } of items.filter((x) => month(x.c) === m)) idx.push(`- [${c.title.replace(/[[\]]/g, ' ')}](${encodeURI(file)}) · ${c.messages.length} messages`);
      idx.push('');
    }
    files.push({ path: 'INDEX.md', data: idx.join('\n') });
    files.push({ path: 'manifest.json', data: manifest({}, items) });
  }
  return { folder, files };
}

/** One ZIP, everything under a single top-level folder. Deterministic for identical input. */
export function zipPackage(pkg: BuiltPackage): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const f of [...pkg.files].sort((a, b) => a.path.localeCompare(b.path))) entries[`${pkg.folder}/${f.path}`] = typeof f.data === 'string' ? strToU8(f.data) : f.data;
  return zipSync(entries, { level: 6, mtime: FIXED_MTIME });
}
