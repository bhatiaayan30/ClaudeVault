// Articulated by Ayan Bhatia

import { strFromU8, unzipSync } from 'fflate';
import { conversationFromApi } from '../api/conversation';
import type { ApiConversation } from '../api/types';
import { SCHEMA_VERSION, type Conversation, type Message, type MessageAttachment } from '../types';
import { refreshTokenEstimates } from './utils';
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
  duplicates?: number;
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

const optionalString = (v: unknown): v is string | undefined => v === undefined || typeof v === 'string';

function isAttachment(a: unknown): a is MessageAttachment {
  return isObj(a) && typeof a.name === 'string'
    && (a.kind === 'image' || a.kind === 'file' || a.kind === 'attachment')
    && (a.status === 'inline' || a.status === 'bundled' || a.status === 'unavailable')
    && [a.id, a.sourceUrl, a.extractedText, a.mimeType, a.bundlePath, a.reason].every(optionalString)
    && (a.sizeBytes === undefined || Number.isFinite(a.sizeBytes));
}

function isMessage(m: unknown): m is Omit<Message, 'index' | 'tokenEstimate'> {
  return isObj(m) && (m.role === 'user' || m.role === 'assistant') && typeof m.markdown === 'string'
    && optionalString(m.createdAt)
    && Array.isArray(m.links) && m.links.every((x) => typeof x === 'string')
    && Array.isArray(m.codeBlocks) && m.codeBlocks.every((x) => isObj(x) && typeof x.code === 'string' && typeof x.language === 'string')
    && Array.isArray(m.artifacts) && m.artifacts.every((x) => isObj(x) && typeof x.title === 'string'
      && optionalString(x.language) && optionalString(x.content)
      && (x.kind === undefined || x.kind === 'artifact' || x.kind === 'file' || x.kind === 'widget'))
    && (m.attachments === undefined || (Array.isArray(m.attachments) && m.attachments.every(isAttachment)));
}

function nativeConversation(v: Record<string, unknown>, now: Date): Conversation | null {
  const { schemaVersion, title, url, id, model, createdAt, updatedAt, exportedAt, messages, source } = v;
  if (schemaVersion !== SCHEMA_VERSION || typeof title !== 'string' || typeof url !== 'string'
    || !optionalString(id) || !optionalString(model) || !optionalString(createdAt) || !optionalString(updatedAt)
    || !optionalString(exportedAt) || !Array.isArray(messages) || !messages.length || !messages.every(isMessage)
    || !isObj(source)) return null;
  const { kind, parserId, parserVersion } = source;
  if ((kind !== 'api' && kind !== 'dom' && kind !== 'dom+api')
    || typeof parserId !== 'string' || typeof parserVersion !== 'string') return null;
  // Deterministic JSON exports may omit exportedAt. Recompute all local estimates.
  return refreshTokenEstimates({
    schemaVersion, title, url, id, model, createdAt, updatedAt, exportedAt: exportedAt ?? now.toISOString(),
    source: { kind, parserId, parserVersion }, tokenEstimate: 0,
    messages: messages.map((m, index) => ({ ...m, index, tokenEstimate: 0 })),
  });
}

function parseJsonPayload(parsed: unknown, ref: string, now: Date) {
  const valid: ImportCandidate[] = [];
  const invalid: ImportParseResult['invalid'] = [];
  let kind: ImportSourceKind = 'cce-json';
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  for (const [i, item] of rows.entries()) {
    const label = Array.isArray(parsed) ? `${ref}[${i}]` : ref;
    try {
      if (!isObj(item)) throw new Error('Expected a conversation object.');
      let conversation: Conversation | null;
      if (Array.isArray(item.chat_messages)) {
        kind = 'anthropic-export';
        const url = typeof item.uuid === 'string' ? `https://claude.ai/chat/${item.uuid}` : '';
        conversation = conversationFromApi(item as ApiConversation, { url, now }).conversation;
      } else {
        conversation = nativeConversation(item, now);
      }
      if (!conversation) throw new Error('Incomplete or unsupported conversation record.');
      if (!conversation.messages.length) throw new Error('Conversation has no visible messages.');
      valid.push({ id: vaultId(conversation), conversation });
    } catch (e) {
      invalid.push({ ref: label, reason: e instanceof Error ? e.message : String(e) });
    }
  }
  return { kind, valid, invalid };
}

function distinctCandidates(sourceKind: ImportSourceKind, rows: ImportCandidate[], invalid: ImportParseResult['invalid']): ImportParseResult {
  const winners = new Map<string, ImportCandidate>();
  const timestamp = (c: Conversation) => {
    const t = Date.parse(c.updatedAt ?? c.createdAt ?? '');
    return Number.isFinite(t) ? t : -Infinity;
  };
  for (const row of rows) {
    const prev = winners.get(row.id);
    // Prefer known, newer timestamps. Keep the first record on ties.
    if (!prev || timestamp(row.conversation) > timestamp(prev.conversation)) winners.set(row.id, row);
  }
  return { sourceKind, valid: [...winners.values()], invalid, duplicates: rows.length - winners.size };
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
    return distinctCandidates(res.kind, res.valid, res.invalid);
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
    for (const row of res.valid) valid.push(row);
    for (const issue of res.invalid) invalid.push(issue);
  }

  if (!valid.length && !invalid.length) {
    invalid.push({ ref: filename, reason: 'No conversation JSON files found inside this ZIP.' });
  }
  return distinctCandidates('cce-zip', valid, invalid);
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
