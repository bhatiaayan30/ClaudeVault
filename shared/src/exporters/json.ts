// Articulated by Ayan Bhatia

import type { Conversation } from '../types';

/** Full-fidelity machine-readable export (the same `Conversation` object the other exporters use). */
export function renderJson(c: Conversation, opts: { includeExportedAt?: boolean } = {}): string {
  const { exportedAt, ...rest } = c;
  const body = opts.includeExportedAt === false ? rest : { ...rest, exportedAt };
  return JSON.stringify(body, null, 2) + '\n';
}
