// Articulated by Ayan Bhatia

import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  EXPORTERS, conversationFromApi, inlineText, parseInline, parseMarkdown, renderCsv, renderHtml, renderJson,
  renderLatex, renderRtf, renderText, type ApiConversation, type Conversation,
} from '../src';
import { renderDocx } from '../src/exporters/docx';
import { fixture } from './helpers';

const api = JSON.parse(fixture('api-conversation.json')) as ApiConversation;
const conv: Conversation = conversationFromApi(api, { url: 'https://claude.ai/chat/x', now: new Date('2026-12-07T10:00:00Z') }).conversation;

describe('markdown parser', () => {
  it('parses blocks', () => {
    const b = parseMarkdown('# T\n\npara *em* **b** `c`\n\n- a\n  - b\n- c\n\n1. x\n2. y\n\n> q\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n```py\nprint(1)\n```\n\n---\n\n$$\nx^2\n$$');
    expect(b.map((x) => x.t)).toEqual(['heading', 'para', 'list', 'list', 'quote', 'table', 'code', 'hr', 'math']);
    const list = b[2] as Extract<(typeof b)[number], { t: 'list' }>;
    expect(list.items).toHaveLength(2);
    expect(list.items[0].map((x) => x.t)).toEqual(['para', 'list']);
    expect(b[5]).toMatchObject({ t: 'table' });
    expect(b[6]).toMatchObject({ t: 'code', lang: 'py', v: 'print(1)' });
  });
  it('parses inlines, escapes and math, and leaves money alone', () => {
    expect(parseInline('a **b _c_** ~~d~~ [e](https://x.y/z) \\*lit\\*')).toEqual([
      { t: 'text', v: 'a ' }, { t: 'strong', c: [{ t: 'text', v: 'b ' }, { t: 'em', c: [{ t: 'text', v: 'c' }] }] },
      { t: 'text', v: ' ' }, { t: 'del', c: [{ t: 'text', v: 'd' }] }, { t: 'text', v: ' ' },
      { t: 'link', href: 'https://x.y/z', c: [{ t: 'text', v: 'e' }] }, { t: 'text', v: ' *lit*' }]);
    expect(parseInline('so $x_i^2$ ok')[1]).toEqual({ t: 'math', v: 'x_i^2', display: false });
    expect(inlineText(parseInline('costs $5 and $10 total'))).toBe('costs $5 and $10 total');
    expect(inlineText(parseInline('snake_case_name'))).toBe('snake_case_name');
  });
  it('drops unsafe link schemes', () => {
    expect(parseInline('[x](javascript:alert(1))')).toEqual([{ t: 'text', v: 'x' }]);
  });
});

describe('exporters', () => {
  it('JSON round-trips the conversation and can drop the timestamp', () => {
    expect(JSON.parse(renderJson(conv))).toEqual(JSON.parse(JSON.stringify(conv)));
    expect(renderJson(conv, { includeExportedAt: false })).not.toContain('exportedAt');
  });

  it('HTML escapes everything, carries no scripts, and keeps structure', () => {
    const evil: Conversation = { ...conv, title: '<img src=x onerror=alert(1)>', messages: [{ ...conv.messages[0], markdown: 'hi <script>alert(1)</script> [a](javascript:alert(1)) [ok](https://e.com)\n\n```html\n<b>x</b>\n```' }] };
    const html = renderHtml(evil);
    expect(html).not.toMatch(/<script|<img src=x|javascript:/i);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('<a href="https://e.com" rel="noopener noreferrer">ok</a>');
    expect(html).toContain('<pre><code class="language-html">&lt;b&gt;x&lt;/b&gt;</code></pre>');
    expect(html).toContain("default-src 'none'");
    const imgConv: Conversation = {
      ...conv,
      messages: [{
        ...conv.messages[0],
        attachments: [{ name: 'pic.png', kind: 'image', mimeType: 'image/png', sourceUrl: 'https://claude.ai/api/files/1', status: 'unavailable' }],
      }],
    };
    const withImg = renderHtml(imgConv, { assets: new Map([['https://claude.ai/api/files/1', { mimeType: 'image/png', base64: 'AAAA' }]]) });
    expect(withImg).toContain('<img src="data:image/png;base64,AAAA" alt="pic.png">');
    const real = renderHtml(conv);
    expect(real).toContain('<section class="turn user">');
    expect(real).toContain('Human · 2026-12-01 10:00 UTC');
    expect(real).toContain('<table>'.slice(0, 0) + 'Todo app: build &amp; ship');
  });

  it('TXT has no Markdown syntax', () => {
    const t = renderText(conv);
    expect(t.startsWith('Todo app: build & ship\n====')).toBe(true);
    expect(t).toContain('HUMAN (2026-12-01 10:00 UTC)');
    expect(t).not.toMatch(/\*\*|^#{1,6} |^```/m); // fences inside indented code are literal content
    expect(t).toContain('    print("hi")');
  });

  it('CSV quotes correctly, adds a BOM and defuses formulas', () => {
    const c2: Conversation = { ...conv, messages: [{ ...conv.messages[0], markdown: '=HYPERLINK("http://evil")\nline "two", with comma' }] };
    const csv = renderCsv(c2);
    expect(csv.startsWith('\uFEFFindex,role,timestamp')).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")\nline ""two"", with comma"`);
    expect(csv.split('\r\n')).toHaveLength(3);
  });

  it('DOCX is a valid package containing the text', async () => {
    const bytes = await renderDocx(conv);
    const files = unzipSync(bytes);
    expect(Object.keys(files)).toContain('word/document.xml');
    const xml = strFromU8(files['word/document.xml']);
    expect(xml).toContain('Todo app: build &amp; ship');
    expect(xml).toContain('Add a delete button.');
    expect(xml).toContain('Consolas');
    expect(xml).toMatch(/<w:numPr>/);
  });

  it('RTF produces valid rich text with Unicode escaping, links, code and tables', () => {
    const rich: Conversation = {
      ...conv,
      title: 'Math & Notes — café 😀',
      messages: [{
        index: 0,
        role: 'assistant',
        markdown: 'Hello **bold** *italic* [doc](https://example.com) {braces} \\slash\n\n```ts\nconst x = 1;\n```\n\n| A | B |\n| - | - |\n| 1 | 2 |',
        codeBlocks: [],
        artifacts: [],
        links: [],
        tokenEstimate: 10,
      }],
    };
    const rtf = renderRtf(rich);
    expect(rtf.startsWith('{\\rtf1\\ansi\\ansicpg1252\\deff0')).toBe(true);
    expect(rtf).toContain('Math & Notes \\u8212? caf\\u233?');
    expect(rtf).toContain('\\u-10179?\\u-8704?'); // UTF-16 surrogate pair for 😀 (0xD83D 0xDE00)
    expect(rtf).toContain('{\\b bold}');
    expect(rtf).toContain('{\\i italic}');
    expect(rtf).toContain('HYPERLINK "https://example.com"');
    expect(rtf).toContain('\\{braces\\} \\\\slash');
    expect(rtf).toContain('const x = 1;');
    expect(rtf).toContain('\\trowd');
    expect(rtf.trimEnd().endsWith('}')).toBe(true);
  });

  it('LaTeX escapes prose, preserves math, and avoids premature verbatim termination', () => {
    const sci: Conversation = {
      ...conv,
      title: 'Euler_Identity & 100% Proof',
      messages: [{
        index: 0,
        role: 'assistant',
        markdown: 'Price is $5 and 10% off, formula $e^{i\\pi} + 1 = 0$ [ref](https://example.com/a_b#c).\n\n```\n\\end{verbatim}\n```',
        codeBlocks: [],
        artifacts: [],
        links: [],
        tokenEstimate: 12,
      }],
    };
    const tex = renderLatex(sci);
    expect(tex).toContain('\\documentclass[11pt]{article}');
    expect(tex).toContain('\\title{Euler\\_Identity \\& 100\\% Proof}');
    expect(tex).toContain('10\\% off');
    expect(tex).toContain('$e^{i\\pi} + 1 = 0$');
    expect(tex).toContain('\\href{https://example.com/a_b\\#c}{ref}');
    expect(tex).toContain('\\begin{lstlisting}');
    expect(tex.trimEnd().endsWith('\\end{document}')).toBe(true);
  });

  it('every registered format is implemented and Markdown is the first default', () => {
    expect(EXPORTERS.map((e) => e.id)).toEqual(['md', 'pdf', 'docx', 'html', 'txt', 'rtf', 'json', 'csv', 'context', 'obsidian', 'rag', 'tex']);
    expect(EXPORTERS[0].id).toBe('md');
    expect(EXPORTERS.every((e) => e.implemented)).toBe(true);
  });

  it('escapes RTF hyperlink control characters and preserves multi-paragraph list items', () => {
    const evil: Conversation = {
      ...conv,
      messages: [{
        index: 0,
        role: 'assistant',
        markdown: '[x](https://example.com/a%7D%7B?q=1)\n\n- first para\n\n  second para\n- [y](https://example.com/}?a=1)',
        codeBlocks: [],
        artifacts: [],
        links: [],
        tokenEstimate: 10,
      }],
    };
    const rtf = renderRtf(evil);
    expect(rtf).toContain('HYPERLINK "https://example.com/\\}?a=1"');
    expect(rtf).toContain('first para');
    expect(rtf).toContain('second para');
  });

  it('handles LaTeX code with both verbatim and lstlisting terminators, list start, and wide tables', () => {
    const hard: Conversation = {
      ...conv,
      messages: [{
        index: 0,
        role: 'assistant',
        markdown: '3. third\n4. fourth\n\n```\n\\end{verbatim}\n\\end{lstlisting}\n```\n\n| A | B | C |\n| - | - | - |\n| 1 | 2 | 3 |',
        codeBlocks: [],
        artifacts: [],
        links: [],
        tokenEstimate: 12,
      }],
    };
    const tex = renderLatex(hard);
    expect(tex).toContain('\\begin{enumerate}[start=3]');
    expect(tex).toContain('\\begin{tabularx}{\\linewidth}{XXX}');
    expect(tex).toContain('\\textbackslash{}end\\{lstlisting\\}');
    expect(tex).not.toContain('\\textbackslash end{lstlisting}');
    expect(tex).toContain('XeLaTeX');
  });
});
