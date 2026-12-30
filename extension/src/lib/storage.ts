// Articulated by Ayan Bhatia

import browser from 'webextension-polyfill';
import { emptyStore, type LimitStore } from '@claude-vault/shared';
import { DEFAULT_SETTINGS, KEY_LIMITS, KEY_SETTINGS, type Settings } from './protocol';

export async function loadSettings(): Promise<Settings> {
  const got = await browser.storage.local.get(KEY_SETTINGS);
  const raw = { ...DEFAULT_SETTINGS, ...(got[KEY_SETTINGS] as Partial<Settings> | undefined) };
  const template = typeof raw.filenameTemplate === 'string' && raw.filenameTemplate.trim()
    ? raw.filenameTemplate.trim()
    : DEFAULT_SETTINGS.filenameTemplate;
  const maxTokens = typeof raw.contextMaxTokens === 'number' && Number.isFinite(raw.contextMaxTokens) && raw.contextMaxTokens >= 256
    ? Math.floor(raw.contextMaxTokens)
    : null;
  return { ...raw, filenameTemplate: template, contextMaxTokens: maxTokens, cacheWindowMinutes: raw.cacheWindowMinutes === 60 ? 60 : 5 };
}

/** Serialize read-modify-write across all extension contexts and open claude.ai tabs via Web Locks. */
async function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (locks?.request) return locks.request(name, fn);
  return fn();
}

let settingsQueue: Promise<unknown> = Promise.resolve();
export function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const run = settingsQueue.then(() =>
    withLock('cce-settings', async () => {
      const next = { ...(await loadSettings()), ...patch };
      await browser.storage.local.set({ [KEY_SETTINGS]: next });
      return next;
    }),
  );
  settingsQueue = run.catch(() => undefined);
  return run;
}

/** Only timestamps and numbers live here, never conversation text. */
export async function loadStore(): Promise<LimitStore> {
  const got = (await browser.storage.local.get(KEY_LIMITS))[KEY_LIMITS] as Partial<LimitStore> | undefined;
  if (!got || got.v !== 1 || !Array.isArray(got.sent) || !got.latest || typeof got.latest !== 'object' || Array.isArray(got.latest)) return emptyStore();
  return got as LimitStore;
}

let queue: Promise<unknown> = Promise.resolve();

/** Serialised cross-tab read-modify-write so bursts of events cannot clobber each other. */
export function updateStore(fn: (s: LimitStore) => LimitStore): Promise<void> {
  const run = queue.then(() =>
    withLock('cce-limits', async () => {
      await browser.storage.local.set({ [KEY_LIMITS]: fn(await loadStore()) });
    }),
  );
  queue = run.catch(() => undefined);
  return run.catch(() => undefined);
}
