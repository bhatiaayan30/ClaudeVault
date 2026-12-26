// Articulated by Ayan Bhatia

import { demoteHeadings } from '../markdown-utils';
import type { Conversation } from '../types';

export interface MarkdownOptions {
  /** YAML frontmatter block (default true). */
  frontmatter?: boolean;
  /** Levels to shift headings found inside messages (default 0 = Claude's Markdown untouched). */
  headingOffset?: number;
  userLabel?: string;
  assistantLabel?: string;
  /** Set false for byte-identical re-exports (git-friendly diffs). */
  includeExportedAt?: boolean;
  /** Add the per-message time to each turn heading when known (default true). */
  includeTimestamps?: boolean;
}

/** "2026-12-01 10:00 UTC": fixed format so exports stay deterministic across locales. */
export function formatStamp(iso?: string): string | undefined {
  const t = iso ? new Date(iso) : undefined;
  return t && !Number.isNaN(t.getTime()) ? `${t.toISOString().slice(0, 10)} ${t.toISOString().slice(11, 16)} UTC` : undefined;
}

const yaml = (v: string | number): string => (typeof v === 'number' ? String(v) : JSON.stringify(v));

export function renderMarkdown(c: Conversation, opts: MarkdownOptions = {}): string {
  const {
    frontmatter = true,
    headingOffset = 0,
    userLabel = 'Human',
    assistantLabel = 'Claude',
    includeExportedAt = true,
    includeTimestamps = true,
  } = opts;

  const parts: string[] = [];

  if (frontmatter) {
    const rows: Array<[string, string | number | undefined]> = [
      ['title', c.title],
      ['source', c.url || undefined],
      ['conversation_id', c.id],
      ['model', c.model],
      ['created_at', c.createdAt],
      ['updated_at', c.updatedAt],
      ['exported_at', includeExportedAt ? c.exportedAt : undefined],
      ['message_count', c.messages.length],
      ['token_estimate', c.tokenEstimate],
      ['parser', `${c.source.parserId}@${c.source.parserVersion}`],
    ];
    const body = rows
      .filter((r): r is [string, string | number] => r[1] !== undefined)
      .map(([k, v]) => `${k}: ${yaml(v)}`)
      .join('\n');
    parts.push(`---\n${body}\n---`);
  }

  parts.push(`# ${c.title.replace(/\s+/g, ' ')}`);

  for (const m of c.messages) {
    const label = m.role === 'user' ? userLabel : assistantLabel;
    const stamp = includeTimestamps ? formatStamp(m.createdAt) : undefined;
    parts.push(`## ${label}${stamp ? ` — ${stamp}` : ''}`);
    parts.push(demoteHeadings(m.markdown, headingOffset) || '*(empty message)*');
  }

  return parts.join('\n\n') + '\n';
}
