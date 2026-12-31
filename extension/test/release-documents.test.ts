// @vitest-environment node
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { releaseNotes, renderNotes } from '../scripts/release-notes.mjs';
import { releaseDocuments } from '../scripts/release-documents.mjs';
import { publish } from '../scripts/release-files.mjs';

const changes = `## [Unreleased]
- Unpublished work
## [1.2.3] - 2026-12-31
### Added
- **Export files.** Choose a folder.
### Fixed
- Recovered interrupted downloads.
## [1.2.2]
- An earlier release`;

describe('release documents', () => {
  it('selects one version and separates improvements from fixes', () => {
    expect(releaseNotes(changes, '1.2.3')).toEqual({
      version: '1.2.3', date: '2026-12-31',
      groups: [
        { title: 'Improvements', items: [{ title: 'Export files', body: 'Choose a folder.' }] },
        { title: 'Fixes', items: [{ title: 'Fixed', body: 'Recovered interrupted downloads.' }] },
      ],
    });
  });

  it('fails on a missing or empty version instead of repeating old notes', () => {
    expect(() => releaseNotes(changes, '2.0.0')).toThrow(/Missing/);
    expect(() => releaseNotes('## [1.2.3]\n### Added', '1.2.3')).toThrow(/bullets/);
  });

  it('paginates long release notes and keeps deterministic output', async () => {
    const notes = releaseNotes(changes.replace('Choose a folder.', 'word '.repeat(1200)), '1.2.3');
    const bytes = await renderNotes(notes);
    expect(Buffer.from(bytes).equals(await renderNotes(notes))).toBe(true);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThan(2);
    expect(pdf.getTitle()).toContain('v1.2.3');
  });

  it('writes the complete source tree and versioned PDF outside the browser packages', async () => {
    const root = mkdtempSync(join(tmpdir(), 'claude-vault-docs-'));
    try {
      for (const dir of ['shared/src/vault', 'releases/v1.2.3', 'extension/dist', 'node_modules', '.turbo']) {
        mkdirSync(join(root, dir), { recursive: true });
        writeFileSync(join(root, dir, 'index.ts'), '');
      }
      writeFileSync(join(root, 'CHANGELOG.md'), changes);
      const folder = join(root, 'releases/v1.2.3');
      const docs = await releaseDocuments(root, '1.2.3', changes);
      const outputs = new Map([['structure.md', docs.get('structure.md')]]);
      for (const [name, data] of docs) outputs.set('releases/v1.2.3/' + name, data);
      await publish(root, outputs, () => {});
      const tree = readFileSync(join(folder, 'structure.md'), 'utf8');
      expect(tree).toEqual(readFileSync(join(root, 'structure.md'), 'utf8'));
      expect(tree).toContain('v1.2.3');
      expect(tree).toContain('vault/');
      expect(tree.match(/index\.ts/g)).toHaveLength(1);
      expect(tree).not.toMatch(/releases\/|dist\/|node_modules|\.turbo/);
      const pdf = await PDFDocument.load(readFileSync(join(folder, 'claude-vault-1.2.3-release-notes.pdf')));
      expect(pdf.getPageCount()).toBe(2);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
