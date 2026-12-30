// Articulated by Ayan Bhatia

/**
 * Isolated-world `document_start` loader for targets that do not support manifest `world: "MAIN"`
 * (Safari, Orion). Appends the packaged `interceptor.js` as a classic `<script>` tag so it can
 * observe page-world fetch/XHR limit signals. Zero inline scripts, zero external URLs.
 */
type RuntimeApi = { runtime?: { getURL?: (path: string) => string } };

(function injectInterceptor(): void {
  const g = globalThis as { browser?: RuntimeApi; chrome?: RuntimeApi };
  const runtime = g.browser?.runtime ?? g.chrome?.runtime;
  if (!runtime || typeof runtime.getURL !== 'function') return;
  const src = runtime.getURL('interceptor.js');

  const run = (): boolean => {
    const root = document.documentElement;
    if (!root) return false;
    if (root.hasAttribute('data-cce-interceptor') || document.querySelector('script[data-cce-injected]')) {
      return true;
    }
    const script = document.createElement('script');
    script.src = src;
    script.setAttribute('data-cce-injected', '1');
    script.async = false;
    script.addEventListener('load', () => script.remove(), { once: true });
    script.addEventListener('error', () => script.remove(), { once: true });
    (document.head || root).appendChild(script);
    return true;
  };

  if (!run()) {
    const wait = new MutationObserver(() => {
      if (run()) wait.disconnect();
    });
    wait.observe(document, { childList: true });
  }
})();
