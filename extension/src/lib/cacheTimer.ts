import type { LimitStore } from '@claude-vault/shared';

const RETAIN_MS = 2 * 60 * 60_000;
const MAX_CHATS = 128;

/** Store only the most recent local send time for each chat. */
export function recordCacheActivity(store: LimitStore, id: string, at: number): LimitStore {
  const entries = Object.entries({ ...store.cacheActivity, [id.toLowerCase()]: at })
    .filter(([, time]) => Number.isFinite(time) && time <= at && at - time < RETAIN_MS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_CHATS);
  return { ...store, cacheActivity: Object.fromEntries(entries) };
}

export function cacheRemaining(at: number | undefined, minutes: 5 | 60, now: number): number | null {
  if (at === undefined || !Number.isFinite(at) || at > now) return null;
  return Math.max(0, at + minutes * 60_000 - now);
}

export function formatCacheTime(ms: number): string {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
