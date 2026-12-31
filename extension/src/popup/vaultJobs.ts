import type { Conversation, ParseResult } from '@claude-vault/shared';
import type { BulkProgress } from '@claude-vault/shared/bulk';
import type { BulkJobRecord, Vault } from '@claude-vault/shared/vault';
import { requestFromTab } from '../lib/messaging';

/** Coordinate long writes and clears across Vault tabs without queueing a surprising delayed clear. */
export async function withVaultWrite<T>(work: () => Promise<T>): Promise<T> {
  if (!navigator.locks?.request) return work();
  return navigator.locks.request('claude-vault-write', { ifAvailable: true }, (lock) => {
    if (!lock) throw new Error('Another Vault operation is in progress. Try again when it finishes.');
    return work();
  });
}

export function restartUnsaved(job: BulkJobRecord): BulkJobRecord {
  const pendingIds = Object.keys(job.titles);
  if (pendingIds.length !== job.total) throw new Error('Incomplete selection. Reload the list and select the chats again.');
  return { ...job, mode: 'zip', pendingIds, failed: [], completedIds: [] };
}

export async function savedConversations(vault: Vault, job: BulkJobRecord) {
  const rows = await vault.getMany(job.completedIds);
  if (rows.length !== job.completedIds.length) {
    throw new Error('Some saved chats are missing. Select the original conversations and run the export again.');
  }
  return rows.map((r) => r.conversation);
}

export async function fetchJob(vault: Vault, original: BulkJobRecord, tabId: number, targetIds: string[],
  signal: AbortSignal, onProgress: (progress: BulkProgress) => void) {
  const { runBulk, BulkItemError } = await import('@claude-vault/shared/bulk');
  // Never treat a previous tab's in-memory chats as durable.
  let job = original.alsoSave ? original : restartUnsaved(original);
  const ids = job.alsoSave ? targetIds : job.pendingIds;
  const items = ids.map((id) => ({ id, title: job.titles[id] ?? id }));
  await vault.saveJob(job);
  const result = await runBulk<Conversation>(items, async ({ id }) => {
    const { conversation, diagnostics } = await requestFromTab<ParseResult>(tabId, { type: 'CCE_FETCH_CONV', id });
    if (!conversation.messages.length || diagnostics.completeness !== 'complete' || conversation.id !== id) {
      throw new BulkItemError('Incomplete or mismatched chat. Open the chat to retry or save a partial copy.');
    }
    return conversation;
  }, {
    delayMs: job.delayMs, signal, onProgress,
    onItemComplete: async (event) => {
      const { id, title } = event.item;
      const next = {
        ...job,
        completedIds: job.completedIds.filter((x) => x !== id),
        pendingIds: job.pendingIds.filter((x) => x !== id),
        failed: job.failed.filter((x) => x.id !== id),
        updatedAt: new Date().toISOString(),
      };
      if (event.kind === 'ok') next.completedIds.push(id);
      else next.failed.push({ id, title, error: event.error });
      if (event.kind === 'ok' && job.alsoSave) {
        await vault.putMany([{ conversation: event.value, syncMarker: job.syncMarkers?.[id] }], new Date(), next);
      } else {
        await vault.saveJob(next);
      }
      job = next;
    },
  });
  return { job, result };
}
