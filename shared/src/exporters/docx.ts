// Articulated by Ayan Bhatia

import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, HeadingLevel, LevelFormat, Packer, Paragraph, Table,
  TableCell, TableRow, TextRun, WidthType, type ParagraphChild,
} from 'docx';
import { inlineText, parseMarkdown, type Block, type Inline } from '../md/parse';
import type { Conversation } from '../types';
import { formatStamp } from './markdown';

const MONO = 'Consolas';
type Style = { bold?: boolean; italics?: boolean; strike?: boolean };

function runs(c: Inline[], st: Style = {}): ParagraphChild[] {
  return c.flatMap((n): ParagraphChild[] => {
    switch (n.t) {
      case 'text': return [new TextRun({ text: n.v, bold: st.bold, italics: st.italics, strike: st.strike })];
      case 'code': return [new TextRun({ text: n.v, font: MONO, shading: { fill: 'EEF0F3' }, bold: st.bold, italics: st.italics })];
      case 'math': return [new TextRun({ text: n.display ? n.v : `$${n.v}$`, font: MONO, italics: true })];
      case 'br': return [new TextRun({ break: 1 })];
      case 'strong': return runs(n.c, { ...st, bold: true });
      case 'em': return runs(n.c, { ...st, italics: true });
      case 'del': return runs(n.c, { ...st, strike: true });
      case 'link': return [new ExternalHyperlink({ link: n.href, children: [new TextRun({ text: inlineText(n.c), style: 'Hyperlink', color: '1F5F8B', underline: {} })] })];
    }
  });
}

type Child = Paragraph | Table;

function toDocx(bs: Block[], orderedStarts: Set<number>, depth = 0, quote = false): Child[] {
  const out: Child[] = [];
  const indent = quote ? { left: 360 * (depth + 1) } : undefined;
  for (const b of bs) {
    switch (b.t) {
      case 'heading': {
        const levels = [HeadingLevel.HEADING_3, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6, HeadingLevel.HEADING_6];
        out.push(new Paragraph({ heading: levels[b.level - 1], children: runs(b.c), spacing: { before: 200, after: 80 } }));
        break;
      }
      case 'para':
        out.push(new Paragraph({ children: runs(b.c), spacing: { after: 120 }, indent, border: quote ? { left: { style: BorderStyle.SINGLE, size: 12, color: 'B8C0CC', space: 8 } } : undefined }));
        break;
      case 'math':
        out.push(new Paragraph({ children: [new TextRun({ text: b.v, font: MONO, italics: true })], alignment: AlignmentType.CENTER, spacing: { after: 120 } }));
        break;
      case 'code':
        b.v.split('\n').forEach((line, i, all) =>
          out.push(new Paragraph({
            children: [new TextRun({ text: line || ' ', font: MONO, size: 19 })],
            shading: { fill: 'F3F5F8' },
            spacing: { before: i === 0 ? 60 : 0, after: i === all.length - 1 ? 140 : 0 },
            indent: { left: 120 },
          })));
        break;
      case 'quote': out.push(...toDocx(b.c, orderedStarts, depth, true)); break;
      case 'hr':
        out.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'B8C0CC', space: 1 } }, spacing: { after: 120 } }));
        break;
      case 'list': {
        const numRef = b.ordered && b.start !== 1 ? `num-${b.start}` : 'num';
        if (b.ordered && b.start !== 1) orderedStarts.add(b.start);
        for (const item of b.items) {
          const kids = toDocx(item, orderedStarts, depth + 1, quote);
          if (item[0]?.t === 'code') {
            out.push(new Paragraph({ children: runsOfFirst(item), numbering: { reference: b.ordered ? numRef : 'bullet', level: Math.min(depth, 3) }, shading: { fill: 'F3F5F8' }, spacing: { after: 60 } }));
            kids.slice(item[0].v.split('\n').length).forEach((k) => out.push(k));
            continue;
          }
          kids.forEach((k, idx) => {
            if (k instanceof Paragraph && idx === 0) {
              out.push(new Paragraph({ children: runsOfFirst(item), numbering: { reference: b.ordered ? numRef : 'bullet', level: Math.min(depth, 3) }, spacing: { after: 60 } }));
            } else out.push(k);
          });
          if (!kids.length) out.push(new Paragraph({ numbering: { reference: b.ordered ? numRef : 'bullet', level: Math.min(depth, 3) } }));
        }
        break;
      }
      case 'table': {
        const row = (cells: Inline[][], head = false) =>
          new TableRow({ tableHeader: head, children: cells.map((c) => new TableCell({ children: [new Paragraph({ children: runs(c, { bold: head }) })], shading: head ? { fill: 'EEF0F3' } : undefined })) });
        out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [row(b.head, true), ...b.rows.map((r) => row(r))] }), new Paragraph({ spacing: { after: 120 } }));
        break;
      }
    }
  }
  return out;
}

/** First paragraph of a list item as runs (nested blocks follow as their own paragraphs). */
function runsOfFirst(item: Block[]): ParagraphChild[] {
  const first = item[0];
  if (first && (first.t === 'para' || first.t === 'heading')) return runs(first.c);
  if (first && first.t === 'code') {
    return first.v.split('\n').flatMap((line, i) =>
      i === 0 ? [new TextRun({ text: line || ' ', font: MONO, size: 19 })] : [new TextRun({ break: 1 }), new TextRun({ text: line || ' ', font: MONO, size: 19 })],
    );
  }
  return [];
}

/** Word document. Loaded on demand because the `docx` library is large. */
export async function renderDocx(c: Conversation): Promise<Uint8Array> {
  const orderedStarts = new Set<number>();
  const children: Child[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: c.title })] }),
    new Paragraph({ children: [new TextRun({ text: [c.model, `${c.messages.length} messages`, `exported ${c.exportedAt.slice(0, 10)}`].filter(Boolean).join(' · '), color: '556070' })], spacing: { after: 240 } }),
  ];
  for (const m of c.messages) {
    const stamp = formatStamp(m.createdAt);
    children.push(new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: m.role === 'user' ? 'Human' : 'Claude', color: m.role === 'user' ? '1F5F8B' : '14181F' }), ...(stamp ? [new TextRun({ text: `  ${stamp}`, size: 18, color: '556070' })] : [])],
      spacing: { before: 280, after: 100 },
    }));
    children.push(...toDocx(parseMarkdown(m.markdown), orderedStarts));
  }
  const level = (fmt: (typeof LevelFormat)[keyof typeof LevelFormat], text: string, n: number, start = 1) => ({
    level: n, format: fmt, text, start, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540 + n * 360, hanging: 270 } } },
  });
  const doc = new Document({
    title: c.title,
    creator: 'Claude Vault',
    numbering: { config: [
      { reference: 'bullet', levels: [0, 1, 2, 3].map((n) => level(LevelFormat.BULLET, '•', n)) },
      { reference: 'num', levels: [0, 1, 2, 3].map((n) => level(LevelFormat.DECIMAL, `%${n + 1}.`, n)) },
      ...[...orderedStarts].map((s) => ({
        reference: `num-${s}`,
        levels: [0, 1, 2, 3].map((n) => level(LevelFormat.DECIMAL, `%${n + 1}.`, n, n === 0 ? s : 1)),
      })),
    ] },
    sections: [{ children }],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
