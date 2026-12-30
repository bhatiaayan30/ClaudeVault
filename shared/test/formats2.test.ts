// Articulated by Ayan Bhatia

import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { renderCsv, renderHtml, renderText, type Conversation } from '../src';
import { renderDocx } from '../src/exporters/docx';

const md = `# Title\n\nPara with **bold**, *em*, ~~gone~~, \`code\`, $x^2$ and [a link](https://e.com/x).\nSoft break and a hard break  \nnext line.\n\n> quote line\n>\n> - nested in quote\n\n3. third\n4. fourth\n   - deep\n     1. deeper\n\n- [ ] task\n- plain\n\n| A | B |\n| --- | --- |\n| 1 | \`x\\|y\` |\n\n---\n\n$$\nE=mc^2\n$$\n\n\`\`\`\`md\n\`\`\`js\nnested\n\`\`\`\n\`\`\`\`\n`;
const conv: Conversation = {
  schemaVersion: 1, title: 'Rich', url: '', model: 'm', exportedAt: '2026-12-07T10:00:00.000Z', tokenEstimate: 1,
  source: { kind: 'api', parserId: 'x', parserVersion: '1' },
  messages: [{ index: 0, role: 'assistant', markdown: md, codeBlocks: [], artifacts: [], links: [], tokenEstimate: 1, createdAt: '2026-12-01T10:00:00Z' }],
};

describe('rich Markdown through every renderer', () => {
  it('HTML: structure, escaping and attributes', () => {
    const h = renderHtml(conv);
    for (const part of ['<h3>Title</h3>', '<strong>bold</strong>', '<em>em</em>', '<del>gone</del>', '<code>code</code>', '<span class="math">x^2</span>', 'href="https://e.com/x"',
      '<blockquote>', '<ol start="3">', '<hr>', '<div class="math display">E=mc^2</div>', '<th>A</th>', '<br>', '<pre><code class="language-md">']) {
      expect(h, part).toContain(part);
    }
    expect(h).toContain('```js\nnested\n```');
  });
  it('TXT: no Markdown syntax survives, structure kept', () => {
    const t = renderText(conv);
    expect(t).toContain('TITLE');
    expect(t).toContain('Para with bold, em, gone, code, $x^2$ and a link.');
    expect(t).toContain('> - nested in quote');
    expect(t).toContain('3. third\n4. fourth\n   - deep');
    expect(t).toContain('A | B');
    expect(t).toContain('E=mc^2');
    expect(t).not.toMatch(/\*\*|~~|\]\(/);
  });
  it('DOCX: lists, quotes, tables, math and code become Word structures', async () => {
    const files = unzipSync(await renderDocx(conv));
    const xml = strFromU8(files['word/document.xml']);
    const numbering = strFromU8(files['word/numbering.xml']);
    for (const part of ['<w:tbl>', 'w:numPr', 'E=mc^2', 'Consolas', 'w:hyperlink', 'w:strike', 'w:b/', 'w:i/', 'nested']) expect(xml, part).toContain(part);
    expect(numbering).toContain('w:start w:val="3"');
  });
  it('DOCX: preserves line breaks for code blocks starting a list item', async () => {
    const listCode: Conversation = {
      ...conv,
      messages: [{ ...conv.messages[0], markdown: '- ```js\n  const a = 1;\n  const b = 2;\n  ```' }],
    };
    const xml = strFromU8(unzipSync(await renderDocx(listCode))['word/document.xml']);
    expect(xml).toContain('const a = 1;');
    expect(xml).toContain('const b = 2;');
    expect(xml).toContain('<w:br/>');
  });
  it('CSV: one row per message, quoted multi-line content', () => {
    const csv = renderCsv(conv);
    expect(csv.split('\r\n')).toHaveLength(3);
    expect(csv).toContain('"# Title');
  });
  it('handles an empty conversation in every format', async () => {
    const empty = { ...conv, messages: [] };
    expect(renderHtml(empty)).toContain('0 messages');
    expect(renderText(empty).startsWith('Rich')).toBe(true);
    expect(renderCsv(empty).split('\r\n')).toHaveLength(2);
    expect(Object.keys(unzipSync(await renderDocx(empty)))).toContain('word/document.xml');
  });
});
