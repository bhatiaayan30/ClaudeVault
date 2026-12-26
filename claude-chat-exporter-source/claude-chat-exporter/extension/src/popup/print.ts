// Articulated by Ayan Bhatia

import browser from 'webextension-polyfill';
import { PRINT_KEY } from '../lib/export';

/** Receives the generated HTML (our own escaped output), prints it, and forgets it. */
void (async () => {
  const area = (browser.storage as unknown as { session?: typeof browser.storage.local }).session ?? browser.storage.local;
  const got = await area.get(PRINT_KEY);
  await area.remove(PRINT_KEY);
  const html = got[PRINT_KEY];
  if (typeof html !== 'string') {
    document.body.textContent = 'Nothing to print. Open the extension on a Claude chat and choose PDF again.';
    return;
  }
  document.open();
  document.write(html);
  document.close();
  setTimeout(() => window.print(), 300);
})();
