// Articulated by Ayan Bhatia

import { demoteHeadings, safeMdHref } from '../markdown-utils';
import type { Conversation } from '../types';
import { formatStamp } from './markdown';
import { toTag } from './topics';

export interface RelatedNote {
  /** Note file name without ".md" (the wikilink target). */
  name: string;
  title: string;
  shared: string[];
}

export interface ObsidianOptions {
  topics?: string[];
  related?: RelatedNote[];
  /** Shift headings inside messages under the role headings (default 2, which keeps Obsidian's outline tidy). */
  headingOffset?: number;
}

const q = (v: string): string => JSON.stringify(v);
const day = (iso?: string): string | undefined => (iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toISOString().slice(0, 10) : undefined);
const safeWikiTarget = (name: string): string => name.replace(/[[\]|#^]/g, ' ').trim();
const safeWikiAlias = (title: string): string => title.replace(/[[\]|#^]/g, ' ');

/** One Obsidian note: properties (frontmatter) Dataview and the Properties pane understand, tags, callout, and Related backlinks. */
export function renderObsidianNote(c: Conversation, opts: ObsidianOptions = {}): string {
  const { topics = [], related = [], headingOffset = 2 } = opts;
  const tags = ['claude', ...topics.map(toTag).filter(Boolean)];
  const fm: string[] = ['---', `title: ${q(c.title)}`, `aliases:\n  - ${q(c.title)}`];
  const created = day(c.createdAt ?? c.exportedAt);
  const updated = day(c.updatedAt ?? c.createdAt ?? c.exportedAt);
  if (created) fm.push(`created: ${created}`);
  if (updated) fm.push(`updated: ${updated}`);
  if (c.createdAt) fm.push(`created_at: ${q(c.createdAt)}`);
  if (c.url) fm.push(`source: ${q(c.url)}`);
  if (c.id) fm.push(`conversation_id: ${q(c.id)}`);
  if (c.model) fm.push(`model: ${q(c.model)}`);
  fm.push(`messages: ${c.messages.length}`, `tokens: ${c.tokenEstimate}`, `tags:\n${tags.map((t) => `  - ${t}`).join('\n')}`, '---');

  const body: string[] = [`# ${c.title.replace(/\s+/g, ' ')}`];
  body.push(['> [!info] Claude conversation', `> ${c.messages.length} messages${c.model ? ` · ${c.model}` : ''}${c.url ? ` · [Open in Claude](${safeMdHref(c.url)})` : ''}`].join('\n'));
  for (const m of c.messages) {
    const stamp = formatStamp(m.createdAt);
    body.push(`## ${m.role === 'user' ? 'Human' : 'Claude'}${stamp ? ` — ${stamp}` : ''}`, demoteHeadings(m.markdown, headingOffset) || '*(empty message)*');
  }
  if (related.length) {
    body.push('## Related', related.map((r) => `- [[${safeWikiTarget(r.name)}|${safeWikiAlias(r.title)}]] (shared: ${r.shared.join(', ')})`).join('\n'));
  }
  return `${fm.join('\n')}\n\n${body.join('\n\n')}\n`;
}

/** Map-of-content note listing every conversation, grouped by month, newest first. */
export function renderObsidianIndex(entries: Array<{ name: string; conv: Conversation; topics: string[] }>, exportedAt: string): string {
  const byMonth = new Map<string, typeof entries>();
  for (const e of entries) {
    const month = (day(e.conv.createdAt ?? e.conv.exportedAt) ?? 'undated').slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), e]);
  }
  const lines = ['---', 'title: "Claude Index"', 'tags:\n  - claude\n  - index', `updated: ${exportedAt.slice(0, 10)}`, '---', '', '# Claude Index', '', `${entries.length} conversations, exported ${exportedAt.slice(0, 10)}.`];
  for (const month of [...byMonth.keys()].sort().reverse()) {
    lines.push('', `## ${month}`, '');
    for (const e of byMonth.get(month)!) lines.push(`- [[${safeWikiTarget(e.name)}|${safeWikiAlias(e.conv.title)}]] · ${e.conv.messages.length} messages${e.topics.length ? ` · ${e.topics.slice(0, 4).map(toTag).join(', ')}` : ''}`);
  }
  return lines.join('\n') + '\n';
}
