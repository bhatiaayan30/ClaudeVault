// Articulated by Ayan Bhatia

import browser from 'webextension-polyfill';
import { emptyStore, type LimitStore } from '@cce/shared';
import { DEFAULT_SETTINGS, KEY_LIMITS, KEY_SETTINGS, type Settings } from './protocol';

export async function loadSettings(): Promise<Settings> {
  const got = await browser.storage.local.get(KEY_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...(got[KEY_SETTINGS] as Partial<Settings> | undefined) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await loadSettings()), ...patch };
  await browser.storage.local.set({ [KEY_SETTINGS]: next });
  return next;
}

/** Only timestamps and numbers live here, never conversation text. */
export async function loadStore(): Promise<LimitStore> {
  const got = (await browser.storage.local.get(KEY_LIMITS))[KEY_LIMITS] as Partial<LimitStore> | undefined;
  if (!got || got.v !== 1 || !Array.isArray(got.sent) || typeof got.latest !== 'object') return emptyStore();
  return got as LimitStore;
}

let queue: Promise<unknown> = Promise.resolve();

/** Serialised read-modify-write so bursts of events in one tab cannot clobber each other. */
export function updateStore(fn: (s: LimitStore) => LimitStore): Promise<void> {
  const run = queue.then(async () => {
    await browser.storage.local.set({ [KEY_LIMITS]: fn(await loadStore()) });
  });
  queue = run.catch(() => undefined);
  return run.catch(() => undefined);
}
