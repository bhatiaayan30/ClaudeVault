import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = fileURLToPath(new URL('../', import.meta.url));
export const manifests = ['package.json', 'shared/package.json', 'extension/package.json', 'standalone/package.json'];
export const guide = 'docs/distribution/browser-packages.md';
export const read = (root, file) => readFileSync(join(root, file), 'utf8');

// Use the subset of stable SemVer accepted by all browser manifests.
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
function parts(value) {
  if (typeof value !== 'string' || !stable.test(value) || value === '0.0.0' ||
      value.split('.').some((n) => Number(n) > 65535)) {
    throw new Error('Expected browser version X.Y.Z with components from 0 to 65535, got ' + value);
  }
  return value.split('.').map(Number);
}

export function compare(a, b) {
  const x = parts(a);
  const y = parts(b);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

export function nextVersion(current, request) {
  const n = parts(current);
  const index = ['major', 'minor', 'patch'].indexOf(request);
  let version = request.replace(/^v/, '');
  if (index >= 0) {
    n[index]++;
    version = n.fill(0, index + 1).join('.');
  }
  if (compare(version, current) <= 0) throw new Error('Choose a version higher than ' + current);
  return version;
}

export function workspaceVersion(root, tag) {
  const versions = manifests.map((file) => JSON.parse(read(root, file)).version);
  const version = versions[0];
  parts(version);
  versions.forEach((v, i) => {
    if (v !== version) throw new Error(manifests[i] + ' has version ' + v + ', expected ' + version);
  });
  if (tag !== undefined && tag !== version && tag !== 'v' + version) {
    throw new Error('Tag ' + tag + ' does not match workspace version ' + version);
  }
  return version;
}

export function changelogVersions(text, current) {
  const headings = [...text.matchAll(/^## \[([^\]]+)\](.*)$/gm)];
  const [unreleased, ...entries] = headings;
  if (unreleased?.[1] !== 'Unreleased' || entries[0]?.[1] !== current) {
    throw new Error('CHANGELOG.md must start with [Unreleased] followed by [' + current + ']');
  }
  return entries.map(([, version, suffix], i) => {
    if (i && compare(entries[i - 1][1], version) <= 0) throw new Error('Duplicate or unordered changelog version ' + version);
    if (compare(version, '4.0.0') >= 0) {
      const date = /^ - (\d{4}-\d{2}-\d{2})$/.exec(suffix)?.[1];
      if (!date || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
        throw new Error('Expected a valid date for [' + version + '] in CHANGELOG.md');
      }
    }
    return version;
  });
}

export function localTags(root) {
  if (!existsSync(join(root, '.git'))) return [];
  return execFileSync('git', ['for-each-ref', '--format=%(refname:strip=2)', 'refs/tags'],
    { cwd: root, encoding: 'utf8' }).split(/\r?\n/).map((t) => t.replace(/^v/, '')).filter((v) => stable.test(v));
}

export function list(root, dir) {
  const path = join(root, dir);
  return existsSync(path) ? readdirSync(path) : [];
}

export function rejectLinks(root, relative) {
  let path = root;
  for (const part of relative.split('/')) {
    path = join(path, part);
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error('Refusing to write through a link at ' + path);
    }
  }
}

// Check independent records before even a single-target build. A new checkout
// of a tag may produce its artifacts once, but must never replace a prior set.
export function guardBuild(root, current, target, tags = localTags(root)) {
  if (workspaceVersion(root) !== current) throw new Error('Workspace changed during build');
  changelogVersions(read(root, 'CHANGELOG.md'), current);
  const records = read(root, guide);
  if (!records.includes('## Current local build · v' + current + '\n') ||
      !records.split('\n').some((l) => l.startsWith('| `' + current + '` |') && l.includes('Current local build'))) {
    throw new Error('Current release in ' + guide + ' must be v' + current);
  }
  if (compare(target, current) < 0) throw new Error('Refusing to build an older version');
  for (const dir of ['releases/v' + target, 'extension/dist/release']) rejectLinks(root, dir);
  const folders = list(root, 'releases').filter((n) => /^v\d+\.\d+\.\d+$/.test(n)).map((n) => n.slice(1));
  const packages = list(root, 'extension/dist/release').flatMap((n) =>
    n.match(/^claude-vault-(\d+\.\d+\.\d+)-/)?.slice(1) ?? []);
  const recorded = [...records.matchAll(/^\| `(\d+\.\d+\.\d+)` \|/gm)].map((m) => m[1]);
  const existing = [...folders, ...packages];
  for (const v of [...existing, ...recorded, ...tags]) {
    if (compare(v, target) > 0) throw new Error('Refusing to overwrite history. Found newer v' + v);
  }
  if (target !== current && [...existing, ...recorded, ...tags].includes(target)) {
    throw new Error('Version v' + target + ' already exists');
  }
  if (tags.includes(target) && existing.includes(target)) {
    throw new Error('Refusing to overwrite tagged v' + target);
  }
}
