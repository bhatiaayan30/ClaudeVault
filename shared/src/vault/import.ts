// Articulated by Ayan Bhatia

import { strFromU8, unzipSync } from 'fflate';
import { conversationFromApi } from '../api/conversation';
import type { ApiConversation } from '../api/types';
import { SCHEMA_VERSION, type Conversation } from '../types';
import { sameInstant, vaultId, type VaultMeta } from './idb';

export type ImportSourceKind = 'cce-json' | 'cce-zip' | 'anthropic-export';
export type ImportConflictMode = 'skip' | 'newer' | 'overwrite';

export interface ImportCandidate {
  id: string;
  conversation: Conversation;
}

export interface ImportParseResult {
  sourceKind: ImportSourceKind;
  valid: ImportCandidate[];
  invalid: Array<{ ref: string; reason: string }>;
}

export interface ImportPlan {
  toWrite: ImportCandidate[];
  skipped: number;
  counts: { new: number; newer: number; olderOrSame: number; invalid: number };
}

const MAX_ZIP_ENTRIES = 10_000;
const MAX_ENTRY_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_BYTES = 250 * 1024 * 1024;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function isNativeConversation(v: unknown): v is Conversation {
  return (
    isObj(v) &&
    v.schemaVersion === SCHEMA_VERSION &&
    typeof v.title === 'string' &&
    Array.isArray(v.messages) &&
    v.messages.every((m) => isObj(m) && (m.role === 'user' || m.role === 'assistant') && typeof m.markdown === 'string')
  );
}

function isAnthropicConversation(v: unknown): v is ApiConversation {
  return isObj(v) && Array.isArray(v.chat_messages);
}

function parseJsonPayload(parsed: unknown, ref: string, now: Date): { kind: ImportSourceKind; valid: ImportCandidate[]; invalid: Array<{ ref: string; reason: string }> } {
  const valid: ImportCandidate[] = [];
  const invalid: Array<{ ref: string; reason: string }> = [];

  if (Array.isArray(parsed)) {
    parsed.forEach((item, i) => {
      const label = `${ref}[${i}]`;
      if (isAnthropicConversation(item)) {
        try {
          const url = typeof item.uuid === 'string' ? `https://claude.ai/chat/${item.uuid}` : '';
          const conv = conversationFromApi(item, { url, now }).conversation;
          if (!conv.messages.length) {
            invalid.push({ ref: label, reason: 'Conversation has no visible messages.' });
            return;
          }
          valid.push({ id: vaultId(conv), conversation: conv });
        } catch (e) {
          invalid.push({ ref: label, reason: e instanceof Error ? e.message : String(e) });
        }
      } else if (isNativeConversation(item)) {
        valid.push({ id: vaultId(item), conversation: item });
      } else {
        invalid.push({ ref: label, reason: 'Unrecognized conversation object shape.' });
      }
    });
    return { kind: 'anthropic-export', valid, invalid };
  }

  if (isNativeConversation(parsed)) {
    valid.push({ id: vaultId(parsed), conversation: parsed });
    return { kind: 'cce-json', valid, invalid };
  }

  if (isAnthropicConversation(parsed)) {
    const url = typeof parsed.uuid === 'string' ? `https://claude.ai/chat/${parsed.uuid}` : '';
    const conv = conversationFromApi(parsed, { url, now }).conversation;
    if (!conv.messages.length) invalid.push({ ref, reason: 'Conversation has no visible messages.' });
    else valid.push({ id: vaultId(conv), conversation: conv });
    return { kind: 'anthropic-export', valid, invalid };
  }

  invalid.push({ ref, reason: 'Not a Claude Vault conversation JSON or Anthropic conversations.json export.' });
  return { kind: 'cce-json', valid, invalid };
}

/**
 * Parse a local `.json` or `.zip` export file into validated Vault candidates.
 * Enforces strict decompression limits to defend against zip bombs and path traversal.
 */
export function parseImportFile(filename: string, bytes: Uint8Array, now: Date = new Date()): ImportParseResult {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.json')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder('utf-8', { fatal: false }).decode(bytes));
    } catch {
      return { sourceKind: 'cce-json', valid: [], invalid: [{ ref: filename, reason: 'File is not valid JSON.' }] };
    }
    const res = parseJsonPayload(parsed, filename, now);
    return { sourceKind: res.kind, valid: res.valid, invalid: res.invalid };
  }

  if (!lower.endsWith('.zip')) {
    return { sourceKind: 'cce-json', valid: [], invalid: [{ ref: filename, reason: 'Unsupported file type. Choose a .json or .zip export.' }] };
  }

  let entryCount = 0;
  let totalBytes = 0;
  let oversized: string | null = null;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter(file) {
        const name = file.name;
        if (name.includes('..') || name.startsWith('/') || name.startsWith('\\')) {
          oversized = `Rejected unsafe archive path "${name}".`;
          return false;
        }
        if (name.startsWith('__MACOSX/') || name.endsWith('/')) return false;
        if (!name.toLowerCase().endsWith('.json')) return false;
        if (name.toLowerCase().endsWith('/manifest.json') || name.toLowerCase() === 'manifest.json') return false;
        entryCount++;
        if (entryCount > MAX_ZIP_ENTRIES) {
          oversized = `Archive exceeds ${MAX_ZIP_ENTRIES} JSON entries.`;
          return false;
        }
        if (file.originalSize > MAX_ENTRY_BYTES) {
          oversized = `Entry "${name}" exceeds the 25 MB uncompressed limit.`;
          return false;
        }
        totalBytes += file.originalSize;
        if (totalBytes > MAX_TOTAL_BYTES) {
          oversized = 'Archive exceeds the 250 MB uncompressed safety limit.';
          return false;
        }
        return true;
      },
    });
  } catch (e) {
    return { sourceKind: 'cce-zip', valid: [], invalid: [{ ref: filename, reason: `Could not read ZIP archive: ${e instanceof Error ? e.message : String(e)}` }] };
  }

  if (oversized) {
    return { sourceKind: 'cce-zip', valid: [], invalid: [{ ref: filename, reason: oversized }] };
  }

  const valid: ImportCandidate[] = [];
  const invalid: Array<{ ref: string; reason: string }> = [];
  const seen = new Set<string>();
  let actualTotalBytes = 0;

  for (const [entry, data] of Object.entries(files)) {
    if (data.byteLength > MAX_ENTRY_BYTES) {
      return { sourceKind: 'cce-zip', valid: [], invalid: [{ ref: entry, reason: `Entry "${entry}" exceeds the 25 MB uncompressed limit.` }] };
    }
    actualTotalBytes += data.byteLength;
    if (actualTotalBytes > MAX_TOTAL_BYTES) {
      return { sourceKind: 'cce-zip', valid: [], invalid: [{ ref: filename, reason: 'Archive exceeds the 250 MB uncompressed safety limit.' }] };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(strFromU8(data));
    } catch {
      invalid.push({ ref: entry, reason: 'Entry is not valid JSON.' });
      continue;
    }
    const res = parseJsonPayload(parsed, entry, now);
    for (const c of res.valid) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      valid.push(c);
    }
    invalid.push(...res.invalid);
  }

  if (!valid.length && !invalid.length) {
    invalid.push({ ref: filename, reason: 'No conversation JSON files found inside this ZIP.' });
  }
  return { sourceKind: 'cce-zip', valid, invalid };
}

function isNewerThan(candidate: Conversation, existing: VaultMeta): boolean {
  const cTime = Date.parse(candidate.updatedAt ?? candidate.createdAt ?? '');
  const eTime = Date.parse(existing.updatedAt ?? existing.createdAt ?? '');
  if (Number.isNaN(cTime) || Number.isNaN(eTime)) return false;
  if (sameInstant(candidate.updatedAt ?? candidate.createdAt, existing.updatedAt ?? existing.createdAt)) return false;
  return cTime > eTime;
}

/** Compute dry-run import counts and decide which conversations to write under `mode`. */
export function planImport(parsed: ImportParseResult, existingMetas: VaultMeta[], mode: ImportConflictMode): ImportPlan {
  const byId = new Map(existingMetas.map((m) => [m.id, m]));
  const counts = { new: 0, newer: 0, olderOrSame: 0, invalid: parsed.invalid.length };
  const toWrite: ImportCandidate[] = [];

  for (const c of parsed.valid) {
    const prev = byId.get(c.id);
    if (!prev) {
      counts.new++;
      toWrite.push(c);
    } else if (isNewerThan(c.conversation, prev)) {
      counts.newer++;
      if (mode !== 'skip') toWrite.push(c);
    } else {
      counts.olderOrSame++;
      if (mode === 'overwrite') toWrite.push(c);
    }
  }
  return { toWrite, skipped: parsed.valid.length - toWrite.length, counts };
}
