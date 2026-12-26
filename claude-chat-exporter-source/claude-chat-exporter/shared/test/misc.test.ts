// Articulated by Ayan Bhatia

import { describe, expect, it } from 'vitest';
import {
  FeatureLockedError, assertAllowed, demoteHeadings, extractCodeBlocks, freeLicenseProvider,
  isAllowed, renderFilename, DEFAULT_FILENAME_TEMPLATE, type Conversation,
} from '../src';

const conv = (over: Partial<Conversation> = {}): Conversation => ({
  schemaVersion: 1, title: 'Hello, World! / Ünï', url: '', exportedAt: '2026-12-07T10:00:00.000Z',
  messages: [], tokenEstimate: 0, source: { kind: 'dom', parserId: 'x', parserVersion: '1' }, ...over,
});

describe('renderFilename', () => {
  it('applies the default template deterministically', () => {
    expect(renderFilename(DEFAULT_FILENAME_TEMPLATE, conv({ model: 'Claude Sonnet 4.5' }), 'md')).toBe('2026-12-07_hello-world-ünï_claude-sonnet-4-5.md');
  });
  it('drops empty tokens cleanly and prefers createdAt', () => {
    expect(renderFilename('{date}_{title}_{model}', conv({ createdAt: '2025-01-02T00:00:00Z' }), 'md')).toBe('2025-01-02_hello-world-ünï.md');
  });
  it('guards reserved names and empty results', () => {
    expect(renderFilename('{title}', conv({ title: 'CON' }), 'md')).toBe('_con.md');
    expect(renderFilename('{nope}', conv(), 'md')).toBe('claude-conversation.md');
  });
});

describe('markdown utils', () => {
  it('extracts fenced code incl. longer fences', () => {
    expect(extractCodeBlocks('x\n````js\na\n```\nb\n````\n')).toEqual([{ language: 'js', code: 'a\n```\nb' }]);
  });
  it('demotes headings outside fences only', () => {
    expect(demoteHeadings('# a\n```\n# b\n```\n###### c', 2)).toBe('### a\n```\n# b\n```\n###### c');
  });
});

describe('entitlements', () => {
  it('allows free features and blocks pro ones for the default license', async () => {
    const lic = await freeLicenseProvider.getLicense();
    expect(isAllowed('export.markdown', lic)).toBe(true);
    expect(isAllowed('export.docx', lic)).toBe(true);
    expect(isAllowed('redaction', lic)).toBe(false);
    expect(() => assertAllowed('redaction', lic)).toThrow(FeatureLockedError);
  });
  it('honours pro licenses and expiry', () => {
    const now = new Date('2026-12-07');
    expect(isAllowed('redaction', { tier: 'pro', source: 'offline-signed' }, now)).toBe(true);
    expect(isAllowed('redaction', { tier: 'pro', source: 'offline-signed', expiresAt: '2026-01-01' }, now)).toBe(false);
  });
});
