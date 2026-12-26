// Articulated by Ayan Bhatia

import type { ArtifactRef } from './types';
import { fence } from './markdown-utils';

/**
 * DOM -> Markdown converter. Works on any DOM implementation (browser, jsdom) and has no
 * dependencies. It is intentionally independent of Claude's class names: it only knows HTML
 * semantics plus three Claude-specific conventions (KaTeX math, code-block language labels,
 * artifact cards).
 */

export interface ConvertOptions {
  /** Used to resolve relative links, e.g. "https://claude.ai". */
  baseUrl?: string;
}

export interface ConvertResult {
  markdown: string;
  artifacts: ArtifactRef[];
}

interface Ctx {
  base?: string;
  artifacts: ArtifactRef[];
}

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

const SKIP_TAGS = new Set([
  'button', 'svg', 'script', 'style', 'noscript', 'template', 'textarea',
  'select', 'canvas', 'iframe', 'audio', 'video',
]);

const CONTAINER_TAGS = new Set([
  'p', 'div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'nav',
  'figure', 'figcaption', 'details', 'summary', 'dl', 'dt', 'dd', 'form',
  'fieldset', 'address', 'li',
]);

const BLOCK_TAGS = new Set([
  ...CONTAINER_TAGS, 'ul', 'ol', 'pre', 'table', 'blockquote', 'hr',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
]);

const LIST_START = /^(?:[-*+]|\d+[.)])\s/;

export function elementToMarkdown(root: Element, opts: ConvertOptions = {}): ConvertResult {
  const ctx: Ctx = { base: opts.baseUrl, artifacts: [] };
  const blocks = renderBlocks(root, ctx);
  const markdown = blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  return { markdown, artifacts: ctx.artifacts };
}

/**
 * User messages are rendered by Claude as pre-wrapped plain text, so we keep their text
 * exactly as typed instead of interpreting it as HTML.
 */
export function elementToPlainText(root: Element): string {
  const parts: string[] = [];
  const walk = (node: Node): void => {
    if (node.nodeType === TEXT_NODE) {
      parts.push(node.nodeValue ?? '');
      return;
    }
    if (node.nodeType !== ELEMENT_NODE) return;
    const el = node as Element;
    if (shouldSkip(el)) return;
    if (el.localName === 'br') {
      parts.push('\n');
      return;
    }
    const block = BLOCK_TAGS.has(el.localName);
    if (block && parts.length) parts.push('\n\n');
    el.childNodes.forEach(walk);
    if (block) parts.push('\n\n');
  };
  root.childNodes.forEach(walk);
  return parts
    .join('')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* ------------------------------------------------------------------ blocks */

function renderBlocks(parent: Node, ctx: Ctx, hint?: string): string[] {
  const out: string[] = [];
  let run: Node[] = [];
  let langHint = hint;

  const flush = (): void => {
    if (!run.length) return;
    const md = tidyInline(renderInlineNodes(run, ctx));
    run = [];
    if (md) out.push(escapeLineStart(md));
  };

  for (const node of Array.from(parent.childNodes)) {
    if (node.nodeType === TEXT_NODE) {
      run.push(node);
      continue;
    }
    if (node.nodeType !== ELEMENT_NODE) continue;
    const el = node as Element;
    if (shouldSkip(el)) continue;
    const tag = el.localName;

    if (isMathDisplay(el)) {
      flush();
      out.push(`$$\n${texOf(el)}\n$$`);
      continue;
    }
    if (isArtifactCard(el)) {
      flush();
      out.push(artifactBlock(el, ctx));
      continue;
    }
    if (!BLOCK_TAGS.has(tag)) {
      run.push(el);
      continue;
    }

    flush();

    const label = codeLabel(el);
    if (label) {
      langHint = label;
      continue;
    }

    if (tag === 'pre') {
      out.push(renderPre(el, langHint));
      langHint = undefined;
    } else if (tag === 'hr') {
      out.push('---');
    } else if (/^h[1-6]$/.test(tag)) {
      const text = tidyInline(renderInlineNodes(Array.from(el.childNodes), ctx)).replace(/\s*\n\s*/g, ' ');
      if (text) out.push(`${'#'.repeat(Number(tag[1]))} ${text}`);
    } else if (tag === 'ul' || tag === 'ol') {
      const list = renderList(el, ctx);
      if (list) out.push(list);
    } else if (tag === 'table') {
      const table = renderTable(el, ctx);
      if (table) out.push(table);
    } else if (tag === 'blockquote') {
      const inner = renderBlocks(el, ctx).join('\n\n');
      if (inner) out.push(inner.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n'));
    } else {
      out.push(...renderBlocks(el, ctx, langHint));
      langHint = undefined;
    }
  }
  flush();
  return out;
}

function renderPre(pre: Element, hint?: string): string {
  const code = pre.querySelector('code');
  const classes = `${code?.getAttribute('class') ?? ''} ${pre.getAttribute('class') ?? ''}`;
  const m = /(?:^|\s)(?:language|lang)-(\S+)/.exec(classes);
  const lang = (m?.[1] ?? pre.getAttribute('data-language') ?? hint ?? '').toLowerCase();
  const raw = (code ?? pre).textContent ?? '';
  const text = raw.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/\n+$/, '');
  return fence(text, /^[\w+#.-]+$/.test(lang) ? lang : '');
}

/**
 * Claude renders the code language as a small label element right before the <pre>.
 * Returns the language if `el` looks like such a label.
 */
function codeLabel(el: Element): string | null {
  if (el.localName !== 'div' && el.localName !== 'span') return null;
  // Skip siblings with no visible text (e.g. the copy-button wrapper) between label and <pre>.
  let next = el.nextElementSibling;
  while (next && next.localName !== 'pre' && !next.querySelector('pre') && (shouldSkip(next) || !visibleText(next, '').trim())) {
    next = next.nextElementSibling;
  }
  if (!next || !(next.localName === 'pre' || next.querySelector('pre'))) return null;
  if (el.querySelector('pre, p, ul, ol, table, h1, h2, h3, h4, h5, h6')) return null;
  const text = visibleText(el, '').trim();
  return /^[\w+#.-]{1,24}$/.test(text) ? text.toLowerCase() : null;
}

function renderList(list: Element, ctx: Ctx): string {
  const ordered = list.localName === 'ol';
  let n = ordered ? parseInt(list.getAttribute('start') ?? '1', 10) || 1 : 0;
  const items: string[] = [];
  for (const li of Array.from(list.children)) {
    if (li.localName !== 'li') continue;
    const marker = ordered ? `${n++}. ` : '- ';
    const blocks = renderBlocks(li, ctx);
    const body = blocks.reduce((acc, b, i) => (i === 0 ? b : `${acc}${LIST_START.test(b) ? '\n' : '\n\n'}${b}`), '');
    const [first = '', ...rest] = body.split('\n');
    const pad = ' '.repeat(marker.length);
    items.push([marker + first, ...rest.map((l) => (l ? pad + l : ''))].join('\n').trimEnd());
  }
  return items.join('\n');
}

function renderTable(table: Element, ctx: Ctx): string {
  const rows = Array.from(table.querySelectorAll('tr')).filter((tr) => tr.closest('table') === table);
  const grid = rows.map((tr) =>
    Array.from(tr.children)
      .filter((c) => c.localName === 'th' || c.localName === 'td')
      .map((cell) =>
        renderBlocks(cell, ctx).join('<br>').replace(/\n/g, '<br>').replace(/\|/g, '\\|'),
      ),
  );
  if (!grid.length) return '';
  const cols = Math.max(...grid.map((r) => r.length));
  const pad = (r: string[]): string[] => [...r, ...Array<string>(cols - r.length).fill('')];
  const [head, ...body] = grid.map(pad);
  const line = (r: string[]): string => `| ${r.join(' | ')} |`;
  return [line(head), line(head.map(() => '---')), ...body.map(line)].join('\n');
}

/* ----------------------------------------------------------------- inlines */

function renderInlineNodes(nodes: Iterable<Node>, ctx: Ctx): string {
  let s = '';
  for (const n of nodes) s += renderInline(n, ctx);
  return s;
}

function renderInline(node: Node, ctx: Ctx): string {
  if (node.nodeType === TEXT_NODE) {
    return escapeText((node.nodeValue ?? '').replace(/[\t\n\r\f ]+/g, ' '));
  }
  if (node.nodeType !== ELEMENT_NODE) return '';
  const el = node as Element;
  if (shouldSkip(el)) return '';
  if (isMathDisplay(el)) return `$$${texOf(el)}$$`;
  if (isMathInline(el)) return `$${texOf(el)}$`;

  const inner = (): string => renderInlineNodes(Array.from(el.childNodes), ctx);

  switch (el.localName) {
    case 'br':
      return '  \n';
    case 'strong':
    case 'b':
      return wrapMark(inner(), '**');
    case 'em':
    case 'i':
      return wrapMark(inner(), '*');
    case 'del':
    case 's':
    case 'strike':
      return wrapMark(inner(), '~~');
    case 'code':
      return inlineCode(el.textContent ?? '');
    case 'sup':
      return wrapTag(inner(), 'sup');
    case 'sub':
      return wrapTag(inner(), 'sub');
    case 'a': {
      const text = tidyInline(inner()).replace(/[[\]]/g, '\\$&');
      const href = resolveHref(el.getAttribute('href'), ctx.base);
      if (!href) return text;
      return text ? `[${text}](${href})` : `<${href}>`;
    }
    case 'img': {
      const alt = (el.getAttribute('alt') ?? '').trim();
      const src = el.getAttribute('src') ?? '';
      return /^https?:/i.test(src) ? `![${alt}](${src})` : alt ? `*[image: ${alt}]*` : '';
    }
    case 'input':
      return el.getAttribute('type') === 'checkbox'
        ? el.hasAttribute('checked') || (el as HTMLInputElement).checked ? '[x] ' : '[ ] '
        : '';
    case 'pre':
      return `\n\n${renderPre(el)}\n\n`;
    default:
      return BLOCK_TAGS.has(el.localName) ? ` ${inner()} ` : inner();
  }
}

function wrapMark(inner: string, mark: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner);
  if (!m || !m[2]) return inner;
  return `${m[1]}${mark}${m[2]}${mark}${m[3]}`;
}

function wrapTag(inner: string, tag: string): string {
  const t = inner.trim();
  return t ? `<${tag}>${t}</${tag}>` : '';
}

function inlineCode(text: string): string {
  const s = text.replace(/\n/g, ' ');
  if (!s.trim()) return '';
  const runs = (s.match(/`+/g) ?? []).map((r) => r.length);
  let n = 1;
  while (runs.includes(n)) n++;
  const f = '`'.repeat(n);
  const pad = /^`|`$/.test(s) ? ' ' : '';
  return `${f}${pad}${s}${pad}${f}`;
}

function resolveHref(href: string | null, base?: string): string | null {
  const h = href?.trim();
  if (!h || h.startsWith('#')) return null;
  let abs: string;
  try {
    const u = new URL(h, base);
    if (!/^(https?|mailto):$/.test(u.protocol)) return null;
    abs = /^[a-z][a-z0-9+.-]*:/i.test(h) ? h : u.href;
  } catch {
    return null;
  }
  return abs.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
}

/* -------------------------------------------------------------------- math */

function isMathDisplay(el: Element): boolean {
  return el.classList.contains('katex-display');
}

function isMathInline(el: Element): boolean {
  return el.classList.contains('katex');
}

function texOf(el: Element): string {
  const ann = el.querySelector('annotation[encoding="application/x-tex"]');
  const tex = ann?.textContent ?? el.getAttribute('data-latex') ?? el.querySelector('.katex-html')?.textContent ?? el.textContent ?? '';
  return tex.trim();
}

/* --------------------------------------------------------------- artifacts */

function isArtifactCard(el: Element): boolean {
  return el.matches('.artifact-block-cell, [class*="artifact-block"], [data-testid="artifact-block"]');
}

function artifactBlock(el: Element, ctx: Ctx): string {
  const title =
    visibleText(el, '\n')
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? 'Untitled artifact';
  ctx.artifacts.push({ title });
  return `> **Artifact:** ${title}`;
}

/* ----------------------------------------------------------------- helpers */

function shouldSkip(el: Element): boolean {
  return SKIP_TAGS.has(el.localName) || el.hasAttribute('hidden') || el.classList.contains('sr-only');
}

function visibleText(node: Node, sep: string): string {
  const parts: string[] = [];
  const walk = (n: Node): void => {
    if (n.nodeType === TEXT_NODE) parts.push(n.nodeValue ?? '');
    else if (n.nodeType === ELEMENT_NODE && !shouldSkip(n as Element)) n.childNodes.forEach(walk);
  };
  walk(node);
  return parts.join(sep);
}

function escapeText(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/[`*$<]/g, '\\$&')
    .replace(/(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])/g, '\\_');
}

/** Stop plain text from accidentally becoming a heading, quote or list. */
function escapeLineStart(s: string): string {
  return s
    .replace(/^( {0,3})(#{1,6})(\s)/gm, '$1\\$2$3')
    .replace(/^( {0,3})([>+-])(\s|$)/gm, '$1\\$2$3')
    .replace(/^( {0,3})(\d+)([.)])(\s)/gm, '$1$2\\$3$4');
}

function tidyInline(s: string): string {
  return s
    .replace(/\u00a0/g, ' ')
    .replace(/(\S) {2,}(?=\S)/g, '$1 ')
    .replace(/\n[ \t]+/g, '\n')
    .trim();
}
