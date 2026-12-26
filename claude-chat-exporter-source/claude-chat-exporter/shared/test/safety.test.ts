// Articulated by Ayan Bhatia

import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import { renderFilename, renderMarkdown, type Conversation } from '../src';

const conv = (title: string, model?: string): Conversation => ({
  schemaVersion: 1, title, url: 'https://claude.ai/chat/x', model, exportedAt: '2026-12-07T10:00:00.000Z', messages: [], tokenEstimate: 0,
  source: { kind: 'api', parserId: 'api-v1', parserVersion: '1.0.0' },
});

describe('frontmatter is always valid YAML', () => {
  const nasty = ['Fix: "quotes" & #hash', 'line one\nline two', "it's: a [test] {x: y} | > - ? *", 'ünï — 日本語 😀', '---', 'null', 'true', '1e3', '  padded  ', 'a\\b\tc'];
  for (const title of nasty) {
    it(`round-trips ${JSON.stringify(title)}`, () => {
      const md = renderMarkdown(conv(title, 'claude: "x"'));
      const front = /^---\n([\s\S]*?)\n---\n/.exec(md)![1];
      const data = YAML.parse(front) as { title: string; model: string; message_count: number };
      expect(data.title).toBe(title);
      expect(data.model).toBe('claude: "x"');
      expect(data.message_count).toBe(0);
      expect(md.split('\n').find((l) => l.startsWith('# '))).not.toContain('\n');
    });
  }
});

describe('filenames', () => {
  it('strips path and reserved characters on every OS', () => {
    const name = renderFilename('{title}', conv('a/b\\c:d*e?f"g<h>i|j%k'), 'md');
    expect(name).toBe('a-b-c-d-e-f-g-h-i-j-k.md');
    // oxlint-disable-next-line no-control-regex -- intentional: asserts no control characters survive
    expect(name).not.toMatch(/[<>:"/\\|?*%\u0000-\u001f]/);
  });
  it('caps long names at about 80 characters without ending on a separator', () => {
    const name = renderFilename('{date}_{title}_{model}', conv('x'.repeat(200), 'm'.repeat(100)), 'md');
    expect(name.length).toBeLessThanOrEqual(83);
    expect(name).toMatch(/^2026-12-07_x+(_m+)?\.md$/);
    expect(renderFilename('{title}', conv('日本語'.repeat(50)), 'md').replace('.md', '')).toHaveLength(Array.from('日本語'.repeat(50)).slice(0, 60).length);
  });
});
