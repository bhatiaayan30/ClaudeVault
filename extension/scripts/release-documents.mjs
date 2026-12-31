import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { releaseNotes, renderNotes } from './release-notes.mjs';

const excluded = new Set([
  '.git', '.turbo', '.pnpm-store', 'node_modules', 'dist', 'releases', 'coverage',
  'tmp', '.cache', '.idea', '.vscode', '.venv', '__pycache__', '.DS_Store', 'Thumbs.db',
]);

/** List only project files, including new source files before they are committed.
 * Unpacked source distributions can also build without a Git checkout. */
export function sourceTree(root, version) {
  const files = existsSync(join(root, '.git'))
    ? new Set(execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
      { cwd: root, encoding: 'utf8' }).split('\0'))
    : null;
  const dirs = new Set();
  for (const file of files ?? []) {
    for (let slash = file.indexOf('/'); slash >= 0; slash = file.indexOf('/', slash + 1)) {
      dirs.add(file.slice(0, slash));
    }
  }
  let count = 0;
  const tree = ['ClaudeVault/'];
  function visit(dir, prefix) {
    const entries = readdirSync(join(root, dir), { withFileTypes: true });
    const children = entries
      .filter(({ name }) => !excluded.has(name) && !/(\.log|\.xpi|\.zip|-backup|-before-)$/i.test(name) && !name.startsWith('.env'))
      .filter((entry) => {
        const path = dir + entry.name;
        if (entry.isDirectory()) return !files || dirs.has(path);
        return entry.isFile() && (!files || files.has(path));
      })
      .map((entry) => ({ name: entry.name, folder: entry.isDirectory() }));
    if (!dir && !children.some(({ name }) => name === 'structure.md')) {
      children.push({ name: 'structure.md', folder: false });
    }
    children.sort((a, b) => Number(b.folder) - Number(a.folder) || (a.name < b.name ? -1 : 1));
    for (const [i, entry] of children.entries()) {
      const last = i === children.length - 1;
      tree.push(prefix + (last ? '└── ' : '├── ') + entry.name + (entry.folder ? '/' : ''));
      if (entry.folder) visit(dir + entry.name + '/', prefix + (last ? '    ' : '│   '));
      else count++;
    }
  }
  visit('', '');
  return [
    '# Claude Vault v' + version + ' | Repository structure',
    '',
    'This version contains **' + count + ' project files**. The tree includes source code, tests, assets, documentation and build configuration. It excludes generated builds, dependencies, local caches and Git metadata.',
    '',
    '## Directory guide',
    '',
    '| Directory | Contents |',
    '| --- | --- |',
    '| `extension/` | Browser manifests, popup, Vault, viewer, page scripts and packaging tools |',
    '| `shared/` | Conversation parsers, exporters, usage tracking, bulk jobs and local storage |',
    '| `standalone/` | Bookmarklet and console exports |',
    '| `docs/` | Installation, development, privacy and distribution guides |',
    '| `scripts/` and `config/` | Version checks, fixture tools and shared TypeScript settings |',
    '| `.github/` | CI, tagged releases and contribution guidelines |',
    '',
    '## Complete file tree',
    '',
    '```text', ...tree, '```', '',
  ].join('\n');
}

export async function releaseDocuments(root, version, changes) {
  const pdf = await renderNotes(releaseNotes(changes, version));
  return new Map([
    ['structure.md', sourceTree(root, version)],
    ['claude-vault-' + version + '-release-notes.pdf', pdf],
  ]);
}
