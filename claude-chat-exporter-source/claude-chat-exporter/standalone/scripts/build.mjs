// Articulated by Ayan Bhatia

// Builds the no-install versions of the exporter.
//   dist/claude-chat-exporter.js       readable console script (paste into DevTools)
//   dist/claude-chat-exporter.min.js   minified
//   dist/bookmarklet.html              page with drag-to-bookmarks-bar links (Markdown export + "copy for context")
import { build } from 'vite';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

for (const [minify, file] of [[false, 'claude-chat-exporter.js'], [true, 'claude-chat-exporter.min.js']]) {
  await build({
    configFile: false,
    logLevel: 'warn',
    mode: 'production',
    publicDir: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      outDir: dist,
      emptyOutDir: false,
      minify,
      target: 'es2022',
      lib: { entry: join(root, 'src/main.ts'), name: 'ClaudeChatExporter', formats: ['iife'], fileName: () => file },
    },
  });
}

const min = readFileSync(join(dist, 'claude-chat-exporter.min.js'), 'utf8').replace(/\/\/# sourceMappingURL=.*$/m, '');
const link = (mode) => `javascript:${encodeURIComponent(`(function(){window.CCE_MODE=${JSON.stringify(mode)};${min}})();`)}`;

const page = `<!doctype html>
<!-- Articulated by Ayan Bhatia -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="author" content="Ayan Bhatia">
<title>Claude Chat Exporter: bookmarklets</title>
<style>
:root{color-scheme:light dark;--bg:#f6f7f9;--ink:#14181f;--muted:#556070;--line:#d5dae1;--accent:#1f5f8b}
@media(prefers-color-scheme:dark){:root{--bg:#12151a;--ink:#e8ecf1;--muted:#9aa6b6;--line:#323a46;--accent:#8cc0e8}}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:640px;margin:0 auto;padding:40px 20px}h1{font-size:1.6rem;margin:0 0 6px}p,li{color:var(--ink)}.muted{color:var(--muted)}
.drag{display:inline-block;margin:8px 12px 8px 0;padding:10px 18px;border-radius:999px;border:2px dashed var(--accent);color:var(--accent);font-weight:650;text-decoration:none;cursor:grab}
.drag:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
</style>
</head>
<body>
<main>
<h1>Claude Chat Exporter</h1>
<p class="muted">One click on claude.ai, no install. Everything runs in your browser and only talks to Claude's own backend.</p>
<ol>
<li>Drag a button below onto your bookmarks bar.</li>
<li>Open a conversation on claude.ai and click the bookmark.</li>
</ol>
<p>
<a class="drag" href="${link('markdown')}">Claude Export (.md)</a>
<a class="drag" href="${link('context')}">Claude Copy for AI</a>
</p>
<p class="muted"><strong>Claude Export</strong> downloads the whole conversation as Markdown. <strong>Claude Copy for AI</strong> copies a paste-ready transcript for ChatGPT, Gemini or another Claude chat (it downloads a file instead if the browser blocks clipboard access).</p>
<p class="muted">No bookmarks bar? Open <code>claude-chat-exporter.js</code>, paste it into the DevTools console on a claude.ai chat, and press Enter.</p>
<p class="muted" style="font-size:0.85rem;margin-top:2rem">Made by Ayan Bhatia</p>
</main>
</body>
</html>
`;
writeFileSync(join(dist, 'bookmarklet.html'), page);
console.log(`built standalone: dist/claude-chat-exporter.js, .min.js (${(min.length / 1024).toFixed(0)} KB), bookmarklet.html`);
