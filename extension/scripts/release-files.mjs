import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { rejectLinks } from '../../scripts/versions.mjs';

export const storeDir = 'extension/dist/release';
export const folder = (version) => 'releases/v' + version;
export const prefix = (version) => 'claude-vault-' + version + '-';
export const targets = ['chromium', 'firefox', 'safari', 'orion'];
export const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function flatName(version, browser) {
  const suffix = browser === 'chromium' && version !== '1.0.0' ? 'chromium-edge' : browser;
  return prefix(version) + suffix + '.zip';
}

export function storeNames(version, browser) {
  const names = {
    chromium: ['chromium-store.zip', 'chromium-unpacked.zip'],
    firefox: ['firefox.xpi', 'firefox-unpacked.zip'],
    safari: ['safari-unpacked.zip'],
    orion: ['orion.zip'],
  };
  return names[browser].map((name) => prefix(version) + name);
}

export function releaseFiles(version) {
  return [...targets.map((t) => flatName(version, t)), 'structure.md', prefix(version) + 'release-notes.pdf'];
}

export function checksums(files) {
  return [...files.keys()].sort().map((name) => hash(files.get(name)) + '  ' + name + '\n').join('');
}

export function archiveRecord(version, files) {
  return targets.map((browser) => {
    const name = flatName(version, browser);
    const bytes = files.get(name);
    return '`' + name.slice(prefix(version).length) + '` (`' + bytes.length.toLocaleString('en-US') +
      '` B, `' + hash(bytes) + '`)';
  }).join(' · ');
}

// Use sibling files for atomic replacements on Windows as well as Unix. Roll
// back earlier writes if publishing or the final consistency check fails.
export async function publish(root, changes, verify) {
  const originals = new Map();
  const created = new Set();
  function replace(path, bytes) {
    const tmp = path + '.tmp-' + process.pid;
    writeFileSync(tmp, bytes, { flag: 'wx' });
    try {
      renameSync(tmp, path);
    } catch (error) {
      unlinkSync(tmp);
      throw error;
    }
  }
  try {
    for (const [name, data] of changes) {
      rejectLinks(root, name);
      const path = join(root, name);
      const previous = existsSync(path) ? readFileSync(path) : undefined;
      if (previous?.equals(Buffer.from(data))) continue;
      if (!existsSync(dirname(path))) {
        mkdirSync(dirname(path), { recursive: true });
        created.add(dirname(path));
      }
      replace(path, data);
      originals.set(path, previous);
    }
    await verify();
  } catch (error) {
    for (const [path, bytes] of [...originals].reverse()) {
      if (bytes) replace(path, bytes);
      else unlinkSync(path);
    }
    for (const dir of created) rmdirSync(dir);
    throw error;
  }
}
