// Articulated by Ayan Bhatia

import type {
  LimitSignal, LimitSnapshot, LimitStatus, LimitStore, LimitWindowId, StoredReading, WindowSnapshot,
} from './types';

export const WINDOW_MS: Record<LimitWindowId, number> = { '5h': 5 * 3_600_000, '7d': 7 * 86_400_000 };
/** claude.ai's reset times wobble by about a second between reads; treat these as the same window. */
export const JITTER_MS = 60_000;
const RETAIN_MS = 8 * 86_400_000;
const MAX_SENT = 2000;
/** A banner with no reset time is only a hint; without confirmation from Claude's data it fades after this long. */
export const SOFT_BANNER_MS = 30 * 60_000;

export const emptyStore = (): LimitStore => ({ v: 1, sent: [], latest: {} });

const severity: Record<LimitStatus, number> = { ok: 0, warning: 1, exceeded: 2 };
const SOURCE_RANK: Record<StoredReading['source'], number> = {
  'usage-endpoint': 4,
  sse: 3,
  connect: 3,
  'http-headers': 2,
  'http-429': 2,
  'dom-banner': 1,
};

export function recordSent(store: LimitStore, t: number): LimitStore {
  const sent = [...store.sent, t].filter((x) => t - x < RETAIN_MS).slice(-MAX_SENT);
  return { ...store, sent };
}

/**
 * Merge a new reading into the previous one for the same window.
 *  - older observations never overwrite newer ones;
 *  - jitter in `resetsAt` does not start a "new window": the first reset time seen is kept as the window id;
 *  - within a window, a lower utilization that arrives within 2 minutes is out-of-order noise and ignored.
 */
export function mergeReading(prev: StoredReading | undefined, next: StoredReading): StoredReading {
  if (!prev) return next;
  if (next.observedAt < prev.observedAt) return prev;
  const prevActive = prev.resetsAt === undefined ? true : prev.resetsAt > next.observedAt - JITTER_MS;

  if (next.resetsAt === undefined) {
    // e.g. a banner without a time: keep what we know, raise severity, and preserve higher-trust source when status does not rise.
    if (!prevActive) return next;
    const raises = severity[next.status] > severity[prev.status];
    const trustSource = raises || SOURCE_RANK[next.source] >= SOURCE_RANK[prev.source] ? next.source : prev.source;
    return {
      ...prev,
      status: severity[next.status] >= severity[prev.status] ? next.status : prev.status,
      utilization: next.utilization ?? prev.utilization,
      observedAt: raises || SOURCE_RANK[next.source] >= SOURCE_RANK[prev.source] ? next.observedAt : prev.observedAt,
      source: trustSource,
    };
  }

  const same = prev.resetsAt !== undefined && Math.abs(prev.resetsAt - next.resetsAt) <= JITTER_MS;
  if (!same) return next;

  const stale =
    next.utilization !== undefined &&
    prev.utilization !== undefined &&
    next.utilization < prev.utilization &&
    next.observedAt - prev.observedAt < 120_000;
  return { ...next, resetsAt: prev.resetsAt, utilization: stale ? prev.utilization : next.utilization, status: stale ? prev.status : next.status };
}

export function applySignal(store: LimitStore, signal: LimitSignal, observedAt: number): LimitStore {
  const latest = { ...store.latest };
  for (const r of signal.readings) {
    latest[r.window] = mergeReading(latest[r.window], { ...r, observedAt, source: signal.source });
  }
  return { ...store, latest };
}

/** Sessions as claude.ai defines the 5h limit: a session starts at the first message and lasts 5 hours. */
function currentSession(sent: number[], now: number, len: number): { start: number; count: number } | null {
  const sorted = [...sent].sort((a, b) => a - b);
  let start: number | null = null;
  let count = 0;
  for (const t of sorted) {
    if (t > now) break;
    if (start === null || t >= start + len) {
      start = t;
      count = 0;
    }
    count++;
  }
  return start !== null && start + len > now ? { start, count } : null;
}

export function computeSnapshot(store: LimitStore, now: number): LimitSnapshot {
  const windows = {} as Record<LimitWindowId, WindowSnapshot>;
  for (const w of ['5h', '7d'] as const) {
    const len = WINDOW_MS[w];
    const r = store.latest[w];
    const base = { window: w, resetsInMs: null as number | null, ageMs: null as number | null };

    let localSent = store.sent;
    if (r) {
      const active = r.resetsAt === undefined ? now - r.observedAt < (r.source === 'dom-banner' ? SOFT_BANNER_MS : len) : r.resetsAt > now;
      if (active) {
        const percent =
          r.status === 'exceeded' ? 100 : r.utilization !== undefined && Number.isFinite(r.utilization)
            ? Math.min(100, Math.max(0, Math.round(r.utilization * 100))) : null;
        const from = r.resetsAt !== undefined ? r.resetsAt - len : r.observedAt;
        windows[w] = {
          ...base,
          state: 'live',
          status: r.status,
          percent,
          resetsAt: r.resetsAt ?? null,
          resetsInMs: r.resetsAt !== undefined ? r.resetsAt - now : null,
          source: r.source,
          ageMs: now - r.observedAt,
          messages: store.sent.filter((t) => t >= from && t <= now).length,
        };
        continue;
      }
      // A passed reset does not establish the current account usage. If this browser has
      // observed newer sends, show their count until another server reading arrives.
      const newerSends = store.sent.filter((t) => t >= (r.resetsAt ?? r.observedAt + len));
      if (!newerSends.length) {
        windows[w] = { ...base, state: 'idle', status: 'ok', percent: null, resetsAt: null, source: r.source, ageMs: now - r.observedAt, messages: 0 };
        continue;
      }
      if (w === '5h') localSent = newerSends;
    }

    // No server data: estimate the reset from local message times. The percent stays unknown.
    const session =
      w === '5h'
        ? currentSession(localSent, now, len)
        : (() => {
            const inWeek = localSent.filter((t) => t > now - len && t <= now);
            return inWeek.length ? { start: Math.min(...inWeek), count: inWeek.length } : null;
          })();
    windows[w] = session
      ? { ...base, state: 'estimate', status: 'ok', percent: null,
          resetsAt: w === '5h' ? session.start + len : null, resetsInMs: w === '5h' ? session.start + len - now : null,
          source: 'local', messages: session.count }
      : { ...base, state: 'nodata', status: 'ok', percent: null, resetsAt: null, source: null, messages: 0 };
  }
  return { now, windows };
}
