// Articulated by Ayan Bhatia

import browser from 'webextension-polyfill';
import { ApiError } from '@claude-vault/shared';
import type { CceRequest, CceResponse } from './protocol';

export async function activeTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

/**
 * The tab to work on: normally the active tab. Opening `popup.html?tab=claude` in its own tab (handy for
 * development and automated tests) pins it to the first claude.ai tab instead.
 */
export async function targetTab() {
  if (new URLSearchParams(location.search).get('tab') === 'claude') {
    const [t] = await browser.tabs.query({ url: 'https://claude.ai/*' });
    return t;
  }
  return activeTab();
}

export function isClaudeUrl(url?: string): boolean {
  return !!url && /^https:\/\/claude\.ai\//.test(url);
}

/** Ask the content script; if the tab predates the install, inject it and retry once. */
export async function requestFromTab<T>(tabId: number, req: CceRequest): Promise<T> {
  const send = () => browser.tabs.sendMessage(tabId, req) as Promise<CceResponse<T> | undefined>;
  let res: CceResponse<T> | undefined;
  try {
    res = await send();
  } catch {
    await browser.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    res = await send();
  }
  if (!res) throw new Error('The page did not respond. Reload the tab and try again.');
  if (!res.ok) throw new ApiError(res.error, res.status);
  return res.data;
}

/** The claude.ai tab to read from: the active one if there is one, else the first. */
export async function findClaudeTab() {
  const tabs = await browser.tabs.query({ url: 'https://claude.ai/*' });
  return tabs.find((t) => t.active) ?? tabs[0];
}
