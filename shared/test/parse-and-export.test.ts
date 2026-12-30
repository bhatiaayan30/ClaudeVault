// @vitest-environment jsdom
// Articulated by Ayan Bhatia

import { writeFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DOM_V1, dumpSkeleton, parseConversation, renderMarkdown } from '../src';
import { fixture, fixturePath, parseHtml, readText } from './helpers';

const URL_OK = 'https://claude.ai/chat/123e4567-e89b-12d3-a456-426614174000';
const NOW = new Date('2026-12-07T10:00:00Z');
const parse = (html = fixture('chat-v1.html'), url = URL_OK) => parseConversation(parseHtml(html), { url, now: NOW });

describe('parseConversation (dom-v1)', () => {
  const { conversation: c, diagnostics: d } = parse();

  it('reads metadata', () => {
    expect(c.title).toBe('Sorting algorithms & math');
    expect(c.model).toBe('Claude Sonnet 4.5');
    expect(c.id).toBe('123e4567-e89b-12d3-a456-426614174000');
    expect(c.source).toEqual({ kind: 'dom', parserId: 'dom-v1', parserVersion: '1.0.0' });
  });

  it('finds all turns in order with the right roles', () => {
    expect(c.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
    expect(d.messageCount).toBe(4);
  });

  it('keeps user text verbatim', () => {
    expect(c.messages[0].markdown).toBe('Explain quicksort.\nKeep it short. Also: what is $5 + 5?');
  });

  it('extracts rich assistant content', () => {
    const m = c.messages[1];
    expect(m.markdown).toContain('Quicksort picks a **pivot**');
    expect(m.markdown).toContain('[our docs](https://claude.ai/docs/sorting)');
    expect(m.markdown).toContain('$O(n \\log n)$');
    expect(m.markdown).toContain('snake_case_name');
    expect(m.markdown).toContain('$$\nT(n) = T(k) + T(n-k-1) + \\Theta(n)\n$$');
    expect(m.markdown).toContain('2. Partition\n   - Smaller left\n   - Larger right\n3. Recurse');
    expect(m.markdown).toContain('| Worst \\| pathological | n² |');
    expect(m.markdown).toContain('> **Artifact:** Quicksort demo');
    expect(m.markdown).toContain('\\# not a heading, - not a list');
    expect(m.markdown).not.toContain('Copy');
    expect(m.codeBlocks).toHaveLength(1);
    expect(m.codeBlocks[0].language).toBe('python');
    expect(m.codeBlocks[0].code).toContain('if len(a) <= 1:');
    expect(m.artifacts).toEqual([{ title: 'Quicksort demo' }]);
    expect(m.links).toEqual(['https://en.wikipedia.org/wiki/Quicksort', 'https://claude.ai/docs/sorting']);
  });

  it('reports only the expected warnings for a healthy page', () => {
    expect(d.warnings).toEqual([]);
    expect(d.pageUrl).toBe('https://claude.ai/chat/<id>');
  });
});

describe('diagnostics', () => {
  it('warns when nothing matches', () => {
    const r = parse('<html><body><p>hi</p></body></html>', 'https://claude.ai/recents');
    expect(r.conversation.messages).toHaveLength(0);
    expect(r.diagnostics.parserId).toBeNull();
    expect(r.diagnostics.warnings.join(' ')).toMatch(/No messages found/);
    expect(r.diagnostics.warnings.join(' ')).toMatch(/does not look like a conversation/);
  });

  it('falls back to the heuristic parser when strict selectors break', () => {
    const html = fixture('chat-v1.html').replaceAll('data-testid="user-message"', 'data-x="u"').replaceAll('font-claude-response', 'font-claude-next');
    const r = parse(html);
    expect(r.diagnostics.parserId).toBe('dom-heuristic');
    expect(r.conversation.messages.length).toBeGreaterThan(0);
    expect(r.diagnostics.warnings.join(' ')).toMatch(/used fallback "dom-heuristic"/);
  });

  it('flags streaming responses and role anomalies', () => {
    const html = fixture('chat-v1.html').replace('data-is-streaming="false" class="font-claude-response relative"><div class="grid"><p>You', 'data-is-streaming="true" class="font-claude-response relative"><div class="grid"><p>You');
    expect(parse(html).diagnostics.warnings.join(' ')).toMatch(/still responding/);
    const twoUsers = fixture('chat-v1.html').replace('data-is-streaming="false" class="font-claude-response relative">\n      <div class="grid-cols-1', 'data-is-streaming="false" class="hidden-now">\n      <div class="grid-cols-1');
    expect(parse(twoUsers).diagnostics.warnings.join(' ')).toMatch(/same role appears twice/);
  });

  it('uses the tab title when the title element is missing', () => {
    const html = fixture('chat-v1.html').replace('data-testid="chat-title-button"', 'data-x="y"');
    const r = parse(html);
    expect(r.conversation.title).toBe('Sorting algorithms');
    expect(r.diagnostics.warnings.join(' ')).toMatch(/Title not found/);
  });
});

describe('dumpSkeleton', () => {
  it('contains structure but no text content', () => {
    const out = dumpSkeleton(parseHtml(fixture('chat-v1.html')).body);
    expect(out).toContain('[data-testid="user-message"]');
    expect(out).not.toContain('quicksort');
    expect(out).not.toContain('Explain');
  });
});

describe('renderMarkdown golden', () => {
  const golden = fixturePath('chat-v1.expected.md');
  const out = renderMarkdown(parse().conversation);

  it('matches the golden file (set UPDATE_GOLDEN=1 to regenerate)', () => {
    if (process.env.UPDATE_GOLDEN || !existsSync(golden)) writeFileSync(golden, out);
    expect(out).toBe(readText(golden));
  });

  it('keeps Claude\'s Markdown untouched by default and can nest headings under role headings', () => {
    expect(out).toContain('## Claude\n\n# Quicksort overview');
    const nested = renderMarkdown(parse().conversation, { headingOffset: 2 });
    expect(nested).toContain('## Claude\n\n### Quicksort overview');
    expect(nested).toContain('##### Notes');
    expect(out).toContain('```python\ndef quicksort(a):');
    expect(out.startsWith('---\ntitle: "Sorting algorithms & math"\n')).toBe(true);
  });

  it('is deterministic and can omit the export timestamp', () => {
    const c = parse().conversation;
    expect(renderMarkdown(c)).toBe(renderMarkdown(c));
    expect(renderMarkdown(c)).toContain('exported_at:');
    expect(renderMarkdown(c, { includeExportedAt: false })).not.toContain('exported_at:');
  });

  it('works with an alternate spec list (API for future parser versions)', () => {
    const r = parseConversation(parseHtml(fixture('chat-v1.html')), { url: URL_OK, now: NOW, parsers: [DOM_V1] });
    expect(r.conversation.messages).toHaveLength(4);
  });
});
