// Articulated by Ayan Bhatia

import type { Conversation } from './types';

export const DEFAULT_FILENAME_TEMPLATE = '{date}_{title}_{model}';

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

export function slugify(input: string, max = 60): string {
  const slug = input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return Array.from(slug).slice(0, max).join('').replace(/-+$/g, '');
}

/**
 * Deterministic filenames: the same conversation always maps to the same name, so exports
 * overwrite cleanly and diff well under version control.
 * Tokens: {date} {time} {title} {model} {id} {messages}
 */
export function renderFilename(template: string, c: Conversation, extension: string, suffix = ''): string {
  const when = new Date(c.createdAt ?? c.exportedAt);
  const iso = Number.isNaN(when.getTime()) ? new Date(0).toISOString() : when.toISOString();
  const vars: Record<string, string> = {
    date: iso.slice(0, 10),
    time: iso.slice(11, 16).replace(':', ''),
    title: slugify(c.title) || 'untitled',
    model: slugify(c.model ?? ''),
    id: (c.id ?? '').slice(0, 8),
    messages: String(c.messages.length),
  };
  let base = template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '');
  // oxlint-disable-next-line no-control-regex -- intentional: strip control characters from file names
  base = base.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/^[\s._-]+|[\s._-]+$/g, '');
  base = base.replace(/([_-])\1+/g, '$1');
  // Keep names portable and tidy: about 80 characters, never ending on a separator.
  base = Array.from(base).slice(0, 80).join('').replace(/[\s._-]+$/, '');
  if (!base) base = 'claude-conversation';
  if (RESERVED.test(base)) base = `_${base}`;
  return `${base}${suffix ? `_${suffix}` : ''}.${extension}`;
}
