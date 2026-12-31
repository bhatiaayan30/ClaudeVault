// Articulated by Ayan Bhatia

import browser from 'webextension-polyfill';
import {
  ApiError, DEFAULT_FILENAME_TEMPLATE, ExportError, MESSAGE_SELECTOR, applySignal, conversationFromApi, conversationIdFromUrl,
  fetchConversation, fetchConversationList, detectLimitBanner, dumpSkeleton, touchesMessage, fetchUsage, loadConversation,
  parseUsageEndpoint, recordSent, renderFilename, renderMarkdown, safeSameOriginAssetUrl, saveTextFile, showToast,
  type LimitSignal, type PageEnv,
} from '@claude-vault/shared';
import { parseBridgeEvent } from '../lib/bridge';
import { KEY_LIMITS, KEY_SETTINGS, type CceRequest, type CceResponse, type Settings } from '../lib/protocol';
import { loadSettings, loadStore, updateStore } from '../lib/storage';
import { cacheRemaining, formatCacheTime, recordCacheActivity } from '../lib/cacheTimer';

declare global {
  interface Window {
    __cceLoaded?: boolean;
  }
}

/** Stable isolated-world fetch wrapper so orgId caching works across requests without touching the page-world interceptor. */
const isolatedFetch: typeof fetch = (...a) => window.fetch(...a);
const env = (): PageEnv => ({ document, location, fetch: isolatedFetch });

const recordSignal = (signal: LimitSignal): Promise<void> => updateStore((s) => applySignal(s, signal, Date.now()));

const MAX_ASSET_BYTES = 10 * 1024 * 1024;
const ALLOWED_ASSET_MIME = /^(?:image\/(?:png|jpeg|webp|gif|svg\+xml)|application\/pdf|application\/json|text\/[a-z0-9.+-]+)$/i;

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

async function fetchAssetSameOrigin(rawUrl: string): Promise<{ base64: string; mimeType: string }> {
  const safe = safeSameOriginAssetUrl(rawUrl, location.origin);
  if (!safe) throw new ExportError('Refused non-claude.ai or insecure asset URL.');
  const res = await isolatedFetch(safe, { method: 'GET', credentials: 'include' });
  if (!res.ok) throw new ApiError(`Asset fetch failed (HTTP ${res.status}).`, res.status);
  if (res.url && !safeSameOriginAssetUrl(res.url, location.origin)) {
    throw new ExportError('Asset redirected off-origin and was blocked.');
  }
  const mimeType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_ASSET_MIME.test(mimeType)) throw new ExportError(`Unsupported asset type: ${mimeType || 'unknown'}.`);
  const len = Number(res.headers.get('content-length'));
  if (Number.isFinite(len) && len > MAX_ASSET_BYTES) throw new ExportError('Asset exceeds 10 MB limit.');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > MAX_ASSET_BYTES) throw new ExportError('Asset exceeds 10 MB limit.');
  return { base64: bytesToBase64(bytes), mimeType };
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
        const result = conversationFromApi(data, { url: `${location.origin}/chat/${req.id}`, includeThinking: s.includeThinking });
        return { ok: true, data: result };
      }
      case 'CCE_FETCH_USAGE': {
        if (!(await loadSettings()).limitTracking) return { ok: true, data: { updated: false } };
        const e = env();
        const signal = parseUsageEndpoint(await fetchUsage({ fetch: e.fetch, cookie: document.cookie, origin: location.origin }));
        if (signal && !(await loadSettings()).limitTracking) return { ok: true, data: { updated: false } };
        if (signal) await recordSignal(signal);
        return { ok: true, data: { updated: !!signal } };
      }
      case 'CCE_FETCH_ASSET':
        return { ok: true, data: await fetchAssetSameOrigin(req.url) };
    }
  } catch (e) {
    return { ok: false, error: e instanceof ExportError || e instanceof Error ? e.message : String(e), status: e instanceof ApiError ? e.status : undefined };
  }
}

/* ------------------------------------------------- limit signals from the page-world interceptor */

let tracking = false;
let cacheTimerEnabled = false;
let cacheWindowMinutes: 5 | 60 = 5;
let cacheActivity: Record<string, number> = {};

function startBridge(): void {
  window.addEventListener('message', (ev) => {
    if ((!tracking && !cacheTimerEnabled) || ev.source !== window || ev.origin !== location.origin) return;
    const msg = parseBridgeEvent(ev.data);
    if (!msg) return;
    if (msg.type === 'sent') {
      const at = Date.now();
      const id = conversationIdFromUrl(location.href);
      if (cacheTimerEnabled && id) {
        cacheActivity = { ...cacheActivity, [id.toLowerCase()]: at };
        syncCacheTimer();
      }
      if (tracking || (cacheTimerEnabled && id)) void updateStore((s) => {
        const observed = tracking && msg.signal ? applySignal(s, msg.signal, at) : s;
        const next = tracking ? recordSent(observed, at) : observed;
        return cacheTimerEnabled && id ? recordCacheActivity(next, id, at) : next;
      });
    } else if (tracking) void recordSignal(msg.signal);
  });
}

/* ------------------------------------------- DOM fallback: banners claude.ai shows near a limit */

let observer: MutationObserver | null = null;
const seenBanners = new Map<string, number>();
const pendingNodes = new Set<Element>();
let flushTimer: number | undefined;
let lastFlush = 0;
const BANNER_SELECTOR = '[role="alert"],[role="dialog"],[role="status"],[data-testid*="limit"]';
const BANNER_TTL_MS = 30_000;

function pruneSeen(now: number): void {
  for (const [k, at] of seenBanners) {
    if (now - at >= BANNER_TTL_MS) seenBanners.delete(k);
  }
}

function checkBanner(el: Element): void {
  if (!el.isConnected || el.childElementCount > 30 || touchesMessage(el)) return; // a chat that only talks about limits must not move the gauge
  const text = el.textContent ?? '';
  if (text.length < 15 || text.length > 800) return;
  const reading = detectLimitBanner(text);
  if (!reading) return;
  const now = Date.now();
  const key = `${reading.window}:${reading.status}:${text.slice(0, 60)}`;
  if (now - (seenBanners.get(key) ?? 0) < BANNER_TTL_MS) return;
  seenBanners.set(key, now);
  void recordSignal({ source: 'dom-banner', readings: [reading] });
}

function flushPendingBanners(): void {
  flushTimer = undefined;
  lastFlush = Date.now();
  pruneSeen(lastFlush);
  const batch = [...pendingNodes];
  pendingNodes.clear();
  for (const el of batch) {
    if (!el.isConnected || el.closest(MESSAGE_SELECTOR)) continue;
    checkBanner(el);
    el.querySelectorAll?.(BANNER_SELECTOR).forEach(checkBanner);
  }
}

function scheduleBannerFlush(): void {
  if (flushTimer !== undefined) return;
  const wait = Math.max(0, 400 - (Date.now() - lastFlush));
  flushTimer = window.setTimeout(() => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flushPendingBanners);
    else flushPendingBanners();
  }, wait);
}

function setBannerWatcher(on: boolean): void {
  if (!on) {
    observer?.disconnect();
    observer = null;
    pendingNodes.clear();
    window.clearTimeout(flushTimer);
    flushTimer = undefined;
    return;
  }
  if (observer || !document.body) return;
  observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((n) => {
        if (n.nodeType !== 1) return;
        pendingNodes.add(n as Element);
      });
    }
    if (pendingNodes.size) scheduleBannerFlush();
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
    const name = renderFilename(s.filenameTemplate || DEFAULT_FILENAME_TEMPLATE, conversation, 'md');
    saveTextFile(document, renderMarkdown(conversation), name, 'text/markdown;charset=utf-8');
    const w = diagnostics.warnings.length;
    const statusNote = diagnostics.completeness === 'fallback' ? ' [page fallback]' : diagnostics.completeness === 'partial' ? ' [partial]' : '';
    showToast(document, `Exported ${conversation.messages.length} messages: ${name}${statusNote}${w ? ` (${w} warning${w > 1 ? 's' : ''}, see the extension popup)` : ''}`);
  } catch (e) {
    showToast(document, e instanceof ExportError ? e.message : `Export failed: ${e instanceof Error ? e.message : String(e)}`, { kind: 'error' });
  }
}

let fabEnabled = true;

function syncFloatingButton(): void {
  const show = fabEnabled && conversationIdFromUrl(location.href) !== null;
  const id = 'cce-fab-host';
  const existing = document.getElementById(id);
  if (!show) return existing?.remove();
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

function setFloatingButton(on: boolean): void {
  fabEnabled = on;
  syncFloatingButton();
  syncCacheTimer();
}

/** A compact, isolated indicator that follows the current chat as Claude navigates. */
function syncCacheTimer(): void {
  const id = conversationIdFromUrl(location.href);
  const hostId = 'cce-cache-timer-host';
  let host = document.getElementById(hostId);
  if (!cacheTimerEnabled || !id) {
    host?.remove();
    return;
  }
  if (!document.body) return;
  if (!host) {
    host = document.createElement('div');
    host.id = hostId;
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `:host{all:initial;position:fixed;right:16px;z-index:2147483000}
      span{display:block;font:600 12px system-ui,sans-serif;font-variant-numeric:tabular-nums;
      padding:7px 10px;border-radius:999px;color:#254e70;background:#f0f7ff;border:1px solid #a6c6e2;
      box-shadow:0 2px 8px rgba(0,0,0,.14)}
      @media(prefers-color-scheme:dark){span{color:#c1dfff;background:#203343;border-color:#45637a}}`;
    root.append(style, document.createElement('span'));
    document.body.append(host);
  }
  host.style.bottom = fabEnabled ? '58px' : '16px';
  const label = host.shadowRoot?.querySelector('span');
  if (!label) return;
  const remaining = cacheRemaining(cacheActivity[id.toLowerCase()], cacheWindowMinutes, Date.now());
  const value = remaining === null ? '—' : remaining === 0 ? 'elapsed' : formatCacheTime(remaining);
  const text = `Cache est. · ${value}`;
  if (label.textContent !== text) label.textContent = text;
  host.title = `Estimated ${cacheWindowMinutes}-minute window since the last observed send in this chat. Actual cache expiry may differ.`;
}

/* ------------------------------------------------------------------------------------- startup */

function applySettings(s: Settings): void {
  tracking = s.limitTracking;
  cacheTimerEnabled = s.cacheTimer;
  cacheWindowMinutes = s.cacheWindowMinutes;
  // Keep send observation available when only the cache timer is enabled.
  document.documentElement.setAttribute('data-cce-limits', s.limitTracking ? 'on' : s.cacheTimer ? 'cache' : 'off');
  syncCacheTimer();
  setBannerWatcher(s.limitTracking);
  setFloatingButton(s.floatingButton);
}

const HANDLED = new Set<string>(['CCE_LOAD', 'CCE_SKELETON', 'CCE_FETCH_USAGE', 'CCE_LIST', 'CCE_FETCH_CONV', 'CCE_FETCH_ASSET']);

if (!window.__cceLoaded) {
  window.__cceLoaded = true;
  browser.runtime.onMessage.addListener((message: unknown) => {
    const req = message as CceRequest | undefined;
    return req && HANDLED.has(req.type) ? handle(req) : undefined;
  });
  startBridge();
  void loadStore().then((s) => { cacheActivity = s.cacheActivity ?? {}; syncCacheTimer(); });
  void loadSettings().then(applySettings);
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY_SETTINGS]) void loadSettings().then(applySettings);
    if (area === 'local' && changes[KEY_LIMITS]) void loadStore().then((s) => {
      cacheActivity = s.cacheActivity ?? {};
      syncCacheTimer();
    });
  });
  let lastHref = location.href;
  const checkRoute = () => {
    if (location.href !== lastHref) {
      lastHref = location.href;
      syncFloatingButton();
    }
    syncCacheTimer();
  };
  window.addEventListener('popstate', checkRoute);
  window.addEventListener('hashchange', checkRoute);
  window.setInterval(checkRoute, 1000);
}
