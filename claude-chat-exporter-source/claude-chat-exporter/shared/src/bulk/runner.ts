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

export interface BulkOptions {
  /** Pause between requests so claude.ai is never hammered (default 600 ms). */
  delayMs?: number;
  /** Retries per item for 429, 5xx and network errors (default 3), with growing waits. */
  retries?: number;
  retryBaseMs?: number;
  /** Give up after this many failures in a row (default 5) instead of retrying everything; protects against a closed tab or a rate-limit storm. */
  maxConsecutiveFailures?: number;
  signal?: AbortSignal;
  onProgress?: (p: BulkProgress) => void;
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

const retryable = (e: unknown): boolean => !(e instanceof ApiError) || e.status === undefined || e.status === 429 || e.status >= 500;
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Fetch many conversations politely: one at a time, a pause between requests, retries with backoff on rate limits and
 * server errors, never retrying a hard failure, a per-item error report, and cancellation at any point.
 */
export async function runBulk<T>(items: BulkItem[], fetchOne: (item: BulkItem) => Promise<T>, opts: BulkOptions = {}): Promise<BulkResult<T>> {
  const { delayMs = 600, retries = 3, retryBaseMs = 2000, maxConsecutiveFailures = 5, signal, onProgress, sleep = sleepAbortable } = opts;
  let streak = 0;
  const result: BulkResult<T> = { ok: [], failed: [], cancelled: false };
  const report = (current?: string): void => onProgress?.({ done: result.ok.length + result.failed.length, total: items.length, failed: result.failed.length, current });

  report();
  for (let i = 0; i < items.length; i++) {
    if (signal?.aborted) break;
    const item = items[i];
    report(item.title);
    for (let attempt = 0; ; attempt++) {
      try {
        result.ok.push({ ...item, value: await fetchOne(item) });
        streak = 0;
        break;
      } catch (e) {
        if (signal?.aborted) break;
        if (attempt >= retries || !retryable(e)) {
          result.failed.push({ ...item, error: message(e) });
          streak++;
          break;
        }
        await sleep(retryBaseMs * 2 ** attempt, signal);
      }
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
