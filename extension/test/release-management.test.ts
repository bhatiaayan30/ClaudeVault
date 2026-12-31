// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { afterEach, describe, expect, it } from 'vitest';
import { changelogVersions, guardBuild, guide, manifests, nextVersion, read, workspaceVersion } from '../../scripts/versions.mjs';
import { checkedFiles, checkRelease, manifest } from '../scripts/release-check.mjs';
import { releaseDocuments } from '../scripts/release-documents.mjs';
import { catalog, indexFiles } from '../scripts/release-index.mjs';
import { checksums, flatName, folder, prefix, publish, storeDir, storeNames, targets } from '../scripts/release-files.mjs';
import { activeDocs, planVersion, promote, updateRecords } from '../scripts/release-plan.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const current = workspaceVersion(repo);
const next = nextVersion(current, 'patch');
const roots: string[] = [];

function put(root: string, file: string, contents: string | Uint8Array) {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'vault-release-'));
  roots.push(root);
  for (const file of [...manifests, ...activeDocs(repo, current).keys(), 'CHANGELOG.md']) {
    put(root, file, readFileSync(join(repo, file)));
  }
  const changes = read(root, 'CHANGELOG.md').replace('## [Unreleased]', '## [Unreleased]\n\n### Added\n\n- **Export.** New format.');
  put(root, 'CHANGELOG.md', changes);
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('version planning', () => {
  it('increments numbers and resets lower components', () => {
    expect(['patch', 'minor', 'major', 'v10.0.0'].map((v) => nextVersion('9.2.8', v)))
      .toEqual(['9.2.9', '9.3.0', '10.0.0', '10.0.0']);
    for (const bad of ['9.2.8', '8.0.0', '10.00.0', '10.0.0-beta', '../10.0.0', '65536.0.0']) {
      expect(() => nextVersion('9.2.8', bad)).toThrow();
    }
  });

  it('plans all manifests and active references without editing the source or relabeling old notes', () => {
    const root = fixture();
    const original = read(root, 'CHANGELOG.md');
    const plan = planVersion(root, current, next, '2027-01-01');
    for (const file of manifests) expect(JSON.parse(plan.get(file))).toEqual({ ...JSON.parse(read(root, file)), version: next });
    expect(plan.get('CHANGELOG.md')).toContain('## [Unreleased]\n\n## [' + next + '] - 2027-01-01');
    expect(plan.get('CHANGELOG.md')).toContain(original.slice(original.indexOf('## [' + current + ']')));
    expect(plan.get('README.md')).toContain('**Export.** New format.');
    expect(plan.get('README.md')).toContain('![Version v' + next + ']');
    expect(plan.get('docs/badges/version.svg')).toContain('>v' + next + '</text>');
    const longBadge = activeDocs(root, current, '100.20.30').get('docs/badges/version.svg');
    expect(longBadge).toContain('width="151"');
    expect(longBadge).toContain('x="106" y="15">v100.20.30');
    expect(plan.get(guide)).toContain('### Carried forward from v' + current);
    expect(workspaceVersion(root)).toBe(current);
    expect(read(root, 'CHANGELOG.md')).toBe(original);
  });

  it('adds a new support series without dropping earlier series', () => {
    const root = fixture();
    const major = nextVersion(current, 'major');
    const plan = planVersion(root, current, major);
    const policy = plan.get('.github/SECURITY.md');
    expect(policy).toContain('`' + major.replace(/\.0$/, '.x') + '`');
    expect(policy).toContain('`' + current.replace(/\.\d+$/, '.x') + '`');
  });

  it('rejects missing notes, impossible dates, duplicate entries and inconsistent packages or tags', () => {
    const root = fixture();
    const notes = read(root, 'CHANGELOG.md');
    expect(() => promote('## [Unreleased]\n## [4.0.0] - 2026-12-31', '4.0.0', '4.0.1', '2027-01-01')).toThrow(/bullets/);
    expect(() => promote(notes, current, next, '2027-02-30')).toThrow(/date/);
    expect(() => changelogVersions(notes + '\n## [' + current + ']', current)).toThrow(/Duplicate/);
    expect(() => workspaceVersion(root, 'v' + next)).toThrow(/Tag/);
    put(root, 'shared/package.json', JSON.stringify({ version: next }));
    expect(() => workspaceVersion(root)).toThrow(/shared/);
  });
});

describe('historical protection', () => {
  it('allows a clean tagged build once and blocks existing tags, duplicate destinations and downgrades', () => {
    const root = fixture();
    expect(() => guardBuild(root, current, current, [current])).not.toThrow();
    const path = folder(current) + '/structure.md';
    put(root, path, 'original');
    expect(() => guardBuild(root, current, current, [current])).toThrow(/tagged/);
    expect(() => guardBuild(root, current, current, [])).not.toThrow();
    expect(() => guardBuild(root, current, '1.0.0', [])).toThrow(/older/);
    put(root, folder(next) + '/structure.md', 'preserved');
    expect(() => guardBuild(root, current, next, [])).toThrow(/already exists/);
    expect(() => guardBuild(root, current, current, [])).toThrow(/newer/);
    expect(read(root, path)).toBe('original');
  });

  it('respects newer tags and store archives even without their release folders', () => {
    const root = fixture();
    expect(() => guardBuild(root, current, current, [next])).toThrow(/newer/);
    put(root, storeDir + '/' + prefix(next) + 'firefox.xpi', 'reserved');
    expect(() => guardBuild(root, current, current, [])).toThrow(/newer/);
    expect(() => guardBuild(root, current, next, [])).toThrow(/already exists/);
  });

  it('rolls back modified manifests and newly created downloads if verification fails', async () => {
    const root = fixture();
    const changes = planVersion(root, current, next);
    changes.set(folder(next) + '/structure.md', 'new');
    await expect(publish(root, changes, () => { throw new Error('verification failed'); })).rejects.toThrow(/verification failed/);
    expect(workspaceVersion(root)).toBe(current);
    expect(read(root, 'CHANGELOG.md')).toContain('### Added\n\n- **Export.**');
    expect(existsSync(join(root, folder(next)))).toBe(false);
  });
});

describe('release validation', () => {
  it('uses recorded sizes for absent versions and only links downloads present locally', async () => {
    const root = fixture();
    const notes = read(root, 'CHANGELOG.md');
    const records = read(root, guide);
    const entries = catalog(root, current, notes, records);
    const oldest = entries.at(-1);
    expect(oldest.archives[0]).toMatchObject({ name: 'claude-vault-1.0.0-chromium.zip', size: 392055 });
    expect(oldest.local).toBe(false);
    const files = await indexFiles(root, current, notes, records);
    const index = files.get('releases/README.md');
    expect(index).not.toContain('](v1.0.0/');
    expect(index).toContain(oldest.archives[0].hash);
    expect(index).toContain('392,055');
    expect(index).toContain('](v' + current + '/');
    expect(files.size).toBe(entries.length + 1);
    expect(files.get('releases/comparisons/SHA256SUMS.txt').trim().split('\n')).toHaveLength(entries.length - 1);
    const pdf = await PDFDocument.load(files.get('releases/comparisons/claude-vault-2.0.0-to-3.0.0.pdf'));
    expect(pdf.getTitle()).toContain('v2.0.0 to v3.0.0');
    expect(pdf.getPageCount()).toBe(1);
    expect(() => catalog(root, current, notes, records.replace('392,055', 'unknown'))).toThrow(/Invalid archive/);
  });

  it('checks the complete checksum list and the inner manifest even when an archive was rehashed', () => {
    const root = fixture();
    const zip = zipSync({ 'manifest.json': Buffer.from(JSON.stringify({ version: current, manifest_version: 3 })) });
    const files = new Map([['test.zip', zip]]);
    put(root, 'out/test.zip', zip);
    put(root, 'out/SHA256SUMS.txt', checksums(files));
    checkedFiles(root, 'out', ['test.zip'], (name: string) => name !== 'SHA256SUMS.txt');
    expect(() => manifest(zip, 'test.zip', next, 'firefox')).toThrow(/version/);
    expect(() => manifest(zip, 'firefox-unpacked.zip', current, 'firefox')).toThrow(/exactly one/);
    put(root, 'out/SHA256SUMS.txt', checksums(files).repeat(2));
    expect(() => checkedFiles(root, 'out', ['test.zip'], (n: string) => n.endsWith('.zip'))).toThrow(/SHA256/);
  });

  // Each tampering check regenerates the notes and all comparisons from source.
  it('validates a complete simulated bump, then detects stale docs, packages and rehashed PDFs', { timeout: 20_000 }, async () => {
    const root = fixture();
    const plan = planVersion(root, current, next);
    const files = await releaseDocuments(root, next, plan.get('CHANGELOG.md'));
    const store = new Map();
    for (const browser of targets) {
      const raw = Buffer.from(JSON.stringify({ version: next, manifest_version: 3 }));
      const zip = zipSync({ 'manifest.json': raw });
      files.set(flatName(next, browser), zip);
      put(root, 'extension/dist/' + browser + '/manifest.json', raw);
      for (const name of storeNames(next, browser)) {
        store.set(name, name.endsWith('-unpacked.zip') ? zipSync({ ['claude-vault-' + browser + '/manifest.json']: raw }) : zip);
      }
    }
    updateRecords(root, plan, current, next, files);
    const index = await indexFiles(root, next, plan.get('CHANGELOG.md'), plan.get(guide));
    for (const [name, data] of index) plan.set(name, data);
    plan.set('structure.md', files.get('structure.md'));
    for (const [dest, set] of [[folder(next), files], [storeDir, store]] as const) {
      for (const [name, data] of set) plan.set(dest + '/' + name, data);
      plan.set(dest + '/SHA256SUMS.txt', checksums(set));
    }
    await publish(root, plan, () => checkRelease(root, { tag: 'v' + next }));
    expect(workspaceVersion(root)).toBe(next);
    const comparison = 'releases/comparisons/claude-vault-' + current + '-to-' + next + '.pdf';
    expect(read(root, 'releases/README.md')).toContain(comparison.slice('releases/'.length));
    for (const path of ['releases/README.md', comparison, 'releases/comparisons/SHA256SUMS.txt']) {
      put(root, path, 'stale');
      await expect(checkRelease(root)).rejects.toThrow(/Stale releases/);
      put(root, path, plan.get(path));
    }
    put(root, 'README.md', read(root, 'README.md').replace('v' + next, 'v' + current));
    await expect(checkRelease(root)).rejects.toThrow(/README/);
    put(root, 'README.md', plan.get('README.md'));
    const file = folder(next) + '/' + flatName(next, 'firefox');
    put(root, file, 'changed');
    await expect(checkRelease(root)).rejects.toThrow(/SHA256/);
    put(root, file, files.get(flatName(next, 'firefox')));
    const other = await releaseDocuments(root, next, plan.get('CHANGELOG.md').replace('New format.', 'Different feature.'));
    const pdf = prefix(next) + 'release-notes.pdf';
    files.set(pdf, other.get(pdf));
    put(root, folder(next) + '/' + pdf, files.get(pdf));
    put(root, folder(next) + '/SHA256SUMS.txt', checksums(files));
    await expect(checkRelease(root)).rejects.toThrow(/does not match CHANGELOG/);
  });
});
