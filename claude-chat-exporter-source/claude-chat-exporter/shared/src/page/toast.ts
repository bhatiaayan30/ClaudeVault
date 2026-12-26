// Articulated by Ayan Bhatia

const HOST_ID = 'cce-toast-host';

/** Small, self-contained notification (shadow DOM, so claude.ai's styles cannot touch it). */
export function showToast(doc: Document, message: string, opts: { kind?: 'info' | 'error'; ms?: number } = {}): void {
  const { kind = 'info', ms = 4000 } = opts;
  let host = doc.getElementById(HOST_ID);
  if (!host) {
    host = doc.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'all:initial;position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:2147483647;';
    host.attachShadow({ mode: 'open' });
    doc.documentElement.append(host);
  }
  const root = host.shadowRoot!;
  root.replaceChildren();
  const style = doc.createElement('style');
  style.textContent = `
    .t{font:14px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;padding:10px 16px;border-radius:8px;max-width:min(90vw,420px);
       background:#14181f;color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.25);border:1px solid #3a4452}
    .t.error{background:#7a1f1f;border-color:#a33}
    @media (prefers-color-scheme:dark){.t{background:#e8ecf1;color:#14181f;border-color:#b8c0cc}.t.error{background:#ffd9d9;color:#5c0f0f;border-color:#d66}}`;
  const el = doc.createElement('div');
  el.className = `t ${kind}`;
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  el.textContent = message;
  root.append(style, el);
  setTimeout(() => {
    if (root.contains(el)) root.replaceChildren();
  }, ms);
}
