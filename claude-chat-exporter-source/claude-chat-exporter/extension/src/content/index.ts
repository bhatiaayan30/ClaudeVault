// Articulated by Ayan Bhatia

import browser from 'webextension-polyfill';
import {
  ApiError, DEFAULT_FILENAME_TEMPLATE, ExportError, applySignal, conversationFromApi, fetchConversation, fetchConversationList, computeSnapshot, detectLimitBanner, dumpSkeleton, touchesMessage, fetchUsage, loadConversation,
  parseUsageEndpoint, recordSent, renderFilename, renderMarkdown, saveTextFile, selfTestApi, showToast, type Check, type LimitSignal, type PageEnv,
} from '@cce/shared';
import { parseBridgeEvent } from '../lib/bridge';
import { KEY_SETTINGS, type CceRequest, type CceResponse, type Settings } from '../lib/protocol';
import { loadSettings, loadStore, updateStore } from '../lib/storage';

declare global {
  interface Window {
    __cceLoaded?: boolean;
  }
}

/** Isolated-world fetch is the browser's own, so our API calls are never seen by the page-world interceptor. */
const env = (): PageEnv => ({ document, location, fetch: (...a) => window.fetch(...a) });

const recordSignal = (signal: LimitSignal): Promise<void> => updateStore((s) => applySignal(s, signal, Date.now()));

/** Contract Guard: the API checks plus the checks only this script can do (watcher alive, storage, data received). */
async function selfTest() {
  const { checks, shapes } = await selfTestApi(env());
  const extra: Check[] = [];
  const watcher = document.documentElement.getAttribute('data-cce-interceptor') === 'ready';
  extra.push({ id: 'interceptor', label: 'Page-side limit watcher running', status: watcher ? 'pass' : 'fail', detail: watcher ? 'Installed in this page.' : 'Not running in this tab. Reload the claude.ai tab once (needed after installing or updating).' });
  try {
    const key = 'cce.selftest';
    await browser.storage.local.set({ [key]: Date.now() });
    const ok = key in (await browser.storage.local.get(key));
    await browser.storage.local.remove(key);
    extra.push({ id: 'storage', label: 'Local storage works', status: ok ? 'pass' : 'fail', detail: ok ? 'Read and write succeeded.' : 'Could not read back what was written.' });
  } catch (e) {
    extra.push({ id: 'storage', label: 'Local storage works', status: 'fail', detail: e instanceof Error ? e.message : String(e) });
  }
  const s = await loadSettings();
  const snap = computeSnapshot(await loadStore(), Date.now());
  const live = (['5h', '7d'] as const).filter((w) => snap.windows[w].state === 'live');
  extra.push({
    id: 'limits-data', label: 'Usage data received',
    status: !s.limitTracking ? 'warn' : live.length ? 'pass' : 'warn',
    detail: !s.limitTracking ? 'Usage tracking is switched off in Settings.' : live.length ? `Live readings for: ${live.join(', ')}.` : 'No limit data yet. Press Refresh, or send a message in Claude.',
  });
  return { checks: [...checks, ...extra], shapes };
}

/* ---------------------------------------------------------------- messages from the popup */

async function handle(req: CceRequest): Promise<CceResponse<unknown>> {
  try {
    switch (req.type) {
      case 'CCE_LOAD': {
        const s = await loadSettings();
        return { ok: true, data: await loadConversation(env(), { includeThinking: s.includeThinking }) };
      }
      case 'CCE_SKELETON':
        return { ok: true, data: dumpSkeleton(document.body) };
      case 'CCE_SELFTEST':
        return { ok: true, data: await selfTest() };
      case 'CCE_LIST': {
        const e = env();
        return { ok: true, data: await fetchConversationList({ fetch: e.fetch, cookie: document.cookie, origin: location.origin }) };
      }
      case 'CCE_FETCH_CONV': {
        // The id goes into a URL path, so accept nothing but a UUID.
        if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(req.id)) throw new ExportError('Not a conversation id.');
        const e = env();
        const s = await loadSettings();
        const data = await fetchConversation({ fetch: e.fetch, cookie: document.cookie, origin: location.origin }, req.id);
        return { ok: true, data: conversationFromApi(data, { url: `${location.origin}/chat/${req.id}`, includeThinking: s.includeThinking }).conversation };
      }
      case 'CCE_FETCH_USAGE': {
        const e = env();
        const signal = parseUsageEndpoint(await fetchUsage({ fetch: e.fetch, cookie: document.cookie, origin: location.origin }));
        if (signal) await recordSignal(signal);
        return { ok: true, data: { updated: !!signal } };
      }
    }
  } catch (e) {
    return { ok: false, error: e instanceof ExportError || e instanceof Error ? e.message : String(e), status: e instanceof ApiError ? e.status : undefined };
  }
}

/* ------------------------------------------------- limit signals from the page-world interceptor */

let tracking = true;

function startBridge(): void {
  window.addEventListener('message', (ev) => {
    if (!tracking || ev.source !== window || ev.origin !== location.origin) return;
    const msg = parseBridgeEvent(ev.data);
    if (!msg) return;
    if (msg.type === 'sent') void updateStore((s) => recordSent(s, Date.now()));
    else void recordSignal(msg.signal);
  });
}

/* ------------------------------------------- DOM fallback: banners claude.ai shows near a limit */

let observer: MutationObserver | null = null;
const seenBanners = new Map<string, number>();
const BANNER_SELECTOR = '[role="alert"],[role="dialog"],[role="status"],[data-testid*="limit"]';

function checkBanner(el: Element): void {
  if (el.childElementCount > 30 || touchesMessage(el)) return; // a chat that only talks about limits must not move the gauge
  const text = el.textContent ?? '';
  if (text.length < 15 || text.length > 800) return;
  const reading = detectLimitBanner(text);
  if (!reading) return;
  const key = `${reading.window}:${reading.status}:${text.slice(0, 60)}`;
  if (Date.now() - (seenBanners.get(key) ?? 0) < 30_000) return;
  seenBanners.set(key, Date.now());
  void recordSignal({ source: 'dom-banner', readings: [reading] });
}

function setBannerWatcher(on: boolean): void {
  if (!on) {
    observer?.disconnect();
    observer = null;
    return;
  }
  if (observer || !document.body) return;
  observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((n) => {
        if (n.nodeType !== 1) return;
        checkBanner(n as Element);
        (n as Element).querySelectorAll?.(BANNER_SELECTOR).forEach(checkBanner);
      });
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  document.querySelectorAll(BANNER_SELECTOR).forEach(checkBanner);
}

/* ---------------------------------------------------------- optional "Export MD" button on the page */

async function exportMarkdownFromPage(): Promise<void> {
  try {
    const s = await loadSettings();
    const { conversation, diagnostics } = await loadConversation(env(), { includeThinking: s.includeThinking });
    if (!conversation.messages.length) throw new ExportError('No messages found.');
    const name = renderFilename(DEFAULT_FILENAME_TEMPLATE, conversation, 'md');
    saveTextFile(document, renderMarkdown(conversation), name, 'text/markdown;charset=utf-8');
    const w = diagnostics.warnings.length;
    showToast(document, `Exported ${conversation.messages.length} messages: ${name}${w ? ` (${w} warning${w > 1 ? 's' : ''}, see the extension popup)` : ''}`);
  } catch (e) {
    showToast(document, e instanceof ExportError ? e.message : `Export failed: ${e instanceof Error ? e.message : String(e)}`, { kind: 'error' });
  }
}

function setFloatingButton(on: boolean): void {
  const id = 'cce-fab-host';
  const existing = document.getElementById(id);
  if (!on) return existing?.remove();
  if (existing || !document.body) return;
  const host = document.createElement('div');
  host.id = id;
  host.style.cssText = 'all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483000;';
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `button{font:600 13px system-ui,sans-serif;padding:8px 12px;border-radius:999px;cursor:pointer;
    background:#1f5f8b;color:#fff;border:1px solid #1f5f8b;box-shadow:0 2px 8px rgba(0,0,0,.2);opacity:.85}
    button:hover,button:focus-visible{opacity:1}button:focus-visible{outline:2px solid #8cc0e8;outline-offset:2px}
    @media (prefers-color-scheme:dark){button{background:#8cc0e8;color:#0e1319;border-color:#8cc0e8}}`;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Export MD';
  btn.title = 'Download this conversation as Markdown';
  btn.addEventListener('click', () => void exportMarkdownFromPage());
  root.append(style, btn);
  document.body.append(host);
}

/* ------------------------------------------------------------------------------------- startup */

function applySettings(s: Settings): void {
  tracking = s.limitTracking;
  // The page-world interceptor checks this attribute before it reads anything.
  document.documentElement.setAttribute('data-cce-limits', s.limitTracking ? 'on' : 'off');
  setBannerWatcher(s.limitTracking);
  setFloatingButton(s.floatingButton);
}

const HANDLED = new Set<string>(['CCE_LOAD', 'CCE_SKELETON', 'CCE_FETCH_USAGE', 'CCE_SELFTEST', 'CCE_LIST', 'CCE_FETCH_CONV']);

if (!window.__cceLoaded) {
  window.__cceLoaded = true;
  browser.runtime.onMessage.addListener((message: unknown) => {
    const req = message as CceRequest | undefined;
    return req && HANDLED.has(req.type) ? handle(req) : undefined;
  });
  startBridge();
  void loadSettings().then(applySettings);
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY_SETTINGS]) void loadSettings().then(applySettings);
  });
}
