// Articulated by Ayan Bhatia

import { useEffect, useState } from 'react';
import browser from 'webextension-polyfill';
import { computeSnapshot, emptyStore, type LimitSnapshot, type LimitStore } from '@claude-vault/shared';
import { KEY_LIMITS } from '../lib/protocol';
import { loadStore } from '../lib/storage';

/** Live gauge data: reads the stored readings, follows changes from open claude.ai tabs, and re-ticks for the countdown. */
export function useLimitSnapshot(): { snapshot: LimitSnapshot; store: LimitStore; loaded: boolean } {
  const [store, setStore] = useState<LimitStore>(emptyStore());
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    void loadStore().then((s) => {
      setStore(s);
      setLoaded(true);
    });
    const onChange = (changes: Record<string, unknown>, area: string): void => {
      if (area === 'local' && changes[KEY_LIMITS]) void loadStore().then(setStore);
    };
    browser.storage.onChanged.addListener(onChange as Parameters<typeof browser.storage.onChanged.addListener>[0]);
    const tick = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      browser.storage.onChanged.removeListener(onChange as Parameters<typeof browser.storage.onChanged.removeListener>[0]);
      window.clearInterval(tick);
    };
  }, []);

  return { snapshot: computeSnapshot(store, now), store, loaded };
}
