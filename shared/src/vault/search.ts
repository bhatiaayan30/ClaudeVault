// Articulated by Ayan Bhatia

import type { Conversation, Role } from '../types';
import { tokenizeForIndex, type SearchMetaRecord, type Vault } from './idb';

/**
 * Search over saved conversations, entirely local.
 *   plain words        every word must appear somewhere in the conversation (title or any message)
 *   "exact phrase"     the phrase must appear
 *   model:sonnet       model name contains
 *   from:me|claude     only look at your messages / Claude's
 *   after:2026-01-31   before:2026-12-31   by last-updated date, inclusive
 *   in:title           match only titles
 *   has:code           has:artifact
 */
export interface SearchDoc {
  id: string;
  title: string;
  titleLower: string;
  model?: string;
  createdAt?: string;
  updatedAt?: string;
  hasArtifact: boolean;
  messages: Array<{ index: number; role: Role; text: string; lower: string; hasCode: boolean }>;
}

export function toDoc(id: string, c: Conversation): SearchDoc {
  return {
    id, title: c.title, titleLower: c.title.toLowerCase(), model: c.model, createdAt: c.createdAt, updatedAt: c.updatedAt,
    hasArtifact: c.messages.some((m) => m.artifacts.length > 0),
    messages: c.messages.map((m) => ({ index: m.index, role: m.role, text: m.markdown, lower: m.markdown.toLowerCase(), hasCode: m.codeBlocks.length > 0 })),
  };
}

export interface ParsedQuery {
  terms: string[];
  phrases: string[];
  model?: string;
  from?: Role;
  after?: number;
  before?: number;
  inTitle: boolean;
  hasCode: boolean;
  hasArtifact: boolean;
}

export function parseQuery(query: string): ParsedQuery {
  const q: ParsedQuery = { terms: [], phrases: [], inTitle: false, hasCode: false, hasArtifact: false };
  const re = /"([^"]+)"|(\S+)/g;
  for (let m = re.exec(query); m; m = re.exec(query)) {
    if (m[1] !== undefined) { q.phrases.push(m[1].toLowerCase()); continue; }
    const tok = m[2];
    const f = /^(model|from|after|before|in|has):(.*)$/i.exec(tok);
    if (!f) { q.terms.push(tok.toLowerCase()); continue; }
    const key = f[1].toLowerCase();
    const val = f[2].toLowerCase();
    if (key === 'model' && val) q.model = val;
    else if (key === 'from') q.from = /^(me|you|human|user)$/.test(val) ? 'user' : /^(claude|assistant|ai)$/.test(val) ? 'assistant' : undefined;
    else if (key === 'after' || key === 'before') {
      const t = Date.parse(`${val}T${key === 'after' ? '00:00:00' : '23:59:59'}Z`);
      if (!Number.isNaN(t)) q[key] = t;
    } else if (key === 'in' && val === 'title') q.inTitle = true;
    else if (key === 'has' && val === 'code') q.hasCode = true;
    else if (key === 'has' && val === 'artifact') q.hasArtifact = true;
    else q.terms.push(tok.toLowerCase());
  }
  return q;
}

export interface Part { text: string; match: boolean }
export interface Snippet { messageIndex: number; role: Role; parts: Part[] }
export interface SearchHit { id: string; title: string; titleParts: Part[]; score: number; snippets: Snippet[]; updatedAt?: string; model?: string; messageCount: number }
export type VaultSort = 'newest' | 'oldest' | 'title' | 'messages';
export interface VaultQueryResult { hits: SearchHit[]; total: number; hasMore: boolean }

const count = (hay: string, needle: string, cap: number): number => {
  let n = 0;
  for (let i = hay.indexOf(needle); i >= 0 && n < cap; i = hay.indexOf(needle, i + needle.length)) n++;
  return n;
};

function highlight(text: string, needles: string[]): Part[] {
  const lower = text.toLowerCase();
  const marks: Array<[number, number]> = [];
  for (const n of needles) for (let i = lower.indexOf(n); i >= 0; i = lower.indexOf(n, i + n.length)) marks.push([i, i + n.length]);
  marks.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const parts: Part[] = [];
  let at = 0;
  for (const [s, e] of marks) {
    if (s < at) continue;
    if (s > at) parts.push({ text: text.slice(at, s), match: false });
    parts.push({ text: text.slice(s, e), match: true });
    at = e;
  }
  if (at < text.length) parts.push({ text: text.slice(at), match: false });
  return parts;
}

function snippet(text: string, needles: string[]): Part[] {
  const lower = text.toLowerCase();
  const first = needles.map((n) => lower.indexOf(n)).filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? 0;
  const start = Math.max(0, first - 70);
  const end = Math.min(text.length, first + 110);
  const body = text.slice(start, end).replace(/\s+/g, ' ');
  return highlight(`${start > 0 ? '…' : ''}${body}${end < text.length ? '…' : ''}`, needles);
}

const ts = (iso?: string): number => {
  const t = Date.parse(iso ?? '');
  return Number.isFinite(t) ? t : -Infinity;
};

function sortHits(hits: SearchHit[], sort: VaultSort): SearchHit[] {
  switch (sort) {
    case 'oldest':
      return hits.sort((a, b) => (ts(a.updatedAt) - ts(b.updatedAt)) || a.title.localeCompare(b.title));
    case 'title':
      return hits.sort((a, b) => a.title.localeCompare(b.title) || (ts(b.updatedAt) - ts(a.updatedAt)));
    case 'messages':
      return hits.sort((a, b) => (b.messageCount - a.messageCount) || (ts(b.updatedAt) - ts(a.updatedAt)));
    case 'newest':
    default:
      return hits.sort((a, b) => (b.score - a.score) || (ts(b.updatedAt) - ts(a.updatedAt)) || a.title.localeCompare(b.title));
  }
}

function metaMatches(m: SearchMetaRecord, q: ParsedQuery): boolean {
  if (q.model && !(m.model ?? '').toLowerCase().includes(q.model)) return false;
  const when = Date.parse(m.updatedAt ?? m.createdAt ?? '');
  if (q.after !== undefined && !(when >= q.after)) return false;
  if (q.before !== undefined && !(when <= q.before)) return false;
  if (q.hasArtifact && !m.hasArtifact) return false;
  if (q.hasCode && !m.hasCode) return false;
  return true;
}

export function searchDocs(docs: SearchDoc[], query: string, opts: { limit?: number; snippetsPer?: number; sort?: VaultSort } = {}): SearchHit[] {
  const { limit = 100, snippetsPer = 3, sort = 'newest' } = opts;
  const q = parseQuery(query);
  const needles = [...q.terms, ...q.phrases];
  const hits: SearchHit[] = [];

  for (const d of docs) {
    if (q.model && !(d.model ?? '').toLowerCase().includes(q.model)) continue;
    const when = Date.parse(d.updatedAt ?? d.createdAt ?? '');
    if (q.after !== undefined && !(when >= q.after)) continue;
    if (q.before !== undefined && !(when <= q.before)) continue;
    if (q.hasArtifact && !d.hasArtifact) continue;
    const msgs = d.messages.filter((m) => (!q.from || m.role === q.from) && (!q.hasCode || m.hasCode));
    if (q.hasCode && !msgs.length) continue;
    if (q.from && !msgs.length) continue;

    let score = 0;
    let ok = true;
    for (const n of needles) {
      const inTitle = d.titleLower.includes(n);
      const inMsgs = q.inTitle ? 0 : msgs.reduce((a, m) => a + count(m.lower, n, 3), 0);
      if (!inTitle && !inMsgs) { ok = false; break; }
      score += (inTitle ? 5 : 0) + Math.min(inMsgs, 6) + (q.phrases.includes(n) ? 4 : 0);
    }
    if (!ok) continue;

    const snippets: Snippet[] = [];
    if (needles.length && !q.inTitle) {
      const ranked = msgs.map((m) => ({ m, n: needles.reduce((a, x) => a + (m.lower.includes(x) ? 1 : 0), 0) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.m.index - b.m.index).slice(0, snippetsPer);
      for (const { m } of ranked.sort((a, b) => a.m.index - b.m.index)) snippets.push({ messageIndex: m.index, role: m.role, parts: snippet(m.text, needles) });
    }
    hits.push({ id: d.id, title: d.title, titleParts: highlight(d.title, needles), score, snippets, updatedAt: d.updatedAt ?? d.createdAt, model: d.model, messageCount: d.messages.length });
  }
  return sortHits(hits, sort).slice(0, limit);
}

/**
 * Scalable search backed by IndexedDB `searchMeta` + inverted `searchIndex`.
 * Only loads conversation bodies for candidate IDs that match the index (or the active page when browsing).
 */
export async function queryVault(
  vault: Vault,
  query: string,
  opts: { offset?: number; limit?: number; snippetsPer?: number; sort?: VaultSort; model?: string } = {},
): Promise<VaultQueryResult> {
  const { offset = 0, limit = 25, snippetsPer = 3, sort = 'newest', model } = opts;
  const q = parseQuery(query);
  if (model && !q.model) q.model = model.toLowerCase();
  const needles = [...q.terms, ...q.phrases];

  const allMeta = (await vault.listSearchMeta()).filter((m) => metaMatches(m, q));

  // Fast path: metadata-only browse (no text needles and no `from:` role filter) never loads conversation bodies.
  if (!needles.length && !q.from) {
    const bareHits: SearchHit[] = allMeta.map((m) => ({
      id: m.id,
      title: m.title,
      titleParts: [{ text: m.title, match: false }],
      score: 0,
      snippets: [],
      updatedAt: m.updatedAt ?? m.createdAt,
      model: m.model,
      messageCount: m.messageCount,
    }));
    const sorted = sortHits(bareHits, sort);
    return { hits: sorted.slice(offset, offset + limit), total: sorted.length, hasMore: offset + limit < sorted.length };
  }

  // Title-only filter can run strictly on `searchMeta` when no `from:` constraint exists.
  if (q.inTitle && !q.from) {
    const matched = allMeta
      .filter((m) => needles.every((n) => m.titleLower.includes(n)))
      .map((m): SearchHit => ({
        id: m.id,
        title: m.title,
        titleParts: highlight(m.title, needles),
        score: needles.reduce((s, n) => s + 5 + (q.phrases.includes(n) ? 4 : 0), 0),
        snippets: [],
        updatedAt: m.updatedAt ?? m.createdAt,
        model: m.model,
        messageCount: m.messageCount,
      }));
    const sorted = sortHits(matched, sort);
    return { hits: sorted.slice(offset, offset + limit), total: sorted.length, hasMore: offset + limit < sorted.length };
  }

  let candidateIds = new Set(allMeta.map((m) => m.id));
  // Use the inverted index to narrow candidates when needles contain indexable word tokens.
  // Note: terms that are pure punctuation or 1-char symbols fall through to exact verification.
  const indexTokens = [...new Set(needles.flatMap((n) => tokenizeForIndex(n)))];
  if (indexTokens.length && candidateIds.size) {
    const postings = await vault.getPostingIds(indexTokens);
    // Conversations that hit the per-doc token cap stay eligible for exact verification so late words are never missed.
    const saturated = new Set(allMeta.filter((m) => m.tokens.length >= 1200).map((m) => m.id));
    for (const tok of indexTokens) {
      const idSet = new Set(postings.get(tok) ?? []);
      candidateIds = new Set([...candidateIds].filter((id) => idSet.has(id) || saturated.has(id)));
      if (!candidateIds.size) break;
    }
  }

  if (!candidateIds.size) return { hits: [], total: 0, hasMore: false };

  // Load candidate bodies in batches to verify exact phrases, `from:` scope, scoring, and snippets.
  const ids = [...candidateIds];
  const docs: SearchDoc[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const records = await vault.getMany(ids.slice(i, i + 50));
    for (const r of records) docs.push(toDoc(r.id, r.conversation));
  }
  const allHits = searchDocs(docs, q.model && !parseQuery(query).model ? `${query} model:${q.model}` : query, {
    limit: Number.MAX_SAFE_INTEGER,
    snippetsPer,
    sort,
  });
  return { hits: allHits.slice(offset, offset + limit), total: allHits.length, hasMore: offset + limit < allHits.length };
}
