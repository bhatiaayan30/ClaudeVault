// Articulated by Ayan Bhatia

import { estimateTokens } from '../markdown-utils';
import type { Conversation } from '../types';
import type { SearchMetaRecord, VaultMeta } from './types';

export const MAX_TOKENS_PER_DOC = 1200;

/** Normalize text into deduplicated lowercase Unicode word tokens for the persistent search index. */
export function tokenizeForIndex(text: string, maxTokens = MAX_TOKENS_PER_DOC): string[] {
  const seen = new Set<string>();
  const lower = text.toLowerCase();
  for (const m of lower.matchAll(/[\p{L}\p{N}]+/gu)) {
    const tok = m[0];
    if (tok.length < 2 || tok.length > 48) continue;
    seen.add(tok);
    if (seen.size >= maxTokens) break;
  }
  return [...seen];
}

export function buildSearchMeta(id: string, c: Conversation): SearchMetaRecord {
  const combined = `${c.title}\n${c.messages.map((m) => m.markdown).join('\n')}`;
  return {
    id,
    title: c.title,
    titleLower: c.title.toLowerCase(),
    model: c.model,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    messageCount: c.messages.length,
    tokenEstimate: c.tokenEstimate,
    hasCode: c.messages.some((m) => m.codeBlocks.length > 0),
    hasArtifact: c.messages.some((m) => m.artifacts.length > 0),
    tokens: tokenizeForIndex(combined),
  };
}

export function refreshTokenEstimates(c: Conversation): Conversation {
  const messages = c.messages.map((m) => ({ ...m, tokenEstimate: estimateTokens(m.markdown) }));
  return { ...c, messages, tokenEstimate: messages.reduce((sum, m) => sum + m.tokenEstimate, 0) };
}

function fnv1aHex(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** True when two ISO timestamps are the same instant (to the second), however they are formatted. */
export function sameInstant(a?: string, b?: string): boolean {
  const x = Date.parse(a ?? '');
  const y = Date.parse(b ?? '');
  return !Number.isNaN(x) && !Number.isNaN(y) && Math.abs(x - y) < 1000;
}

/** Is this conversation (as the list shows it) missing from the vault, or changed since it was saved? */
export function needsSync(listUpdatedAt: string | undefined, saved: VaultMeta | undefined): boolean {
  if (!saved) return true;
  return !sameInstant(listUpdatedAt, saved.syncMarker ?? saved.updatedAt);
}

/** Stable vault key; page-read conversations without a UUID include a short hash to avoid title collisions. */
export function vaultId(c: Conversation): string {
  if (c.id) return c.id;
  const fromUrl = /\/chat\/([^/?#]+)/.exec(c.url)?.[1];
  if (fromUrl) return fromUrl;
  const slug = c.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'chat';
  const seed = `${c.title}\n${c.createdAt ?? ''}\n${c.messages[0]?.markdown.slice(0, 120) ?? ''}`;
  return `local-${slug}-${fnv1aHex(seed)}`;
}
