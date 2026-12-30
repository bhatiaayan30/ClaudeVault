// Articulated by Ayan Bhatia

import type { Conversation } from '../types';

/** A cell that starts with = + - @ is read as a formula by spreadsheet apps; neutralise it. */
export function escapeCsvCell(v: string | number | undefined): string {
  let s = v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per message, RFC 4180 quoting, UTF-8 BOM so Excel reads non-ASCII correctly. */
export function renderCsv(c: Conversation): string {
  const rows: Array<Array<string | number | undefined>> = [['index', 'role', 'timestamp', 'token_estimate', 'characters', 'content']];
  for (const m of c.messages) rows.push([m.index + 1, m.role, m.createdAt, m.tokenEstimate, m.markdown.length, m.markdown]);
  return '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
}
