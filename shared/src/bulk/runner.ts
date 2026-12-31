// Articulated by Ayan Bhatia

import { ApiError } from '../api/client';

export interface BulkItem {
  id: string;
  title: string;
}

export interface BulkProgress {
  done: number;
  total: number;
  failed: number;
  current?: string;
}

export interface BulkResult<T> {
  ok: Array<BulkItem & { value: T }>;
  failed: Array<BulkItem & { error: string }>;
  cancelled: boolean;
  /** Set when the run gave up early, with the reason (for example the claude.ai tab was closed). */
  stopped?: string;
}

export type BulkItemEvent<T> =
  | { kind: 'ok'; item: BulkItem; value: T }
  | { kind: 'fail'; item: BulkItem; error: string; status?: number };

export interface BulkOptions<T = unknown> {
  /** Pause between requests so claude.ai is never hammered (default 600 ms). */
  delayMs?: number;
  /** Retries per item for 429, 5xx and network errors (default 3), with growing waits. */
  retries?: number;
  retryBaseMs?: number;
  /** Cap on any single retry wait, including Retry-After headers (default 120 s). */
  maxRetryWaitMs?: number;
  /** Give up after this many failures in a row (default 5) instead of retrying everything; protects against a closed tab or a rate-limit storm. */
  maxConsecutiveFailures?: number;
  signal?: AbortSignal;
  onProgress?: (p: BulkProgress) => void;
  /** Fired immediately after each item succeeds or permanently fails (for incremental vault checkpointing). */
  onItemComplete?: (event: BulkItemEvent<T>) => void | Promise<void>;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export const sleepAbortable = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(done, ms);
    function done(): void {
      clearTimeout(t);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });

/** A known item problem (e.g. incomplete capture) that fetching again cannot repair. */
export class BulkItemError extends Error {}

const retryable = (e: unknown): boolean => !(e instanceof BulkItemError)
  && (!(e instanceof ApiError) || e.status === undefined || e.status === 429 || e.status >= 500);
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Fetch many conversations politely: one at a time, a pause between requests, retries with backoff on rate limits and
 * server errors, never retrying a hard failure, a per-item error report, and cancellation at any point.
 */
export async function runBulk<T>(items: BulkItem[], fetchOne: (item: BulkItem) => Promise<T>, opts: BulkOptions<T> = {}): Promise<BulkResult<T>> {
  const {
    delayMs = 600, retries = 3, retryBaseMs = 2000, maxRetryWaitMs = 120_000,
    maxConsecutiveFailures = 5, signal, onProgress, onItemComplete, sleep = sleepAbortable,
  } = opts;
  let streak = 0;
  const result: BulkResult<T> = { ok: [], failed: [], cancelled: false };
  const report = (current?: string): void => onProgress?.({ done: result.ok.length + result.failed.length, total: items.length, failed: result.failed.length, current });

  report();
  for (let i = 0; i < items.length; i++) {
    if (signal?.aborted) break;
    const item = items[i];
    report(item.title);
    for (let attempt = 0; ; attempt++) {
      if (signal?.aborted) break;
      let value: T;
      try {
        value = await fetchOne(item);
      } catch (e) {
        if (signal?.aborted) break;
        if (attempt >= retries || !retryable(e)) {
          const error = message(e);
          const status = e instanceof ApiError ? e.status : undefined;
          await onItemComplete?.({ kind: 'fail', item, error, status });
          result.failed.push({ ...item, error });
          streak++;
          break;
        }
        const retryAfter = e instanceof ApiError ? e.retryAfterMs ?? 0 : 0;
        const waitMs = Math.min(Math.max(retryBaseMs * 2 ** attempt, retryAfter), maxRetryWaitMs);
        await sleep(waitMs, signal);
        continue;
      }
      // A failed checkpoint stops the job. Retrying a successful fetch cannot fix storage.
      await onItemComplete?.({ kind: 'ok', item, value });
      result.ok.push({ ...item, value });
      streak = 0;
      break;
    }
    report();
    if (streak >= maxConsecutiveFailures && i < items.length - 1) {
      const last = result.failed[result.failed.length - 1].error;
      result.stopped = `Stopped after ${streak} failures in a row (${last}). Is the claude.ai tab still open and signed in, and are you being rate limited? ${items.length - i - 1} conversations were not attempted.`;
      break;
    }
    if (i < items.length - 1 && !signal?.aborted) await sleep(delayMs, signal);
  }
  result.cancelled = !!signal?.aborted && result.ok.length + result.failed.length < items.length;
  return result;
}
