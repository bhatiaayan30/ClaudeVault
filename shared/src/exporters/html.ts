// Articulated by Ayan Bhatia

import { parseMarkdown, type Block, type Inline } from '../md/parse';
import type { Conversation } from '../types';
import { formatStamp } from './markdown';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const inline = (c: Inline[]): string =>
  c.map((n) => {
    switch (n.t) {
      case 'text': return esc(n.v);
      case 'code': return `<code>${esc(n.v)}</code>`;
      case 'math': return `<span class="math${n.display ? ' display' : ''}">${esc(n.v)}</span>`;
      case 'strong': return `<strong>${inline(n.c)}</strong>`;
      case 'em': return `<em>${inline(n.c)}</em>`;
      case 'del': return `<del>${inline(n.c)}</del>`;
      case 'link': return `<a href="${esc(n.href)}" rel="noopener noreferrer">${inline(n.c)}</a>`;
      case 'br': return '<br>';
    }
  }).join('');

function blocks(bs: Block[]): string {
  return bs.map((b) => {
    switch (b.t) {
      case 'heading': { const l = Math.min(b.level + 2, 6); return `<h${l}>${inline(b.c)}</h${l}>`; }
      case 'para': return `<p>${inline(b.c)}</p>`;
      case 'code': return `<pre><code${b.lang ? ` class="language-${esc(b.lang)}"` : ''}>${esc(b.v)}</code></pre>`;
      case 'math': return `<div class="math display">${esc(b.v)}</div>`;
      case 'quote': return `<blockquote>${blocks(b.c)}</blockquote>`;
      case 'hr': return '<hr>';
      case 'list': {
        const tag = b.ordered ? 'ol' : 'ul';
        return `<${tag}${b.ordered && b.start !== 1 ? ` start="${b.start}"` : ''}>${b.items.map((i) => `<li>${blocks(i)}</li>`).join('')}</${tag}>`;
      }
      case 'table':
        return `<div class="scroll"><table><thead><tr>${b.head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
  }).join('\n');
}

const CSS = `:root{color-scheme:light dark;--bg:#fff;--ink:#14181f;--muted:#556070;--line:#d5dae1;--user:#eef4fa;--code:#f3f5f8}
@media(prefers-color-scheme:dark){:root{--bg:#12151a;--ink:#e8ecf1;--muted:#9aa6b6;--line:#323a46;--user:#1b2530;--code:#1b2028}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:820px;margin:0 auto;padding:32px 20px 64px}h1{font-size:1.7rem;margin:0 0 4px}.meta{color:var(--muted);margin:0 0 28px;font-size:.9rem}
.turn{border:1px solid var(--line);border-radius:10px;padding:14px 18px;margin:0 0 16px;overflow-wrap:anywhere}.turn.user{background:var(--user)}
.who{font-size:.8rem;font-weight:650;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin:0 0 6px}
pre{background:var(--code);border:1px solid var(--line);border-radius:8px;padding:12px;overflow:auto;font-size:.88rem}code{font-family:ui-monospace,Menlo,Consolas,monospace}
p code,li code,td code{background:var(--code);padding:1px 5px;border-radius:4px}blockquote{margin:0 0 1em;padding-left:14px;border-left:3px solid var(--line);color:var(--muted)}
.scroll{overflow-x:auto}table{border-collapse:collapse;margin:0 0 1em}th,td{border:1px solid var(--line);padding:6px 10px;text-align:left}
.math{font-family:ui-monospace,Menlo,Consolas,monospace}.math.display{display:block;margin:0 0 1em;white-space:pre-wrap}a{color:#1f5f8b}
figure.asset{margin:0 0 12px}figure.asset img{max-width:100%;height:auto;border-radius:8px;border:1px solid var(--line)}figure.asset figcaption{font-size:.82rem;color:var(--muted)}
@media(prefers-color-scheme:dark){a{color:#8cc0e8}}@media print{body{background:#fff;color:#000}.turn{break-inside:avoid-page;border-color:#bbb;background:#fff}pre{white-space:pre-wrap}main{padding:0}}`;

export interface HtmlRenderOptions {
  /** Optional map of validated sourceUrl -> fetched base64 image data for `data:` embedding. */
  assets?: Map<string, { mimeType: string; base64: string }>;
}

const ALLOWED_IMG_MIME = /^image\/(png|jpeg|webp|gif|svg\+xml)$/i;

/**
 * One self-contained HTML file: no scripts, no external requests (the CSP meta forbids them),
 * light/dark aware and print-ready. Raster/SVG images are embedded via `data:` URIs only when provided.
 */
export function renderHtml(c: Conversation, opts: HtmlRenderOptions = {}): string {
  const turns = c.messages.map((m) => {
    const stamp = formatStamp(m.createdAt);
    const imgs = (m.attachments ?? []).flatMap((a) => {
      if (!a.sourceUrl || !opts.assets) return [];
      const fetched = opts.assets.get(a.sourceUrl);
      if (!fetched || !ALLOWED_IMG_MIME.test(fetched.mimeType)) return [];
      return [`<figure class="asset"><img src="data:${esc(fetched.mimeType)};base64,${fetched.base64}" alt="${esc(a.name)}"><figcaption>${esc(a.name)}</figcaption></figure>`];
    }).join('\n');
    return `<section class="turn ${m.role}"><p class="who">${m.role === 'user' ? 'Human' : 'Claude'}${stamp ? ` · ${esc(stamp)}` : ''}</p>\n${imgs}${imgs ? '\n' : ''}${blocks(parseMarkdown(m.markdown))}</section>`;
  });
  const meta = [c.model, `${c.messages.length} messages`, c.createdAt ? `started ${c.createdAt.slice(0, 10)}` : undefined, `exported ${c.exportedAt.slice(0, 10)}`].filter(Boolean).join(' · ');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>${esc(c.title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
<h1>${esc(c.title)}</h1>
<p class="meta">${esc(meta)}</p>
${turns.join('\n')}
</main>
</body>
</html>
`;
}
