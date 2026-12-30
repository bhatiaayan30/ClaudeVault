// Articulated by Ayan Bhatia

import type { CodeBlock } from './types';

export const TOKEN_ESTIMATE_VERSION = 2;

// Segment text before estimating so code, numbers, whitespace and non-Latin scripts
// are not treated as a single run of four-character tokens.
const TOKEN_PARTS = /\r\n|[\r\n]|[^\S\r\n]+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{L}\p{M}]+|\p{N}{1,3}|[^\s\p{L}\p{M}\p{N}]+/gu;
const LATIN = /^[\p{Script=Latin}\p{M}]+$/u;
const UTF8 = new TextEncoder();

/** Local text estimate. Claude's model-specific tokenizer can produce different counts. */
export function estimateTokens(text: string): number {
  let count = 0;
  for (const match of text.matchAll(TOKEN_PARTS)) {
    const [part] = match;
    const next = (match.index ?? 0) + part.length;
    if (part === ' ' && next < text.length && !/\s/u.test(text[next])) continue;
    if (/^[^\S\r\n]+$/u.test(part)) count += Math.ceil(part.length / 4);
    else if (part === '\n' || part === '\r' || part === '\r\n') count++;
    else if (LATIN.test(part)) count += Math.ceil([...part].length / 5);
    else if (/^\p{L}[\p{L}\p{M}]*$/u.test(part)) count += Math.ceil([...part].length / 2);
    else if (/^\p{N}/u.test(part)) count++;
    else count += Math.ceil(UTF8.encode(part).length / 3);
  }
  return count;
}

const FENCE_LINE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/** Wrap code in a fence that is guaranteed to be longer than any backtick run inside it. */
export function fence(code: string, lang = ''): string {
  let longest = 2; // a loop, not Math.max(...): spreading a huge array would throw
  for (const r of code.match(/`+/g) ?? []) if (r.length > longest) longest = r.length;
  const f = '`'.repeat(longest + 1);
  return `${f}${lang}\n${code}\n${f}`;
}

/** Pull fenced code blocks out of Markdown. */
export function extractCodeBlocks(md: string): CodeBlock[] {
  const out: CodeBlock[] = [];
  let open: { ch: string; len: number; lang: string; buf: string[] } | null = null;
  for (const line of md.split('\n')) {
    const m = FENCE_LINE.exec(line);
    if (!open) {
      if (m) open = { ch: m[1][0], len: m[1].length, lang: m[2].trim().split(/\s+/)[0] ?? '', buf: [] };
      continue;
    }
    if (m && m[1][0] === open.ch && m[1].length >= open.len && m[2].trim() === '') {
      out.push({ language: open.lang, code: open.buf.join('\n') });
      open = null;
    } else {
      open.buf.push(line);
    }
  }
  if (open) out.push({ language: open.lang, code: open.buf.join('\n') });
  return out;
}

/** Unique http(s) URLs in order of appearance. */
export function extractLinks(md: string): string[] {
  const seen = new Set<string>();
  for (const m of md.matchAll(/https?:\/\/[^\s<>()[\]]+/g)) {
    seen.add(m[0].replace(/[.,;:!?'"*_]+$/, ''));
  }
  return [...seen];
}

/** Escape a URL for safe interpolation inside a Markdown `[label](url)` link destination. */
export function safeMdHref(url: string): string {
  // oxlint-disable-next-line no-control-regex -- intentional: strip control characters from link destinations
  return url.replace(/[\u0000-\u001f\u007f]/g, '').replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
}

/** Shift ATX headings down (outside fenced code), capped at h6. */
export function demoteHeadings(md: string, offset: number): string {
  if (!offset) return md;
  let open: { ch: string; len: number } | null = null;
  return md
    .split('\n')
    .map((line) => {
      const f = FENCE_LINE.exec(line);
      if (f) {
        if (!open) open = { ch: f[1][0], len: f[1].length };
        else if (f[1][0] === open.ch && f[1].length >= open.len && f[2].trim() === '') open = null;
        return line;
      }
      if (open) return line;
      const h = /^( {0,3})(#{1,6})(\s.*)$/.exec(line);
      return h ? `${h[1]}${'#'.repeat(Math.min(6, h[2].length + offset))}${h[3]}` : line;
    })
    .join('\n');
}
