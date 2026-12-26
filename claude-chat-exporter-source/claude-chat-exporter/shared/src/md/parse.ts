// Articulated by Ayan Bhatia

/**
 * Small Markdown parser for the HTML, DOCX and plain-text exporters. It understands what Claude writes
 * (headings, paragraphs, fenced code, lists, quotes, tables, math, emphasis, links) and nothing more. Raw HTML in
 * the source is always treated as text, so exported HTML can never run scripts from a conversation.
 */
export type Inline =
  | { t: 'text'; v: string }
  | { t: 'code'; v: string }
  | { t: 'math'; v: string; display: boolean }
  | { t: 'strong' | 'em' | 'del'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] }
  | { t: 'br' };

export type Block =
  | { t: 'heading'; level: number; c: Inline[] }
  | { t: 'para'; c: Inline[] }
  | { t: 'code'; lang: string; v: string }
  | { t: 'math'; v: string }
  | { t: 'quote'; c: Block[] }
  | { t: 'list'; ordered: boolean; start: number; items: Block[][] }
  | { t: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { t: 'hr' };

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const HR = /^ {0,3}([-*_])(?: *\1){2,} *$/;
const LIST = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)*\|?\s*$/;

const indentOf = (l: string): number => l.length - l.trimStart().length;
const safeHref = (h: string): string | null => (/^(https?:|mailto:)/i.test(h.trim()) ? h.trim() : null);

function splitRow(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  const t = line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\' && t[i + 1] === '|') { cur += '|'; i++; }
    else if (t[i] === '|') { cells.push(cur.trim()); cur = ''; }
    else cur += t[i];
  }
  cells.push(cur.trim());
  return cells;
}

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out: Block[] = [];
  let i = 0;

  const startsBlock = (l: string, next?: string): boolean =>
    FENCE.test(l) || HEADING.test(l) || HR.test(l) || /^ {0,3}>/.test(l) || LIST.test(l) ||
    /^ {0,3}\$\$\s*$/.test(l) || (l.includes('|') && next !== undefined && TABLE_SEP.test(next) && next.includes('-'));

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    const f = FENCE.exec(line);
    if (f) {
      const ch = f[1][0], len = f[1].length, buf: string[] = [];
      i++;
      while (i < lines.length) {
        const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(lines[i]);
        if (close && close[1][0] === ch && close[1].length >= len) { i++; break; }
        buf.push(lines[i++]);
      }
      out.push({ t: 'code', lang: f[2], v: buf.join('\n') });
      continue;
    }
    if (/^ {0,3}\$\$\s*$/.test(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^ {0,3}\$\$\s*$/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push({ t: 'math', v: buf.join('\n') });
      continue;
    }
    const h = HEADING.exec(line);
    if (h) { out.push({ t: 'heading', level: h[1].length, c: parseInline(h[2]) }); i++; continue; }
    if (HR.test(line)) { out.push({ t: 'hr' }); i++; continue; }

    if (/^ {0,3}>/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i])) buf.push(lines[i++].replace(/^ {0,3}> ?/, ''));
      out.push({ t: 'quote', c: parseMarkdown(buf.join('\n')) });
      continue;
    }

    const li = LIST.exec(line);
    if (li) {
      const ordered = /\d/.test(li[2]);
      const baseIndent = li[1].length;
      const items: Block[][] = [];
      const start = ordered ? parseInt(li[2], 10) : 1;
      while (i < lines.length) {
        const m = LIST.exec(lines[i]);
        if (!m || m[1].length !== baseIndent || /\d/.test(m[2]) !== ordered) break;
        const contentIndent = baseIndent + m[2].length + 1;
        const body = [m[3]];
        i++;
        while (i < lines.length) {
          const l = lines[i];
          if (!l.trim()) {
            const nxt = lines.slice(i + 1).find((x) => x.trim());
            if (nxt !== undefined && indentOf(nxt) >= contentIndent) { body.push(''); i++; continue; }
            break;
          }
          if (indentOf(l) >= contentIndent) { body.push(l.slice(contentIndent)); i++; continue; }
          break;
        }
        items.push(parseMarkdown(body.join('\n')));
        while (i < lines.length && !lines[i].trim() && LIST.test(lines.slice(i + 1).find((x) => x.trim()) ?? '') && indentOf(lines.slice(i + 1).find((x) => x.trim())!) === baseIndent) i++;
      }
      out.push({ t: 'list', ordered, start, items });
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const head = splitRow(line).map(parseInline);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(splitRow(lines[i++]).map(parseInline));
      out.push({ t: 'table', head, rows });
      continue;
    }

    const para = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i], lines[i + 1])) para.push(lines[i++]);
    out.push({ t: 'para', c: parseInline(para.join('\n')) });
  }
  return out;
}

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let buf = '';
  let i = 0;
  const flush = (): void => { if (buf) { out.push({ t: 'text', v: buf }); buf = ''; } };
  const closeOf = (marker: string, from: number): number => {
    for (let j = from; j <= s.length - marker.length; j++) {
      if (s[j] === '\\') { j++; continue; }
      if (s.startsWith(marker, j)) return j;
    }
    return -1;
  };

  while (i < s.length) {
    const ch = s[i];
    if (ch === '\\' && i + 1 < s.length) {
      if (s[i + 1] === '\n') { flush(); out.push({ t: 'br' }); i += 2; continue; }
      if (/[\\`*_{}[\]()#+\-.!$<>|~]/.test(s[i + 1])) { buf += s[i + 1]; i += 2; continue; }
    }
    if (ch === '\n') {
      if (/ {2,}$/.test(buf)) { buf = buf.replace(/ +$/, ''); flush(); out.push({ t: 'br' }); } else buf += ' ';
      i++;
      continue;
    }
    if (ch === '`') {
      const run = /^`+/.exec(s.slice(i))![0];
      const end = s.indexOf(run, i + run.length);
      if (end > 0 && s[end + run.length] !== '`') {
        flush();
        out.push({ t: 'code', v: s.slice(i + run.length, end).replace(/\n/g, ' ').replace(/^ (.*) $/, '$1') });
        i = end + run.length;
        continue;
      }
      buf += run; i += run.length; continue;
    }
    if (ch === '$') {
      if (s.startsWith('$$', i)) {
        const end = s.indexOf('$$', i + 2);
        if (end > i + 2) { flush(); out.push({ t: 'math', v: s.slice(i + 2, end).trim(), display: true }); i = end + 2; continue; }
      } else {
        const end = closeOf('$', i + 1);
        const body = end > 0 ? s.slice(i + 1, end) : '';
        if (end > i + 1 && !body.includes('\n') && !/^\s|\s$/.test(body) && !/^\d[\d,.]*$/.test(body)) {
          flush(); out.push({ t: 'math', v: body, display: false }); i = end + 1; continue;
        }
      }
    }
    let matched = false;
    for (const [marker, t] of [['**', 'strong'], ['__', 'strong'], ['~~', 'del']] as const) {
      if (s.startsWith(marker, i) && !/\s/.test(s[i + 2] ?? ' ') && (marker !== '__' || !/\w/.test(s[i - 1] ?? ' '))) {
        const end = closeOf(marker, i + 2);
        if (end > i + 2) {
          flush();
          out.push({ t, c: parseInline(s.slice(i + 2, end)) });
          i = end + 2;
          matched = true;
          break;
        }
      }
    }
    if (matched) continue;
    if ((ch === '*' || ch === '_') && !s.startsWith(ch + ch, i) && !/\s/.test(s[i + 1] ?? ' ') && (ch === '*' || !/\w/.test(s[i - 1] ?? ' '))) {
      let end = -1;
      for (let j = i + 1; j < s.length; j++) {
        if (s[j] === '\\') { j++; continue; }
        if (s[j] === ch && s[j + 1] !== ch && s[j - 1] !== ch && !/\s/.test(s[j - 1]) && (ch === '*' || !/\w/.test(s[j + 1] ?? ' '))) { end = j; break; }
      }
      if (end > i + 1) { flush(); out.push({ t: 'em', c: parseInline(s.slice(i + 1, end)) }); i = end + 1; continue; }
    }
    if (ch === '[') {
      let depth = 0, close = -1;
      for (let j = i; j < s.length; j++) {
        if (s[j] === '\\') { j++; continue; }
        if (s[j] === '[') depth++;
        else if (s[j] === ']' && --depth === 0) { close = j; break; }
      }
      if (close > 0 && s[close + 1] === '(') {
        let d = 0, end = -1;
        for (let j = close + 1; j < s.length; j++) {
          if (s[j] === '(') d++;
          else if (s[j] === ')' && --d === 0) { end = j; break; }
        }
        if (end > 0) {
          const href = safeHref(s.slice(close + 2, end).trim().split(/\s+/)[0]);
          const c = parseInline(s.slice(i + 1, close));
          flush();
          if (href) out.push({ t: 'link', href, c }); else out.push(...c);
          i = end + 1;
          continue;
        }
      }
    }
    if (ch === '<') {
      const m = /^<((?:https?:\/\/|mailto:)[^>\s]+)>/.exec(s.slice(i));
      if (m) { flush(); out.push({ t: 'link', href: m[1], c: [{ t: 'text', v: m[1] }] }); i += m[0].length; continue; }
    }
    buf += ch;
    i++;
  }
  flush();
  return out;
}

export function inlineText(c: Inline[]): string {
  return c.map((n) => (n.t === 'text' || n.t === 'code' ? n.v : n.t === 'math' ? (n.display ? `$$${n.v}$$` : `$${n.v}$`) : n.t === 'br' ? '\n' : inlineText(n.c))).join('');
}
