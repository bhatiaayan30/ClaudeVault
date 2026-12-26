// Articulated by Ayan Bhatia

import type { CodeBlock } from './types';

/** Rough, model-agnostic estimate (~4 chars per token). Good enough for sizing, not billing. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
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
