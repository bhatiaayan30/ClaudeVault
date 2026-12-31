// Articulated by Ayan Bhatia

// Builds the extension for each browser target and packages both sideload and store-ready artifacts.
//   node scripts/build.mjs               -> chromium + firefox + safari + orion
//   node scripts/build.mjs edge          -> shared Chromium target
//
// Outputs (extension/dist):
//   chromium/  firefox/  safari/  orion/               unpacked builds
//   release/claude-vault-<v>-chromium-unpacked.zip   one top-level folder (manual Load unpacked)
//   release/claude-vault-<v>-chromium-store.zip      manifest.json at ZIP root (Chrome / Edge stores)
//   release/claude-vault-<v>-firefox-unpacked.zip    one top-level folder (manual about:debugging manifest load)
//   release/claude-vault-<v>-firefox.xpi             manifest.json at ZIP root (Firefox / AMO)
//   release/claude-vault-<v>-safari-unpacked.zip     one top-level folder (xcrun safari-web-extension-converter)
//   release/claude-vault-<v>-orion.zip               manifest.json at ZIP root (Orion Install from File)
//   release/SHA256SUMS.txt
//
// Outputs (releases/v<version>/ — 4 flat-root ZIPs):
//   claude-vault-<v>-chromium-edge.zip     Chrome / Brave / Edge
//   claude-vault-<v>-firefox.zip
//   claude-vault-<v>-safari.zip
//   claude-vault-<v>-orion.zip
//   structure.md and claude-vault-<v>-release-notes.pdf (full builds)
//   SHA256SUMS.txt
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { firefoxDependencies } from './firefox-dependencies.mjs';
import { changelogVersions, guardBuild, guide, nextVersion, read, rejectLinks, workspaceVersion } from '../../scripts/versions.mjs';
import { indexFiles } from './release-index.mjs';
import { releaseEntry } from './release-notes.mjs';
import { releaseDocuments } from './release-documents.mjs';
import { checkRelease } from './release-check.mjs';
import { checksums, flatName, folder, publish, releaseFiles, storeDir, storeNames, targets as ALL } from './release-files.mjs';
import { planVersion, updateRecords } from './release-plan.mjs';
import { zipSync } from 'fflate';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Rolldown emits module paths relative to the process directory in readable bundles.
// Use the same paths for workspace, direct script and release builds.
process.chdir(root);
const repoRoot = resolve(root, '..');
const current = workspaceVersion(repoRoot);
const args = process.argv.slice(2).filter((arg) => arg !== '--');
const bump = args[0] === '--bump';
const indexOnly = args.length === 1 && args[0] === '--index';
const dryRun = bump && args.includes('--dry-run');
const values = args.slice(1).filter((arg) => arg !== '--dry-run');
if (bump && values.length !== 1) throw new Error('Usage: pnpm version:bump patch|minor|major|X.Y.Z [--dry-run]');
const version = bump ? nextVersion(current, values[0]) : current;
const aliases = { chrome: 'chromium', brave: 'chromium', edge: 'chromium' };
const requested = bump || indexOnly ? [] : args.map((a) => Object.hasOwn(aliases, a) ? aliases[a] : a);
for (const target of requested) {
  if (!ALL.includes(target)) throw new Error(`Unknown build target ${target}`);
}
const targets = requested.length ? [...new Set(requested)] : [...ALL];

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const FIXED_MTIME = new Date(2026, 0, 1); // ZIP stores local calendar fields without a timezone

function manifestFor(target) {
  const base = readJson(join(root, 'manifest/base.json'));
  const webkit = target === 'safari' || target === 'orion' ? readJson(join(root, 'manifest/webkit.json')) : {};
  const patch = readJson(join(root, `manifest/${target}.json`));
  const manifest = { ...base, ...webkit, ...patch, version };
  const extraPermissions = [...(webkit.permissions ?? []), ...(patch.permissions ?? [])];
  if (extraPermissions.length) {
    manifest.permissions = [...new Set([...(base.permissions ?? []), ...extraPermissions])];
  }
  return manifest;
}

function listFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(p);
    }
  };
  walk(dir);
  return out;
}

function zipDir(dir, prefix = '') {
  const files = {};
  for (const p of listFiles(dir)) files[prefix + relative(dir, p).split('\\').join('/')] = readFileSync(p);
  return zipSync(files, { level: 9, mtime: FIXED_MTIME });
}

async function buildTarget(target, stage, about) {
  const outDir = join(stage, target);
  const common = {
    configFile: false,
    logLevel: 'warn',
    mode: 'production',
    define: { 'process.env.NODE_ENV': '"production"' },
  };

  // 1) Popup (also serves as Side Panel / Sidebar), format viewer and Vault
  await build({
    ...common,
    root: join(root, 'src/popup'),
    define: { ...common.define, __VAULT_ABOUT__: JSON.stringify(about) },
    base: './',
    publicDir: join(root, 'public'),
    plugins: [react(), target === 'firefox' && firefoxDependencies()],
    build: {
      outDir,
      emptyOutDir: true,
      minify: false, // readable output on purpose: easy to audit for a privacy-first tool
      target: 'es2022',
      rollupOptions: {
        input: {
          popup: join(root, 'src/popup/popup.html'),
          viewer: join(root, 'src/popup/viewer.html'),
          vault: join(root, 'src/popup/vault.html'),
        },
      },
    },
  });

  // 2) Content script and page-world interceptor (plus isolated-world injector on Safari/Orion): self-contained classic scripts (IIFE)
  const scripts = [
    ['content', 'CceContent', 'src/content/index.ts'],
    ['interceptor', 'CceInterceptor', 'src/page/interceptor.ts'],
    ...(target === 'safari' || target === 'orion' ? [['injector', 'CceInjector', 'src/page/injector.ts']] : []),
  ];
  for (const [entry, name, srcPath] of scripts) {
    await build({
      ...common,
      publicDir: false,
      build: {
        outDir,
        emptyOutDir: false,
        minify: false,
        target: 'es2022',
        lib: {
          entry: join(root, srcPath),
          name,
          formats: ['iife'],
          fileName: () => `${entry}.js`,
        },
      },
    });
  }

  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifestFor(target), null, 2) + '\n');
  writeFileSync(join(outDir, 'license.txt'), read(repoRoot, 'LICENSE'));
  return outDir;
}

const full = targets.length === ALL.length;
const dir = folder(version);
if (indexOnly) rejectLinks(repoRoot, 'extension/dist');
else guardBuild(repoRoot, current, version);

if (dryRun) {
  console.log('Preview: ' + current + ' -> ' + version + ' (' + dir + '/). No files will change.');
  if (!/^[-*] \S/m.test(read(repoRoot, 'CHANGELOG.md').split('## [' + current + ']')[0])) {
    console.log('Add release bullets under [Unreleased] before running without --dry-run.');
  } else {
    const plan = planVersion(repoRoot, current, version);
    console.log([...plan.keys()].join('\n'));
  }
  process.exit(0);
}

// A partial build keeps the checksums of the other current targets. Never
// include an arbitrary filename from a directory listing in a checksum file.
function stageFiles(changes, dest, files, expected) {
  for (const [name, bytes] of files) changes.set(dest + '/' + name, bytes);
  if (!full) {
    for (const name of expected) {
      const path = join(repoRoot, dest, name);
      if (!files.has(name) && existsSync(path)) files.set(name, readFileSync(path));
    }
  }
  changes.set(dest + '/SHA256SUMS.txt', checksums(files));
}

async function assemble(stage) {
  const changes = bump ? planVersion(repoRoot, current, version) : new Map();
  const notes = changes.get('CHANGELOG.md') ?? read(repoRoot, 'CHANGELOG.md');
  const release = full ? await releaseDocuments(repoRoot, version, notes) : new Map();
  const about = {
    license: readJson(join(repoRoot, 'package.json')).license,
    releases: changelogVersions(notes, version).map((v) => releaseEntry(notes, v)),
  };
  const store = new Map();
  for (const target of targets) {
    const built = await buildTarget(target, stage, about);
    const flat = zipDir(built);
    release.set(flatName(version, target), flat);
    for (const name of storeNames(version, target)) {
      store.set(name, name.endsWith('-unpacked.zip') ? zipDir(built, 'claude-vault-' + target + '/') : flat);
    }
    console.log('Built ' + target + ' for v' + version);
  }
  if (full) {
    changes.set('structure.md', release.get('structure.md'));
    updateRecords(repoRoot, changes, current, version, release);
    const index = await indexFiles(repoRoot, version, notes, changes.get(guide));
    for (const [path, content] of index) changes.set(path, content);
  }
  stageFiles(changes, dir, release, releaseFiles(version));
  stageFiles(changes, storeDir, store, ALL.flatMap((t) => storeNames(version, t)));
  return changes;
}

async function runBuild() {
  const stage = mkdtempSync(join(root, 'dist', '.building-'));
  const replaced = [];
  let complete = false;
  try {
    const changes = await assemble(stage);
    guardBuild(repoRoot, current, version);
    for (const target of targets) {
      rejectLinks(repoRoot, 'extension/dist/' + target);
      const dest = join(root, 'dist', target);
      const previous = join(stage, 'old-' + target);
      if (existsSync(dest)) renameSync(dest, previous);
      replaced.push({ dest, previous, target });
      renameSync(join(stage, target), dest);
    }
    await publish(repoRoot, changes, async () => {
      if (full) await checkRelease(repoRoot);
    });
    complete = true;
  } catch (error) {
    for (const { dest, previous, target } of replaced.reverse()) {
      if (existsSync(dest)) renameSync(dest, join(stage, target));
      if (existsSync(previous)) renameSync(previous, dest);
    }
    throw error;
  } finally {
    // Retain any original unpacked target if the OS refused to restore it.
    if (complete || !replaced.some(({ previous }) => existsSync(previous))) {
      rmSync(stage, { recursive: true, force: true });
    } else {
      console.error('Previous unpacked build retained in ' + stage);
    }
  }
  console.log('Wrote ' + dir + '/' + (full ? ' and verified the release.' : ' (targeted build).'));
}

mkdirSync(join(root, 'dist'), { recursive: true });
const lock = join(root, 'dist', '.release.lock');
writeFileSync(lock, String(process.pid), { flag: 'wx' });
try {
  if (indexOnly) {
    const index = await indexFiles(repoRoot, version, read(repoRoot, 'CHANGELOG.md'), read(repoRoot, guide));
    await publish(repoRoot, index, () => checkRelease(repoRoot));
    console.log('Verified releases/README.md and ' + (index.size - 2) + ' comparison PDFs.');
  } else {
    await runBuild();
  }
} finally {
  unlinkSync(lock);
}
