// @vitest-environment jsdom
// Articulated by Ayan Bhatia

import { describe, expect, it } from 'vitest';
import { elementToMarkdown, elementToPlainText } from '../src';
import { mdOf } from './helpers';

const md = (html: string) => mdOf(html, (el) => elementToMarkdown(el, { baseUrl: 'https://claude.ai' }).markdown);

describe('elementToMarkdown', () => {
  it('handles inline formatting and spacing', () => {
    expect(md('<p>a <strong>bold </strong>b <em>it</em> <del>x</del> <code>c</code></p>')).toBe('a **bold** b *it* ~~x~~ `c`');
  });

  it('escapes risky text but leaves snake_case alone', () => {
    expect(md('<p>2 * 3 and snake_case and _lead and $5</p>')).toBe('2 \\* 3 and snake_case and \\_lead and \\$5');
    expect(md('<p># hi</p><p>- x</p><p>1. y</p>')).toBe('\\# hi\n\n\\- x\n\n1\\. y');
  });

  it('resolves relative links and drops unsafe ones', () => {
    expect(md('<p><a href="/docs">d</a> <a href="javascript:x()">j</a> <a href="https://a.com/x(1)">p</a></p>')).toBe(
      '[d](https://claude.ai/docs) j [p](https://a.com/x%281%29)',
    );
  });

  it('uses a longer fence when code contains backticks, and reads the language label', () => {
    const out = md('<div><div>js</div><pre><code>const s = ```x```;\n</code></pre></div>');
    expect(out).toBe('````js\nconst s = ```x```;\n````');
  });

  it('prefers language-* class over the label', () => {
    expect(md('<pre><code class="language-rust">fn main() {}</code></pre>')).toBe('```rust\nfn main() {}\n```');
  });

  it('does not treat normal short paragraphs before code as labels', () => {
    expect(md('<p>Output</p><pre><code>x</code></pre>')).toBe('Output\n\n```\nx\n```');
  });

  it('renders nested lists with correct indentation and numbering', () => {
    const out = md('<ol start="3"><li>a<ul><li>b</li></ul></li><li>c</li></ol>');
    expect(out).toBe('3. a\n   - b\n4. c');
  });

  it('renders tables and escapes pipes', () => {
    expect(md('<table><tr><th>A</th><th>B</th></tr><tr><td>x|y</td><td>2</td></tr></table>')).toBe(
      '| A | B |\n| --- | --- |\n| x\\|y | 2 |',
    );
  });

  it('keeps original LaTeX from KaTeX markup', () => {
    const katex = (tex: string) =>
      `<span class="katex"><span class="katex-mathml"><math><semantics><mi>x</mi><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">garbled</span></span>`;
    expect(md(`<p>so ${katex('a_b^2')} ok</p>`)).toBe('so $a_b^2$ ok');
    expect(md(`<span class="katex-display">${katex('\\sum_i x_i')}</span>`)).toBe('$$\n\\sum_i x_i\n$$');
  });

  it('turns blockquotes and artifact cards into Markdown', () => {
    expect(md('<blockquote><p>q1</p><p>q2</p></blockquote>')).toBe('> q1\n>\n> q2');
    const r = elementToMarkdown(
      Object.assign(document.createElement('div'), { innerHTML: '<div class="artifact-block-cell"><div>My app</div><div>Click</div></div>' }),
    );
    expect(r.markdown).toBe('> **Artifact:** My app');
    expect(r.artifacts).toEqual([{ title: 'My app' }]);
  });

  it('ignores buttons, svg and hidden nodes', () => {
    expect(md('<p>hi<button>Copy</button><svg><title>x</title></svg><span hidden>no</span></p>')).toBe('hi');
  });
});

describe('elementToPlainText', () => {
  it('keeps user text exactly as typed', () => {
    const el = document.createElement('div');
    el.innerHTML = '<p>line1\nline2 *not bold*</p><p>second</p>';
    expect(elementToPlainText(el)).toBe('line1\nline2 *not bold*\n\nsecond');
  });
});
