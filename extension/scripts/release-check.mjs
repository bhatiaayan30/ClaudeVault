import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { changelogVersions, guide, list, read, repoRoot, workspaceVersion } from '../../scripts/versions.mjs';
import { sourceTree } from './release-documents.mjs';
import { archiveRecord, checksums, flatName, folder, hash, prefix, releaseFiles, storeDir, storeNames, targets } from './release-files.mjs';
import { releaseNotes, renderNotes } from './release-notes.mjs';
import { activeDocs } from './release-plan.mjs';
import { comparisons, indexFiles } from './release-index.mjs';

function check(ok, message) {
  if (!ok) throw new Error(message);
}

export function checkedFiles(root, dir, expected, filter = () => true) {
  const names = list(root, dir).filter(filter);
  const missing = expected.filter((n) => !names.includes(n));
  const extra = names.filter((n) => !expected.includes(n));
  check(!missing.length && !extra.length, dir + ' missing [' + missing + '] unexpected [' + extra + ']');
  const files = new Map(expected.map((name) => [name, readFileSync(join(root, dir, name))]));
  check(read(root, dir + '/SHA256SUMS.txt') === checksums(files), dir + '/SHA256SUMS.txt is incomplete or stale');
  return files;
}

export function manifest(bytes, name, version, browser) {
  const expected = name.endsWith('-unpacked.zip') ? 'claude-vault-' + browser + '/manifest.json' : 'manifest.json';
  let count = 0;
  const entries = unzipSync(bytes, { filter(entry) {
    if (!/(^|\/)manifest\.json$/.test(entry.name)) return false;
    count++;
    check(entry.originalSize <= 1024 * 1024, name + ' manifest is too large');
    return true;
  } });
  check(count === 1 && entries[expected], name + ' must contain exactly one ' + expected);
  const raw = Buffer.from(entries[expected]);
  const data = JSON.parse(raw.toString('utf8'));
  check(data.version === version && data.manifest_version === 3, name + ' expected MV3 version ' + version);
  return raw;
}

function checkStore(root, version, files) {
  const expected = targets.flatMap((t) => storeNames(version, t));
  const store = checkedFiles(root, storeDir, expected, (n) => n.startsWith(prefix(version)));
  for (const browser of targets) {
    const flat = flatName(version, browser);
    const unpacked = readFileSync(join(root, 'extension/dist', browser, 'manifest.json'));
    check(unpacked.equals(manifest(files.get(flat), flat, version, browser)), flat + ' differs from the unpacked manifest');
    for (const name of storeNames(version, browser)) {
      const bytes = store.get(name);
      check(unpacked.equals(manifest(bytes, name, version, browser)), 'Wrong manifest in ' + name);
      if (!name.endsWith('-unpacked.zip')) check(bytes.equals(files.get(flat)), name + ' differs from ' + flat);
    }
  }
}

async function checkFolder(root, version, current, records, changelog) {
  const dir = folder(version);
  const files = checkedFiles(root, dir, releaseFiles(version), (name) => name !== 'SHA256SUMS.txt');
  const row = records.split('\n').find((line) => line.startsWith('| `' + version + '` |'));
  check(row?.includes('`' + dir + '/`') && row.endsWith(' | ' + archiveRecord(version, files) + ' |'),
    'Check archive names, sizes and hashes for ' + dir + ' in ' + guide);
  const tree = files.get('structure.md').toString('utf8');
  check(tree.startsWith('# Claude Vault v' + version + ' |'), dir + ' has the wrong source inventory');
  const pdfName = prefix(version) + 'release-notes.pdf';
  const pdfBytes = files.get(pdfName);
  const pdf = await PDFDocument.load(pdfBytes);
  check(pdf.getPageCount() > 0 && pdf.getTitle() === 'Claude Vault v' + version + ' | Release notes' &&
    pdf.getSubject()?.endsWith('v' + version), 'Wrong PDF version in ' + pdfName);
  if (current) {
    check(tree === read(root, 'structure.md') && tree === sourceTree(root, version), 'Stale source tree for ' + dir);
    const generated = await renderNotes(releaseNotes(changelog, version));
    check(pdfBytes.equals(generated), pdfName + ' does not match CHANGELOG.md');
    checkStore(root, version, files);
  } else {
    for (const browser of targets) {
      const name = flatName(version, browser);
      manifest(files.get(name), name, version, browser);
    }
  }
  const summary = records.split('\n').find((line) => line.startsWith('| v' + version + ' |'));
  check(summary?.includes(hash(checksums(files))), 'Missing or mismatched checksum record for ' + dir);
}

export async function checkRelease(root, { tag, all = false } = {}) {
  const current = workspaceVersion(root, tag);
  const changelog = read(root, 'CHANGELOG.md');
  const versions = changelogVersions(changelog, current);
  const records = activeDocs(root, current).get(guide);
  const rows = records.split('\n').filter((l) => /^\| `\d+\.\d+\.\d+` \|/.test(l));
  const summaries = [...records.matchAll(/^\| v(\d+\.\d+\.\d+) \| .+ \| `[0-9a-f]{64}` \|$/gm)];
  check(summaries.length === versions.length && summaries.every((m, i) => m[1] === versions[i]),
    'Checksum records in ' + guide + ' disagree with CHANGELOG.md');
  check(rows.length === versions.length && versions.every((v, i) =>
    rows[i].startsWith('| `' + v + '` | `' + folder(v) + '/` |') &&
    rows[i].includes('Current local build') === (i === 0)), 'Version history in ' + guide + ' disagrees with CHANGELOG.md');
  const local = list(root, 'releases').filter((name) => /^v\d/.test(name)).map((n) => n.slice(1));
  for (const v of local) check(versions.includes(v), 'Unrecognized local release v' + v);
  const selected = all ? versions : [...new Set([current, ...local])];
  for (const v of selected) await checkFolder(root, v, v === current, records, changelog);
  const index = await indexFiles(root, current, changelog, records);
  for (const [path, bytes] of index) {
    check(readFileSync(join(root, path)).equals(Buffer.from(bytes)), 'Stale ' + path + '. Run pnpm release:index');
  }
  for (const name of list(root, comparisons)) {
    check(index.has(comparisons + '/' + name), 'Unexpected comparison file ' + name);
  }
  for (const name of list(root, storeDir)) {
    if (name === 'SHA256SUMS.txt' || name.startsWith(prefix(current))) continue;
    const v = name.match(/^claude-vault-(\d+\.\d+\.\d+)-/)?.[1];
    const browser = targets.find((t) => storeNames(v, t).includes(name));
    check(versions.includes(v) && browser, 'Unexpected package ' + name);
    manifest(readFileSync(join(root, storeDir, name)), name, v, browser);
  }
  return selected;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2).filter((arg) => arg !== '--');
  const all = args.includes('--all');
  const remaining = args.filter((arg) => arg !== '--all');
  if (remaining.length && (remaining.length !== 2 || remaining[0] !== '--tag')) {
    throw new Error('Usage: pnpm release:check [-- --all] [--tag vX.Y.Z]');
  }
  const checked = await checkRelease(repoRoot, { tag: remaining[1], all });
  console.log('Verified releases ' + checked.map((v) => 'v' + v).join(', ') + ' and store packages.');
}
