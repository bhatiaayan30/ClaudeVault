// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import type { Conversation } from '@claude-vault/shared';
import { createConversationPdf } from '../src/lib/pdf-document';

const require = createRequire(import.meta.url);
const fonts = [
  '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff',
  '@fontsource/noto-sans/files/noto-sans-latin-ext-400-normal.woff',
  '@fontsource/noto-sans/files/noto-sans-cyrillic-400-normal.woff',
  '@fontsource/noto-sans/files/noto-sans-greek-400-normal.woff',
  '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff',
].map((path) => new Uint8Array(readFileSync(require.resolve(path))));

function conversation(markdown: string): Conversation {
  return {
    schemaVersion: 1, title: 'Notes – नमस्ते', url: 'https://claude.ai/chat/example',
    exportedAt: '2026-12-26T10:00:00Z', tokenEstimate: 20,
    source: { kind: 'api', parserId: 'test', parserVersion: '1' },
    messages: [{ index: 0, role: 'assistant', markdown, codeBlocks: [], artifacts: [], links: [], tokenEstimate: 20 }],
  };
}

describe('direct PDF export', () => {
  it('creates a paginated PDF with embedded fonts and metadata', async () => {
    const data = await createConversationPdf(conversation(('Hello, κόσμος. Привет. नमस्ते.\n\n').repeat(110)), fonts);
    expect(new TextDecoder().decode(data.slice(0, 5))).toBe('%PDF-');
    const doc = await PDFDocument.load(data);
    expect(doc.getTitle()).toBe('Notes – नमस्ते');
    expect(doc.getPageCount()).toBeGreaterThan(1);
  }, 30000);

  it('handles long words, code, links, tables, and unsupported characters with lazy font embedding', async () => {
    const rich = 'x'.repeat(250) + '\n\n# Heading\n\nVisit [docs](https://example.com/a).\n\n```js\nconst x = 1;\n```\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n🙂';
    const data = await createConversationPdf(conversation(rich), fonts);
    const loaded = await PDFDocument.load(data);
    expect(loaded.getPageCount()).toBeGreaterThan(0);
    // Confirm a clickable URI link annotation was emitted inside the PDF object tree.
    const annots = loaded.getPages().flatMap((p) => {
      const arr = p.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      return arr ? arr.asArray().map((ref) => loaded.context.lookup(ref, PDFDict)) : [];
    });
    const uris = annots.map((d) => d.lookupMaybe(PDFName.of('A'), PDFDict)?.lookupMaybe(PDFName.of('URI'), PDFString)?.decodeText()).filter(Boolean);
    expect(uris).toContain('https://example.com/a');
  }, 30000);
});
