// Articulated by Ayan Bhatia

import { useEffect } from 'react';
import browser from 'webextension-polyfill';
import { KEY_SETTINGS, type Settings } from '../lib/protocol';
import { loadSettings } from '../lib/storage';

/** Apply the user's theme preference and react immediately when changed from another extension view. */
export function useTheme(override?: Settings['theme']): void {
  useEffect(() => {
    if (override) document.documentElement.dataset.theme = override;
  }, [override]);

  useEffect(() => {
    void loadSettings().then((s) => {
      document.documentElement.dataset.theme = s.theme;
    }).catch(() => undefined);
    const onChange = (changes: Record<string, { newValue?: unknown }>, area: string): void => {
      if (area === 'local' && KEY_SETTINGS in changes) {
        const next = changes[KEY_SETTINGS].newValue as Partial<Settings> | undefined;
        if (next?.theme) document.documentElement.dataset.theme = next.theme;
      }
    };
    browser.storage.onChanged.addListener(onChange);
    return () => browser.storage.onChanged.removeListener(onChange);
  }, []);
}
