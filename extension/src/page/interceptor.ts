// Articulated by Ayan Bhatia

/**
 * Runs in the PAGE's own JavaScript world (manifest `world: "MAIN"`, document_start) so it can observe
 * claude.ai's fetch/XHR calls. It never changes a request or response and never reads conversation text:
 * it only looks at (a) the status of API calls, (b) `message_limit` events / limit frames in reply streams,
 * (c) the usage endpoint, and (d) the body of 429 responses. Results go to the content script through
 * window.postMessage, and nothing leaves the browser.
 */
import { ConnectLimitScanner, SseLimitScanner, parseLimitErrorBody, parseLimitHeaders, parseUsageEndpoint, withRetryAfter } from '@claude-vault/shared';
import { BRIDGE_SOURCE, type InterceptorMessage } from '../lib/bridge';

type Kind = 'completion' | 'perform' | 'timeline' | 'usage' | 'api';
type TaggedXhr = XMLHttpRequest & { __cce?: { method: string; url: string } };

declare global {
  interface Window {
    __cceInterceptor?: boolean;
  }
}

(function install(): void {
  if (window.__cceInterceptor) return;
  window.__cceInterceptor = true;
  // A DOM attribute is visible to every JS world, so the self-test can confirm this script is really running.
  const mark = (): boolean => {
    if (!document.documentElement) return false;
    document.documentElement.setAttribute('data-cce-interceptor', 'ready');
    return true;
  };
  if (!mark()) {
    // At the very start of loading the <html> element may not exist yet; wait for it.
    const wait = new MutationObserver(() => mark() && wait.disconnect());
    wait.observe(document, { childList: true });
  }

  const MAX_BODY = 64 * 1024;
  const PENDING_TTL_MS = 60_000;
  let pendingSends: number[] = [];
  const prunePending = (now: number) => { pendingSends = pendingSends.filter((t) => now - t < PENDING_TTL_MS); };

  const post = (payload: InterceptorMessage): void => window.postMessage({ source: BRIDGE_SOURCE, v: 1, payload }, window.location.origin);
  const enabled = (): boolean => document.documentElement?.getAttribute('data-cce-limits') !== 'off';

  function classify(rawUrl: string, method: string): Kind | null {
    let u: URL;
    try {
      u = new URL(rawUrl, location.href);
    } catch {
      return null;
    }
    if (u.origin !== location.origin) return null;
    const p = u.pathname;
    const post_ = method.toUpperCase() === 'POST';
    if (/^\/api\/organizations\/[^/]+\/chat_conversations\/[^/]+\/(?:retry_)?completion$/.test(p)) return post_ ? 'completion' : null;
    if (p.includes('/claudeai-rpc/')) return p.endsWith('/StreamTimeline') ? 'timeline' : p.endsWith('/PerformAction') ? 'perform' : 'api';
    if (/^\/api\/organizations\/[^/]+\/usage$/.test(p)) return method.toUpperCase() === 'GET' ? 'usage' : null;
    return p.startsWith('/api/') ? 'api' : null;
  }

  async function pump(res: Response, onChunk: (c: Uint8Array) => void): Promise<void> {
    const reader = res.body?.getReader();
    if (!reader) return;
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done || !value) return;
      total += value.length;
      onChunk(value);
      if (total > 8 * 1024 * 1024) {
        void reader.cancel().catch(() => undefined);
        return;
      }
    }
  }

  const signalFrom429 = (text: string, retryAfter: string | null): void => {
    const s = parseLimitErrorBody(text.slice(0, MAX_BODY), Date.now());
    if (s) post({ type: 'signal', signal: withRetryAfter(s, retryAfter, Date.now()) });
  };

  const signalFromHeaders = (get: (name: string) => string | null): void => {
    const s = parseLimitHeaders(get, Date.now());
    if (s) post({ type: 'signal', signal: s });
  };

  function handleFetch(kind: Kind, res: Response): void {
    signalFromHeaders((n) => res.headers.get(n));
    if (res.status === 429) {
      const retryAfter = res.headers.get('retry-after');
      void res.clone().text().then((t) => signalFrom429(t, retryAfter)).catch(() => undefined);
      return;
    }
    if (!res.ok) return;
    if (kind === 'completion') {
      post({ type: 'sent' });
      const sse = new SseLimitScanner();
      void pump(res.clone(), (c) => sse.push(c, Date.now()).forEach((signal) => post({ type: 'signal', signal }))).catch(() => undefined);
    } else if (kind === 'perform') {
      const now = Date.now();
      prunePending(now);
      pendingSends.push(now);
    } else if (kind === 'timeline') {
      const connect = new ConnectLimitScanner();
      let counted = false;
      void pump(res.clone(), (c) => {
        const now = Date.now();
        for (const r of connect.push(c, now)) {
          post({ type: 'signal', signal: r.signal });
        }
        // A successful reply may contain no limit frame. Count each observed
        // send once independently so local estimates still work on Free.
        if (connect.hasReply && !counted) {
          prunePending(now);
          if (pendingSends.length) {
            pendingSends.shift();
            counted = true;
            post({ type: 'sent' });
          }
        }
      }).catch(() => undefined);
    } else if (kind === 'usage') {
      void res.clone().json().then((j: unknown) => {
        const s = parseUsageEndpoint(j);
        if (s) post({ type: 'signal', signal: s });
      }).catch(() => undefined);
    }
  }

  const nativeFetch = window.fetch;
  window.fetch = function (this: unknown, ...args: Parameters<typeof fetch>): Promise<Response> {
    const promise = nativeFetch.apply(this, args);
    try {
      if (enabled()) {
        const [input, init] = args;
        const isReq = typeof Request !== 'undefined' && input instanceof Request;
        const kind = classify(isReq ? input.url : String(input), init?.method ?? (isReq ? input.method : 'GET'));
        if (kind) promise.then((res) => { try { handleFetch(kind, res); } catch { /* never break the page */ } }, () => undefined);
      }
    } catch {
      /* never break the page */
    }
    return promise;
  };

  const proto = XMLHttpRequest.prototype;
  const nativeOpen = proto.open as (...a: unknown[]) => void;
  const nativeSend = proto.send;
  proto.open = function (this: TaggedXhr, method: string, url: string | URL, ...rest: unknown[]): void {
    this.__cce = { method, url: String(url) };
    nativeOpen.call(this, method, url, ...rest);
  } as typeof proto.open;
  proto.send = function (this: TaggedXhr, body?: Document | XMLHttpRequestBodyInit | null): void {
    try {
      const meta = this.__cce;
      const kind = meta && enabled() ? classify(meta.url, meta.method) : null;
      if (kind) {
        this.addEventListener('loadend', () => {
          try {
            const text = this.responseType === '' || this.responseType === 'text' ? this.responseText : '';
            signalFromHeaders((n) => this.getResponseHeader(n));
            if (this.status === 429) signalFrom429(text, this.getResponseHeader('retry-after'));
            else if (kind === 'usage' && this.status === 200) {
              const s = parseUsageEndpoint(JSON.parse(text));
              if (s) post({ type: 'signal', signal: s });
            }
          } catch {
            /* ignore */
          }
        });
      }
    } catch {
      /* never break the page */
    }
    nativeSend.call(this, body);
  };
})();
