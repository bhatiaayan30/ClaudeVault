// Articulated by Ayan Bhatia

import type { Conversation, Role } from '../types';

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

export function searchDocs(docs: SearchDoc[], query: string, opts: { limit?: number; snippetsPer?: number } = {}): SearchHit[] {
  const { limit = 100, snippetsPer = 3 } = opts;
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
  return hits.sort((a, b) => b.score - a.score || Date.parse(b.updatedAt ?? '') - Date.parse(a.updatedAt ?? '') || a.title.localeCompare(b.title)).slice(0, limit);
}
