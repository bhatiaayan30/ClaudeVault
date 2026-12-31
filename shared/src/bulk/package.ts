// Articulated by Ayan Bhatia

import { strToU8, zipSync } from 'fflate';
import { DEFAULT_FILENAME_TEMPLATE, renderFilename } from '../filename';
import { EXPORTERS, PACKAGE_FORMATS, type PackageFormat } from '../exporters/registry';
import { renderNotionCsv, renderNotionPage, notionFileName, type NotionRow } from '../exporters/notion';
import { renderObsidianIndex, renderObsidianNote, type RelatedNote } from '../exporters/obsidian';
import { renderRagJsonl, type RagOptions } from '../exporters/rag';
import { toTag, topicsFor } from '../exporters/topics';
import type { Conversation } from '../types';

export { PACKAGE_FORMATS, type PackageFormat };

export interface PackageFile {
  path: string;
  data: string | Uint8Array;
}

export interface PackageProgress {
  done: number;
  total: number;
  phase: 'rendering' | 'zipping';
}

export interface AssetFetchResult {
  ok: true;
  data: Uint8Array;
  mimeType: string;
}

export interface PackageOptions {
  /** Host-provided PDF renderer for bulk exports. */
  renderPdf?: (c: Conversation) => Promise<Uint8Array>;
  /** Opt-in same-origin binary attachment fetcher (strictly capped at 10 MB/file, 50 MB/ZIP). */
  fetchAsset?: (url: string) => Promise<AssetFetchResult | { ok: false; reason: string }>;
  /** Filename template, e.g. "{date}_{title}_{model}". */
  template?: string;
  handoff?: boolean;
  now?: Date;
  rag?: RagOptions;
  /** Marks this as one part of a split export, e.g. { index: 2, total: 3 }. */
  part?: { index: number; total: number };
  onProgress?: (p: PackageProgress) => void;
  signal?: AbortSignal;
}

interface ManifestAttachment {
  conversationId?: string;
  name: string;
  status: 'inline' | 'bundled' | 'unavailable';
  path?: string;
  mimeType?: string;
  reason?: string;
}

const MAX_ASSET_BYTES = 10 * 1024 * 1024;
const MAX_BUNDLE_ASSETS_BYTES = 50 * 1024 * 1024;

function safeAssetName(name: string): string {
  // oxlint-disable-next-line no-control-regex -- intentional: strip path/control chars from ZIP entry names
  const base = name.split(/[/\\]/).pop()?.replace(/[\u0000-\u001f<>:"|?*]/g, '-').trim() || 'file';
  return base === '.' || base === '..' ? 'file' : base.slice(0, 100);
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

/** Build an inverted index once so computing related Obsidian notes avoids O(N^2) scans. */
function buildTopicIndex(topics: string[][]): Map<string, number[]> {
  const index = new Map<string, number[]>();
  topics.forEach((list, i) => {
    for (const w of new Set(list)) {
      const bucket = index.get(w);
      if (bucket) bucket.push(i);
      else index.set(w, [i]);
    }
  });
  return index;
}

/** Related notes: conversations that share at least two topics, strongest first. */
function relatedFor(i: number, topics: string[][], topicIndex: Map<string, number[]>, names: string[], convs: Conversation[]): RelatedNote[] {
  const sharedByNote = new Map<number, string[]>();
  for (const w of new Set(topics[i])) {
    for (const j of topicIndex.get(w) ?? []) {
      if (j === i) continue;
      const list = sharedByNote.get(j);
      if (list) list.push(w);
      else sharedByNote.set(j, [w]);
    }
  }
  return [...sharedByNote.entries()]
    .filter(([, shared]) => shared.length >= 2)
    .sort((a, b) => b[1].length - a[1].length || names[a[0]].localeCompare(names[b[0]]))
    .slice(0, 5)
    .map(([j, shared]) => ({ name: names[j], title: convs[j].title, shared }));
}

/** Rough bytes each output format makes out of the same text (HTML and JSON are wordier, DOCX is zipped XML). */
const SIZE_FACTOR: Partial<Record<PackageFormat, number>> = { html: 1.7, json: 1.6, docx: 1.4, rtf: 1.6, tex: 1.4, rag: 2.2, csv: 1.1 };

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
  // Reserve the index in the same directory as the generated notes.
  const used = new Set(format === 'obsidian' ? ['claude index.md'] : ['manifest.json', 'index.md']);
  const files: PackageFile[] = [];
  const manifestAttachments: ManifestAttachment[] = [];

  if (opts.fetchAsset) {
    let totalAssetBytes = 0;
    const usedAssetPaths = new Set<string>();
    for (const c of convs) {
      const slug = (c.id ?? 'conv').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'conv';
      for (const m of c.messages) {
        for (const a of m.attachments ?? []) {
          if (a.status === 'inline') {
            manifestAttachments.push({ conversationId: c.id, name: a.name, status: 'inline', mimeType: a.mimeType });
            continue;
          }
          if (!a.sourceUrl) {
            manifestAttachments.push({ conversationId: c.id, name: a.name, status: 'unavailable', mimeType: a.mimeType, reason: a.reason ?? 'No URL exposed.' });
            continue;
          }
          if (totalAssetBytes >= MAX_BUNDLE_ASSETS_BYTES) {
            manifestAttachments.push({ conversationId: c.id, name: a.name, status: 'unavailable', mimeType: a.mimeType, reason: 'Export attachment cap (50 MB) reached.' });
            continue;
          }
          const fetched = await opts.fetchAsset(a.sourceUrl);
          if (!fetched.ok) {
            manifestAttachments.push({ conversationId: c.id, name: a.name, status: 'unavailable', mimeType: a.mimeType, reason: fetched.reason });
            continue;
          }
          if (fetched.data.byteLength > MAX_ASSET_BYTES || totalAssetBytes + fetched.data.byteLength > MAX_BUNDLE_ASSETS_BYTES) {
            manifestAttachments.push({ conversationId: c.id, name: a.name, status: 'unavailable', mimeType: fetched.mimeType, reason: 'Attachment exceeds size cap.' });
            continue;
          }
          const rel = unique(`attachments/${slug}/${safeAssetName(a.name)}`, usedAssetPaths);
          totalAssetBytes += fetched.data.byteLength;
          files.push({ path: rel, data: fetched.data });
          manifestAttachments.push({ conversationId: c.id, name: a.name, status: 'bundled', path: rel, mimeType: fetched.mimeType });
        }
      }
    }
  }

  const manifest = (extra: Record<string, unknown>, items: Array<{ c: Conversation; file?: string }>): string =>
    JSON.stringify({
      tool: 'claude-vault',
      format,
      exportedAt: now.toISOString(),
      count: convs.length,
      ...extra,
      ...(manifestAttachments.length ? { attachments: manifestAttachments } : {}),
      conversations: items.map(({ c, file }) => ({ id: c.id, title: c.title, file, messages: c.messages.length, createdAt: c.createdAt, updatedAt: c.updatedAt })),
    }, null, 2) + '\n';

  if (format === 'obsidian') {
    const topics = topicsFor(convs, 8);
    const topicIndex = buildTopicIndex(topics);
    const obsTemplate = opts.template && opts.template !== DEFAULT_FILENAME_TEMPLATE ? opts.template : '{date}_{title}';
    const names = convs.map((c) => unique(renderFilename(obsTemplate, c, 'md'), used).replace(/\.md$/, ''));
    for (let i = 0; i < convs.length; i++) {
      if (opts.signal?.aborted) throw new Error('Packaging cancelled.');
      files.push({ path: `Claude Archive/${names[i]}.md`, data: renderObsidianNote(convs[i], { topics: topics[i], related: relatedFor(i, topics, topicIndex, names, convs) }) });
      opts.onProgress?.({ done: i + 1, total: convs.length, phase: 'rendering' });
    }
    files.push({ path: 'Claude Archive/Claude Index.md', data: renderObsidianIndex(convs.map((c, i) => ({ name: names[i], conv: c, topics: topics[i] })), now.toISOString()) });
    files.push({ path: 'manifest.json', data: manifest({}, convs.map((c, i) => ({ c, file: `Claude Archive/${names[i]}.md` }))) });
  } else if (format === 'notion') {
    const topics = topicsFor(convs, 5);
    const rows: NotionRow[] = [];
    for (let i = 0; i < convs.length; i++) {
      if (opts.signal?.aborted) throw new Error('Packaging cancelled.');
      const c = convs[i];
      const name = unique(notionFileName(c.title) + '.md', used).replace(/\.md$/, '');
      rows.push({ name, conv: c, tags: ['claude', ...topics[i].map(toTag)] });
      files.push({ path: `Claude Conversations/${name}.md`, data: renderNotionPage(c) });
      opts.onProgress?.({ done: i + 1, total: convs.length, phase: 'rendering' });
    }
    files.push({ path: 'Claude Conversations.csv', data: renderNotionCsv(rows) });
    files.push({ path: 'README.txt', data: 'Import into Notion:\n1. Notion > Settings > Import (or "+ New page" > Import).\n2. Choose "Markdown & CSV".\n3. Select this ZIP file.\n\nThe CSV becomes a database (date, model, message count, tags, link back to Claude); each row\'s page holds the conversation.\n' });
    files.push({ path: 'manifest.json', data: manifest({}, rows.map((r) => ({ c: r.conv, file: `Claude Conversations/${r.name}.md` }))) });
  } else if (format === 'rag') {
    files.push({ path: 'chunks.jsonl', data: renderRagJsonl(convs, opts.rag) });
    opts.onProgress?.({ done: convs.length, total: convs.length, phase: 'rendering' });
    files.push({ path: 'manifest.json', data: manifest({ chunking: { targetTokens: opts.rag?.targetTokens ?? 350, maxTokens: opts.rag?.maxTokens ?? 500, overlapTokens: opts.rag?.overlapTokens ?? 40, contextPrefix: opts.rag?.contextPrefix ?? true }, fields: ['id', 'conversation_id', 'title', 'role', 'message_index', 'chunk_index', 'chunk_count', 'created_at', 'model', 'source', 'tokens', 'has_code', 'text', 'embed_text'] }, convs.map((c) => ({ c, file: 'chunks.jsonl' }))) });
  } else {
    const ex = EXPORTERS.find((e) => e.id === format);
    if (!ex) throw new Error(`Unknown format: ${format}`);
    const items: Array<{ c: Conversation; file: string }> = [];
    for (let i = 0; i < convs.length; i++) {
      if (opts.signal?.aborted) throw new Error('Packaging cancelled.');
      const c = convs[i];
      const file = unique(renderFilename(template, c, ex.extension, ex.suffix), used);
      let data: string | Uint8Array;
      if (format === 'pdf') {
        if (!opts.renderPdf) throw new Error('A PDF renderer is required for bulk PDF exports.');
        data = await opts.renderPdf(c);
      } else if (format === 'docx') {
        data = await (await import('../exporters/docx')).renderDocx(c);
      } else {
        data = ex.render!(c, { handoff: opts.handoff });
      }
      files.push({ path: file, data });
      items.push({ c, file });
      opts.onProgress?.({ done: i + 1, total: convs.length, phase: 'rendering' });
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
  opts.onProgress?.({ done: convs.length, total: convs.length, phase: 'zipping' });
  return { folder, files };
}

/** One ZIP, everything under a single top-level folder. Deterministic for identical input. */
export function zipPackage(pkg: BuiltPackage): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  const paths = new Set<string>();
  for (const f of [...pkg.files].sort((a, b) => a.path.localeCompare(b.path))) {
    const key = f.path.toLowerCase();
    if (paths.has(key)) throw new Error(`Duplicate archive path: ${f.path}`);
    paths.add(key);
    entries[`${pkg.folder}/${f.path}`] = typeof f.data === 'string' ? strToU8(f.data) : f.data;
  }
  return zipSync(entries, { level: 6, mtime: FIXED_MTIME });
}
