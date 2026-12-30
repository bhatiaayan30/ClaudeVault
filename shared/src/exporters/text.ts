// Articulated by Ayan Bhatia

import { inlineText, parseMarkdown, type Block } from '../md/parse';
import type { Conversation } from '../types';
import { formatStamp } from './markdown';

function plain(blocks: Block[], indent = ''): string[] {
  const out: string[] = [];
  for (const b of blocks) {
    switch (b.t) {
      case 'heading': out.push(indent + inlineText(b.c).toUpperCase()); break;
      case 'para': out.push(inlineText(b.c).split('\n').map((l) => indent + l).join('\n')); break;
      case 'code': out.push(b.v.split('\n').map((l) => `${indent}    ${l}`).join('\n')); break;
      case 'math': out.push(`${indent}${b.v}`); break;
      case 'quote': out.push(plain(b.c, indent + '> ').join('\n')); break;
      case 'hr': out.push(indent + '----'); break;
      case 'list':
        out.push(b.items.map((item, n) => {
          const marker = b.ordered ? `${b.start + n}. ` : '- ';
          const [first = '', ...rest] = plain(item, '').join('\n').split('\n');
          return [indent + marker + first, ...rest.map((l) => indent + ' '.repeat(marker.length) + l)].join('\n');
        }).join('\n'));
        break;
      case 'table': out.push([b.head, ...b.rows].map((r) => indent + r.map(inlineText).join(' | ')).join('\n')); break;
    }
  }
  return out;
}

/** Convert one Markdown message to readable plain text. */
export function plainMarkdown(markdown: string): string {
  return plain(parseMarkdown(markdown)).join('\n\n');
}

/** Plain text: no Markdown syntax, code indented, turns separated by a rule. */
export function renderText(c: Conversation): string {
  const parts = [c.title, '='.repeat(Math.min(Math.max(c.title.length, 3), 72)), ''];
  c.messages.forEach((m, i) => {
    const stamp = formatStamp(m.createdAt);
    parts.push(`${m.role === 'user' ? 'HUMAN' : 'CLAUDE'}${stamp ? ` (${stamp})` : ''}`, '', plain(parseMarkdown(m.markdown)).join('\n\n'));
    if (i < c.messages.length - 1) parts.push('', '-'.repeat(40), '');
  });
  return parts.join('\n') + '\n';
}
