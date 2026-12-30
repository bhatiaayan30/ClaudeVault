import 'regenerator-runtime/runtime';
import { PDFArray, PDFDocument, PDFName, PDFString, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { formatStamp, inlineText, parseMarkdown, type Block, type Conversation, type Inline } from '@claude-vault/shared';

export interface PdfProgress {
  done: number;
  total: number;
}

export interface PdfOptions {
  onProgress?: (p: PdfProgress) => void;
}

type Face = { font: PDFFont; chars: Set<number> };
type GlyphInfo = { font: PDFFont; text: string; widthAt1: number };
type Run = { font: PDFFont; text: string };
type StyledToken = { text: string; size: number; color: RGB; code?: boolean; href?: string };

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 48;
const BOTTOM = 54;
const CONTENT_W = PAGE_W - MARGIN * 2;

const INK = rgb(0.09, 0.14, 0.2);
const MUTED = rgb(0.32, 0.39, 0.46);
const ACCENT = rgb(0.04, 0.35, 0.28); // matches the emerald brand palette
const CODE_BG = rgb(0.93, 0.96, 0.95);
const CODE_BORDER = rgb(0.04, 0.35, 0.28);
const RULE = rgb(0.82, 0.87, 0.86);
const LINK_COLOR = rgb(0.07, 0.37, 0.55);

const collectCodePoints = (c: Conversation): Set<number> => {
  const cps = new Set<number>();
  const add = (s: string) => {
    for (const ch of s) cps.add(ch.codePointAt(0)!);
  };
  add(c.title || 'Claude conversation');
  if (c.model) add(c.model);
  add('You · Claude Page 0123456789 of • — - : () [] U+');
  for (const m of c.messages) add(m.markdown);
  return cps;
};

/** Generate a rich, searchable, paginated PDF from Markdown AST with lazy font subsetting and O(N) glyph caching. */
export async function createConversationPdf(
  c: Conversation,
  fontBytes: Uint8Array[],
  opts: PdfOptions = {},
): Promise<Uint8Array> {
  if (!fontBytes.length) throw new Error('At least one PDF font is required.');
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(c.title || 'Claude conversation');
  pdf.setCreator('Claude Vault');

  // Embed only font subsets that actually cover characters in this conversation (always keep index 0 as fallback).
  const usedCodePoints = collectCodePoints(c);
  const faces: Face[] = [];
  for (let i = 0; i < fontBytes.length; i++) {
    const font = await pdf.embedFont(fontBytes[i], { subset: true });
    const chars = new Set(font.getCharacterSet());
    if (i === 0) {
      faces.push({ font, chars });
      continue;
    }
    let needed = false;
    for (const cp of usedCodePoints) {
      if (chars.has(cp) && !faces.some((f) => f.chars.has(cp))) {
        needed = true;
        break;
      }
    }
    if (needed) faces.push({ font, chars });
  }

  // O(1) cached glyph lookup + unit-size width memoization (eliminates repeated font scanning and prefix re-measuring).
  const glyphCache = new Map<number, GlyphInfo>();
  const asciiCache: Array<GlyphInfo | undefined> = new Array(128);
  const glyphOf = (ch: string): GlyphInfo => {
    const cp = ch.codePointAt(0)!;
    if (cp < 128 && asciiCache[cp]) return asciiCache[cp]!;
    const cached = glyphCache.get(cp);
    if (cached) return cached;
    const face = faces.find((f) => f.chars.has(cp));
    const font = (face ?? faces[0]).font;
    const text = face ? ch : `[U+${cp.toString(16).toUpperCase()}]`;
    const widthAt1 = font.widthOfTextAtSize(text, 1);
    const info: GlyphInfo = { font, text, widthAt1 };
    if (cp < 128) asciiCache[cp] = info;
    else glyphCache.set(cp, info);
    return info;
  };

  const widthOf = (text: string, size: number): number => {
    let total = 0;
    for (const ch of text) total += glyphOf(ch).widthAt1;
    return total * size;
  };

  const runsOf = (text: string): Run[] => {
    const out: Run[] = [];
    for (const ch of text) {
      const g = glyphOf(ch);
      const last = out[out.length - 1];
      if (last?.font === g.font) last.text += g.text;
      else out.push({ font: g.font, text: g.text });
    }
    return out;
  };

  const addLinkAnnot = (p: PDFPage, x: number, yBottom: number, w: number, h: number, href: string): void => {
    if (!/^https?:|^mailto:/i.test(href) || w <= 0 || h <= 0) return;
    const annot = pdf.context.register(
      pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [x, yBottom, x + w, yBottom + h],
        Border: [0, 0, 0],
        A: { Type: 'Action', S: 'URI', URI: PDFString.of(href) },
      }),
    );
    const existing = p.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (existing) {
      existing.push(annot);
    } else {
      p.node.set(PDFName.of('Annots'), pdf.context.obj([annot]));
    }
  };

  let page!: PDFPage;
  let y = 0;
  const newPage = (): void => {
    page = pdf.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - MARGIN;
  };
  newPage();

  const ensureSpace = (needed: number): void => {
    if (y - needed < BOTTOM) newPage();
  };

  const drawTextAt = (text: string, xStart: number, baselineY: number, size: number, color: RGB): number => {
    let x = xStart;
    for (const r of runsOf(text)) {
      page.drawText(r.text, { x, y: baselineY, size, font: r.font, color });
      x += widthOf(r.text, size);
    }
    return x;
  };

  const wrapPlain = (text: string, size: number, color: RGB, indent = 0): void => {
    const maxW = Math.max(80, CONTENT_W - indent);
    const lineH = size * 1.42;
    for (const para of text.replace(/\t/g, '    ').split(/\r?\n/)) {
      if (!para) { y -= size * 0.65; continue; }
      let line = '';
      let lineW = 0;
      for (const word of para.match(/\s+|\S+/gu) ?? []) {
        const w = widthOf(word, size);
        if (lineW + w <= maxW) {
          line += word;
          lineW += w;
          continue;
        }
        if (line.trim()) {
          ensureSpace(lineH);
          drawTextAt(line.trimEnd(), MARGIN + indent, y - size, size, color);
          y -= lineH;
        }
        line = '';
        lineW = 0;
        if (!word.trim()) continue;
        if (w <= maxW) {
          line = word;
          lineW = w;
          continue;
        }
        for (const ch of word) {
          const cw = glyphOf(ch).widthAt1 * size;
          if (line && lineW + cw > maxW) {
            ensureSpace(lineH);
            drawTextAt(line, MARGIN + indent, y - size, size, color);
            y -= lineH;
            line = '';
            lineW = 0;
          }
          line += ch;
          lineW += cw;
        }
      }
      if (line.trim()) {
        ensureSpace(lineH);
        drawTextAt(line.trimEnd(), MARGIN + indent, y - size, size, color);
        y -= lineH;
      }
    }
  };

  const flattenInlines = (nodes: Inline[], size: number, baseColor: RGB, href?: string): StyledToken[] => {
    const out: StyledToken[] = [];
    for (const n of nodes) {
      switch (n.t) {
        case 'text': out.push({ text: n.v, size, color: href ? LINK_COLOR : baseColor, href }); break;
        case 'code': out.push({ text: n.v, size: Math.max(8, size - 0.8), color: ACCENT, code: true, href }); break;
        case 'math': out.push({ text: n.display ? n.v : `$${n.v}$`, size: Math.max(8, size - 0.4), color: INK, href }); break;
        case 'br': out.push({ text: '\n', size, color: baseColor }); break;
        case 'strong': out.push(...flattenInlines(n.c, size, ACCENT, href)); break;
        case 'em': out.push(...flattenInlines(n.c, size, baseColor, href)); break;
        case 'del': out.push(...flattenInlines(n.c, size, MUTED, href)); break;
        case 'link': out.push(...flattenInlines(n.c, size, LINK_COLOR, n.href)); break;
      }
    }
    return out;
  };

  const renderInlines = (nodes: Inline[], size: number, color: RGB, indent = 0): void => {
    const tokens = flattenInlines(nodes, size, color);
    const maxW = Math.max(80, CONTENT_W - indent);
    const lineH = size * 1.45;
    let x = MARGIN + indent;
    let baselineDirty = false;
    ensureSpace(lineH);

    const flushLine = () => {
      y -= lineH;
      x = MARGIN + indent;
      baselineDirty = false;
      ensureSpace(lineH);
    };

    for (const tok of tokens) {
      if (tok.text === '\n') {
        flushLine();
        continue;
      }
      for (const word of tok.text.match(/\s+|\S+/gu) ?? []) {
        const w = widthOf(word, tok.size);
        if (x + w > MARGIN + indent + maxW && baselineDirty) {
          if (!word.trim()) { flushLine(); continue; }
          flushLine();
        }
        if (tok.code && word.trim()) {
          page.drawRectangle({ x: x - 1.5, y: y - tok.size - 2, width: w + 3, height: tok.size + 4, color: CODE_BG });
        }
        if (w <= maxW) {
          drawTextAt(word, x, y - tok.size, tok.size, tok.color);
          if (tok.href && word.trim()) {
            addLinkAnnot(page, x, y - tok.size - 2, w, tok.size + 3, tok.href);
            page.drawLine({ start: { x, y: y - tok.size - 1.5 }, end: { x: x + w, y: y - tok.size - 1.5 }, thickness: 0.4, color: LINK_COLOR });
          }
          x += w;
          if (word.trim()) baselineDirty = true;
        } else {
          for (const ch of word) {
            const cw = glyphOf(ch).widthAt1 * tok.size;
            if (x + cw > MARGIN + indent + maxW && baselineDirty) flushLine();
            drawTextAt(ch, x, y - tok.size, tok.size, tok.color);
            x += cw;
            baselineDirty = true;
          }
        }
      }
    }
    if (baselineDirty) y -= lineH;
  };

  const renderBlocks = (blocks: Block[], indent = 0, quote = false): void => {
    for (const b of blocks) {
      switch (b.t) {
        case 'heading': {
          const size = [15.5, 14, 12.5, 11.5, 11, 10.5][Math.min(b.level - 1, 5)];
          ensureSpace(size * 3); // avoid orphaned headings
          y -= 4;
          renderInlines(b.c, size, ACCENT, indent);
          y -= 3;
          break;
        }
        case 'para': {
          const startY = y;
          renderInlines(b.c, 10.2, quote ? MUTED : INK, indent);
          if (quote && y < startY) {
            page.drawLine({ start: { x: MARGIN + indent - 8, y: startY }, end: { x: MARGIN + indent - 8, y: y + 4 }, thickness: 1.5, color: RULE });
          }
          y -= 5;
          break;
        }
        case 'code': {
          const codeSize = 8.8;
          const lineH = codeSize * 1.42;
          const innerIndent = indent + 10;
          const lines = b.v.replace(/\t/g, '    ').split('\n');
          if (b.lang) {
            ensureSpace(lineH * 2);
            page.drawRectangle({ x: MARGIN + indent, y: y - lineH - 2, width: CONTENT_W - indent, height: lineH + 4, color: CODE_BG });
            page.drawLine({ start: { x: MARGIN + indent, y: y + 2 }, end: { x: MARGIN + indent, y: y - lineH - 2 }, thickness: 2, color: CODE_BORDER });
            drawTextAt(b.lang.toUpperCase(), MARGIN + innerIndent, y - codeSize, 7.6, MUTED);
            y -= lineH + 2;
          }
          for (const rawLine of lines) {
            const segments: string[] = [];
            let cur = '';
            let curW = 0;
            const maxW = Math.max(80, CONTENT_W - innerIndent - 6);
            if (!rawLine) segments.push('');
            else {
              for (const ch of rawLine) {
                const cw = glyphOf(ch).widthAt1 * codeSize;
                if (cur && curW + cw > maxW) { segments.push(cur); cur = ''; curW = 0; }
                cur += ch;
                curW += cw;
              }
              if (cur) segments.push(cur);
            }
            for (const seg of segments) {
              ensureSpace(lineH + 2);
              page.drawRectangle({ x: MARGIN + indent, y: y - lineH, width: CONTENT_W - indent, height: lineH, color: CODE_BG });
              page.drawLine({ start: { x: MARGIN + indent, y }, end: { x: MARGIN + indent, y: y - lineH }, thickness: 2, color: CODE_BORDER });
              if (seg) drawTextAt(seg, MARGIN + innerIndent, y - codeSize, codeSize, INK);
              y -= lineH;
            }
          }
          y -= 7;
          break;
        }
        case 'math':
          wrapPlain(b.v, 9.6, INK, indent + 14);
          y -= 6;
          break;
        case 'quote':
          renderBlocks(b.c, indent + 14, true);
          break;
        case 'hr':
          ensureSpace(14);
          y -= 4;
          page.drawLine({ start: { x: MARGIN + indent, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.6, color: RULE });
          y -= 8;
          break;
        case 'list':
          b.items.forEach((item, idx) => {
            const marker = b.ordered ? `${b.start + idx}.` : '•';
            ensureSpace(15);
            drawTextAt(marker, MARGIN + indent, y - 10.2, 10.2, ACCENT);
            renderBlocks(item, indent + 16, quote);
          });
          y -= 3;
          break;
        case 'table': {
          const allRows = [b.head, ...b.rows];
          const cols = Math.max(...allRows.map((r) => r.length), 1);
          const colW = (CONTENT_W - indent) / cols;
          const cellSize = 8.8;
          allRows.forEach((row, rIdx) => {
            const cellTexts = Array.from({ length: cols }, (_, ci) => (row[ci] ? inlineText(row[ci]) : ''));
            const rowH = Math.max(16, cellSize * 1.65);
            ensureSpace(rowH);
            if (rIdx === 0) {
              page.drawRectangle({ x: MARGIN + indent, y: y - rowH, width: CONTENT_W - indent, height: rowH, color: CODE_BG });
            }
            page.drawLine({ start: { x: MARGIN + indent, y: y - rowH }, end: { x: PAGE_W - MARGIN, y: y - rowH }, thickness: 0.5, color: RULE });
            cellTexts.forEach((t, ci) => {
              let clipped = t;
              while (clipped.length > 1 && widthOf(clipped, cellSize) > colW - 8) clipped = clipped.slice(0, -1);
              if (clipped !== t && clipped.length > 1) clipped = clipped.slice(0, -1) + '…';
              drawTextAt(clipped, MARGIN + indent + ci * colW + 4, y - cellSize - 3, cellSize, rIdx === 0 ? ACCENT : INK);
            });
            y -= rowH;
          });
          y -= 8;
          break;
        }
      }
    }
  };

  // Document header
  wrapPlain(c.title || 'Claude conversation', 19, ACCENT);
  y -= 4;
  const metaParts = [c.model, `${c.messages.length} messages`, formatStamp(c.createdAt)].filter(Boolean).join(' · ');
  wrapPlain(metaParts, 9.5, MUTED);
  y -= 8;

  for (let i = 0; i < c.messages.length; i++) {
    const m = c.messages[i];
    ensureSpace(52);
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.7, color: RULE });
    y -= 10;
    const stamp = formatStamp(m.createdAt);
    wrapPlain(`${m.role === 'user' ? 'You' : 'Claude'}${stamp ? ` · ${stamp}` : ''}`, 10.8, ACCENT);
    y -= 4;
    renderBlocks(parseMarkdown(m.markdown));
    y -= 10;
    opts.onProgress?.({ done: i + 1, total: c.messages.length });
  }

  // Running header (pages 2+) and page numbers
  const pages = pdf.getPages();
  const shortTitle = (c.title || 'Claude conversation').slice(0, 60);
  pages.forEach((p, i) => {
    if (i > 0) {
      const tw = widthOf(shortTitle, 8);
      p.drawText(shortTitle, { x: Math.max(MARGIN, PAGE_W - MARGIN - tw), y: PAGE_H - 28, size: 8, font: faces[0].font, color: MUTED });
    }
    const label = `Page ${i + 1} of ${pages.length}`;
    p.drawText(label, { x: MARGIN, y: 26, size: 8.5, font: faces[0].font, color: MUTED });
  });

  return pdf.save();
}
