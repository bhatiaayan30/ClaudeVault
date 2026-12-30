// Articulated by Ayan Bhatia

import { safeMdHref } from '../markdown-utils';
import { escapeCsvCell } from './csv';
import { formatStamp } from './markdown';
import type { Conversation } from '../types';

/** A page for Notion's "Import > Markdown & CSV": no frontmatter (Notion would show it as text); properties live in the CSV. */
export function renderNotionPage(c: Conversation): string {
  const parts = [`# ${c.title.replace(/\s+/g, ' ')}`, `*Claude conversation · ${c.messages.length} messages${c.model ? ` · ${c.model}` : ''}${c.url ? ` · [Open in Claude](${safeMdHref(c.url)})` : ''}*`];
  for (const m of c.messages) {
    const stamp = formatStamp(m.createdAt);
    parts.push(`## ${m.role === 'user' ? 'Human' : 'Claude'}${stamp ? ` — ${stamp}` : ''}`, m.markdown || '*(empty message)*');
  }
  return parts.join('\n\n') + '\n';
}

export interface NotionRow {
  /** Page title: must equal the .md file name (without extension) for Notion to attach the page to its row. */
  name: string;
  conv: Conversation;
  tags: string[];
}

/** The database: one row per conversation, with real columns for date, model and counts. */
export function renderNotionCsv(rows: NotionRow[]): string {
  const header = ['Name', 'Created', 'Updated', 'Model', 'Messages', 'Tokens', 'Tags', 'Source'];
  const lines = rows.map(({ name, conv, tags }) =>
    [name, conv.createdAt ?? conv.exportedAt, conv.updatedAt ?? conv.createdAt ?? conv.exportedAt, conv.model, conv.messages.length, conv.tokenEstimate, tags.join(', '), conv.url].map(escapeCsvCell).join(','),
  );
  return [header.join(','), ...lines].join('\n') + '\n';
}

/** A file name Notion keeps as the page title: unicode and spaces stay, path characters go. */
export function notionFileName(title: string): string {
  // oxlint-disable-next-line no-control-regex -- intentional: strip control characters from file names
  const t = title.replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '-').replace(/\s+/g, ' ').trim().replace(/^[.\s-]+|[.\s-]+$/g, '');
  return Array.from(t || 'Untitled').slice(0, 100).join('');
}
