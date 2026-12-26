// Articulated by Ayan Bhatia

// Builds the extension for each target and packages a release artifact.
//   node scripts/build.mjs              -> chromium + firefox
//   node scripts/build.mjs chromium     -> one target
//
// Outputs (extension/dist):
//   chromium/  firefox/                       unpacked builds (Load unpacked / temporary add-on)
//   release/claude-chat-exporter-<v>-chromium.zip   zip with one top-level folder (unzip, then Load unpacked)
//   release/claude-chat-exporter-<v>-firefox.xpi    zip with manifest at the root (unsigned, see INSTALL.md)
//   release/SHA256SUMS.txt
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { zipSync } from 'fflate';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(root, '..');
const { version } = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
const ALL = ['chromium', 'firefox'];
const targets = process.argv.slice(2).filter((a) => ALL.includes(a));
if (!targets.length) targets.push(...ALL);

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const FIXED_MTIME = new Date('2026-01-01T00:00:00Z'); // reproducible zips

function manifestFor(target) {
  const manifest = { ...readJson(join(root, 'manifest/base.json')), version };
  Object.assign(manifest, readJson(join(root, `manifest/${target}.json`))); // per-target patch: chromium.json or firefox.json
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

  // 1) Popup and print page (HTML entries + React)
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
      rollupOptions: { input: { popup: join(root, 'src/popup/popup.html'), print: join(root, 'src/popup/print.html'), vault: join(root, 'src/popup/vault.html') } },
    },
  });

  // 2) Content script and page-world interceptor: each must be one self-contained classic script (IIFE)
  for (const [entry, name] of [['content', 'CceContent'], ['interceptor', 'CceInterceptor']]) {
    await build({
      ...common,
      publicDir: false,
      build: {
        outDir,
        emptyOutDir: false,
        minify: false,
        target: 'es2022',
        lib: {
          entry: join(root, entry === 'content' ? 'src/content/index.ts' : 'src/page/interceptor.ts'),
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
mkdirSync(releaseDir, { recursive: true });
const sums = [];

for (const target of targets) {
  const outDir = await buildTarget(target);
  const artifact =
    target === 'chromium'
      ? { name: `claude-chat-exporter-${version}-chromium.zip`, data: zipDir(outDir, 'claude-chat-exporter-chromium/') }
      : { name: `claude-chat-exporter-${version}-firefox.xpi`, data: zipDir(outDir) };
  writeFileSync(join(releaseDir, artifact.name), artifact.data);
  sums.push(`${createHash('sha256').update(artifact.data).digest('hex')}  ${artifact.name}`);
  console.log(`built ${target}: dist/${target}/  ->  dist/release/${artifact.name} (${(artifact.data.length / 1024).toFixed(0)} KB)`);
}

writeFileSync(join(releaseDir, 'SHA256SUMS.txt'), sums.sort().join('\n') + '\n');
