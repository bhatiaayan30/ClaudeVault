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
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { zipSync } from 'fflate';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(root, '..');
const { version } = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
const ALL = ['chromium', 'firefox', 'safari', 'orion'];
const aliases = { chrome: 'chromium', brave: 'chromium', edge: 'chromium' };
const requested = process.argv.slice(2).map((a) => aliases[a] ?? a);
for (const target of requested) {
  if (!ALL.includes(target)) throw new Error(`Unknown build target ${target}`);
}
const targets = requested.length ? [...new Set(requested)] : [...ALL];

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const FIXED_MTIME = new Date('2026-01-01T00:00:00Z'); // reproducible zips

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

async function buildTarget(target) {
  const outDir = join(root, 'dist', target);
  rmSync(outDir, { recursive: true, force: true });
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
    base: './',
    publicDir: join(root, 'public'),
    plugins: [react()],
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
  return outDir;
}

const releaseDir = join(root, 'dist', 'release');
const browserPackagesDir = join(repoRoot, 'releases', `v${version}`);
if (targets.length === ALL.length) {
  // Wipe stale archives when rebuilding every target so SHA256SUMS.txt only lists current outputs.
  rmSync(releaseDir, { recursive: true, force: true });
  // Remove only known generated ZIPs for this version, including the retired Chrome/Edge duplicates.
  if (existsSync(browserPackagesDir)) {
    for (const suffix of ['chrome', 'edge', 'chromium', 'firefox', 'safari', 'orion']) {
      rmSync(join(browserPackagesDir, `claude-vault-${version}-${suffix}.zip`), { force: true });
    }
  }
}
mkdirSync(releaseDir, { recursive: true });
mkdirSync(browserPackagesDir, { recursive: true });
const writeArtifact = (name, data) => {
  writeFileSync(join(releaseDir, name), data);
  return `${name} (${(data.length / 1024).toFixed(0)} KB)`;
};
const writeExtensionZip = (name, data) => {
  writeFileSync(join(browserPackagesDir, name), data);
  return `releases/v${version}/${name} (${(data.length / 1024).toFixed(0)} KB)`;
};

for (const target of targets) {
  const outDir = await buildTarget(target);
  const flatZip = zipDir(outDir);
  const produced = [];
  if (target === 'chromium') {
    produced.push(writeArtifact(`claude-vault-${version}-chromium-unpacked.zip`, zipDir(outDir, 'claude-vault-chromium/')));
    produced.push(writeArtifact(`claude-vault-${version}-chromium-store.zip`, flatZip));
    produced.push(writeExtensionZip(`claude-vault-${version}-chromium-edge.zip`, flatZip));
  } else if (target === 'firefox') {
    produced.push(writeArtifact(`claude-vault-${version}-firefox-unpacked.zip`, zipDir(outDir, 'claude-vault-firefox/')));
    produced.push(writeArtifact(`claude-vault-${version}-firefox.xpi`, flatZip));
    produced.push(writeExtensionZip(`claude-vault-${version}-firefox.zip`, flatZip));
  } else if (target === 'safari') {
    produced.push(writeArtifact(`claude-vault-${version}-safari-unpacked.zip`, zipDir(outDir, 'claude-vault-safari/')));
    produced.push(writeExtensionZip(`claude-vault-${version}-safari.zip`, flatZip));
  } else {
    produced.push(writeArtifact(`claude-vault-${version}-orion.zip`, flatZip));
    produced.push(writeExtensionZip(`claude-vault-${version}-orion.zip`, flatZip));
  }
  console.log(`built ${target}: dist/${target}/  ->  ${produced.join(', ')}`);
}

const sums = readdirSync(releaseDir)
  .filter((name) => name.endsWith('.zip') || name.endsWith('.xpi'))
  .sort()
  .map((name) => `${createHash('sha256').update(readFileSync(join(releaseDir, name))).digest('hex')}  ${name}`);
writeFileSync(join(releaseDir, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
