// Articulated by Ayan Bhatia

import { parseMarkdown, type Block, type Inline } from '../md/parse';
import type { Conversation } from '../types';
import { formatStamp } from './markdown';

/**
 * Escape text for RTF 1.x (ANSI cp1252). Non-ASCII characters are emitted as signed 16-bit
 * Unicode escapes (\uN?) — supplementary-plane code points (emojis) use UTF-16 surrogate pairs.
 */
function rtfEscape(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x5c) out += '\\\\';
    else if (code === 0x7b) out += '\\{';
    else if (code === 0x7d) out += '\\}';
    else if (code === 0x0a) out += '\\line ';
    else if (code === 0x0d) continue;
    else if (code === 0x09) out += '\\tab ';
    else if (code < 0x20) continue;
    else if (code < 0x80) out += text[i];
    else {
      const signed = code > 0x7fff ? code - 0x10000 : code;
      out += `\\u${signed}?`;
    }
  }
  return out;
}

/** Escape a URL safely inside an RTF HYPERLINK field instruction (prevent control-group breakout). */
function rtfHyperlinkUrl(url: string): string {
  return rtfEscape(url.replace(/[\r\n]/g, '')).replace(/"/g, '\\"');
}

function renderInlines(nodes: Inline[]): string {
  let out = '';
  for (const n of nodes) {
    switch (n.t) {
      case 'text': out += rtfEscape(n.v); break;
      case 'br': out += '\\line '; break;
      case 'code': out += `{\\f1\\fs19\\chshdng0\\chcbpat4 ${rtfEscape(n.v)}}`; break;
      case 'math': out += `{\\i ${rtfEscape(n.display ? `$$${n.v}$$` : `$${n.v}$`)}}`; break;
      case 'strong': out += `{\\b ${renderInlines(n.c)}}`; break;
      case 'em': out += `{\\i ${renderInlines(n.c)}}`; break;
      case 'del': out += `{\\strike ${renderInlines(n.c)}}`; break;
      case 'link': {
        const safeUrl = rtfHyperlinkUrl(n.href);
        out += `{\\field{\\*\\fldinst HYPERLINK "${safeUrl}"}{\\fldrslt {\\ul\\cf3 ${renderInlines(n.c)}}}}`;
        break;
      }
    }
  }
  return out;
}

function renderBlocks(blocks: Block[], indentTwips = 0): string {
  const parts: string[] = [];
  for (const b of blocks) {
    switch (b.t) {
      case 'heading': {
        const size = [36, 32, 28, 25, 23, 22][Math.min(b.level - 1, 5)];
        parts.push(`\\pard\\li${indentTwips}\\sb160\\sa60\\keepn{\\b\\cf3\\fs${size} ${renderInlines(b.c)}}\\par`);
        break;
      }
      case 'para':
        parts.push(`\\pard\\li${indentTwips}\\sa100\\fs22\\cf1 ${renderInlines(b.c)}\\par`);
        break;
      case 'code': {
        const lang = b.lang ? `{\\cf2\\fs17\\i ${rtfEscape(b.lang)}}\\line ` : '';
        const body = b.v.split('\n').map(rtfEscape).join('\\line ');
        parts.push(
          `\\pard\\li${indentTwips + 180}\\ri120\\sb80\\sa120\\cbpat4\\brdrl\\brdrs\\brdrw20\\brsp80\\brdrcf3 {\\f1\\fs19\\cf1 ${lang}${body}}\\par`,
        );
        break;
      }
      case 'math':
        parts.push(`\\pard\\li${indentTwips + 240}\\sb80\\sa100{\\i\\fs22\\cf1 ${rtfEscape(b.v)}}\\par`);
        break;
      case 'quote':
        parts.push(renderBlocks(b.c, indentTwips + 360));
        break;
      case 'hr':
        parts.push(`\\pard\\li${indentTwips}\\sb80\\sa120\\brdrb\\brdrs\\brdrw10\\brdrcf5\\par`);
        break;
      case 'list':
        b.items.forEach((item, idx) => {
          const marker = b.ordered ? `${b.start + idx}. ` : '\\bullet  ';
          if (!item.length) {
            parts.push(`\\pard\\fi-240\\li${indentTwips + 360}\\sa40\\fs22\\cf1 ${marker}\\par`);
            return;
          }
          const [first, ...rest] = item;
          const firstRendered = renderBlocks([first], indentTwips + 360);
          const inlineFirst = firstRendered
            .replace(/^\\pard\\li\d+(?:\\ri\d+)?(?:\\sb\d+)?(?:\\sa\d+)?(?:\\keepn)?(?:\\fs\d+)?(?:\\cf\d+)? /, '')
            .replace(/\\par$/, '');
          parts.push(`\\pard\\fi-240\\li${indentTwips + 360}\\sa40\\fs22\\cf1 ${marker}${inlineFirst}\\par`);
          if (rest.length) parts.push(renderBlocks(rest, indentTwips + 360));
        });
        break;
      case 'table': {
        const rows = [b.head, ...b.rows];
        const colCount = Math.max(...rows.map((r) => r.length), 1);
        const colWidth = Math.floor(8640 / colCount);
        rows.forEach((row, rIdx) => {
          let def = '\\trowd\\trgaph108\\trleft0';
          for (let c = 0; c < colCount; c++) {
            def += `\\clbrdrt\\brdrs\\brdrw10\\brdrcf5\\clbrdrl\\brdrs\\brdrw10\\brdrcf5\\clbrdrb\\brdrs\\brdrw10\\brdrcf5\\clbrdrr\\brdrs\\brdrw10\\brdrcf5\\cellx${(c + 1) * colWidth}`;
          }
          const cells = Array.from({ length: colCount }, (_, c) => {
            const text = row[c] ? renderInlines(row[c]) : '';
            return `\\pard\\intbl\\fs20 ${rIdx === 0 ? `{\\b ${text}}` : text}\\cell`;
          }).join('');
          parts.push(`${def}${cells}\\row`);
        });
        parts.push('\\pard\\sa80\\par');
        break;
      }
    }
  }
  return parts.join('\n');
}

/**
 * Rich Text Format (.rtf) — opens natively in Microsoft Word, Apple Pages, TextEdit,
 * LibreOffice Writer, WordPad, and Google Docs with formatting, links, lists, tables, and code.
 */
export function renderRtf(c: Conversation): string {
  const header = [
    '{\\rtf1\\ansi\\ansicpg1252\\deff0\\nouicompat',
    '{\\fonttbl{\\f0\\fswiss\\fcharset0 Segoe UI;}{\\f1\\fmodern\\fcharset0 Consolas;}}',
    // Color table: 1=ink, 2=muted, 3=emerald accent, 4=code tint, 5=rule
    '{\\colortbl;\\red15\\green35\\blue46;\\red66\\green86\\blue101;\\red11\\green88\\blue71;\\red236\\green245\\blue243;\\red186\\green205\\blue201;}',
    '\\viewkind4\\uc1',
  ].join('\n');

  const metaBits: string[] = [];
  if (c.model) metaBits.push(`Model: ${c.model}`);
  if (c.createdAt) metaBits.push(`Created: ${formatStamp(c.createdAt)}`);
  metaBits.push(`Exported: ${formatStamp(c.exportedAt)}`);
  metaBits.push(`${c.messages.length} message${c.messages.length === 1 ? '' : 's'}`);

  const body: string[] = [
    `\\pard\\sa80{\\b\\fs40\\cf1 ${rtfEscape(c.title)}}\\par`,
    `\\pard\\sa200\\brdrb\\brdrs\\brdrw15\\brdrcf5{\\fs19\\cf2 ${rtfEscape(metaBits.join('  |  '))}}\\par`,
  ];

  c.messages.forEach((m, i) => {
    const stamp = formatStamp(m.createdAt);
    const speaker = m.role === 'user' ? 'Human' : 'Claude';
    const label = `${speaker}${stamp ? ` — ${stamp}` : ''}`;
    body.push(`\\pard\\sb200\\sa80\\keepn{\\b\\fs26\\cf3 ${rtfEscape(label)}}\\par`);
    body.push(renderBlocks(parseMarkdown(m.markdown)));
    if (i < c.messages.length - 1) {
      body.push('\\pard\\sb80\\sa60\\brdrb\\brdrs\\brdrw10\\brdrcf5\\par');
    }
  });

  return `${header}\n${body.join('\n')}\n}\n`;
}
