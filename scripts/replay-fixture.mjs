// Articulated by Ayan Bhatia

// Replay all API JSON and DOM HTML fixtures in shared/test/fixtures/ through the parsers,
// Contract Guard, completeness classifier, and Markdown renderer.
//
// Usage: node scripts/replay-fixture.mjs [dir]
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const extRequire = createRequire(join(repoRoot, 'extension/package.json'));
const { createServer } = await import(pathToFileURL(extRequire.resolve('vite')).href);

const dir = resolve(process.argv[2] ?? join(repoRoot, 'shared/test/fixtures'));
const files = readdirSync(dir).filter((f) => f.endsWith('.json') || f.endsWith('.html')).sort();
if (!files.length) {
  console.log(`No fixtures found in ${dir}`);
  process.exit(0);
}

const server = await createServer({
  root: repoRoot,
  configFile: false,
  logLevel: 'silent',
  server: { middlewareMode: true },
  appType: 'custom',
});

let failures = 0;
const fixedNow = new Date('2026-12-07T10:00:00.000Z');
const rows = [];

try {
  const { conversationFromApi, parseConversation, renderMarkdown, validateConversation } =
    await server.ssrLoadModule('/shared/src/index.ts');

  for (const file of files) {
    const full = join(dir, file);
    const raw = readFileSync(full, 'utf8');
    const expectedPath = join(dir, file.replace(/\.(json|html)$/, '.expected.md'));
    let result;
    let contractFails = 0;

    if (file.endsWith('.json')) {
      const json = JSON.parse(raw);
      result = conversationFromApi(json, { url: 'https://claude.ai/chat/123e4567-e89b-12d3-a456-426614174000', now: fixedNow });
      contractFails = validateConversation(json).issues.filter((i) => i.level === 'fail').length;
    } else {
      const dom = new JSDOM(raw, { url: 'https://claude.ai/chat/123e4567-e89b-12d3-a456-426614174000' });
      result = parseConversation(dom.window.document, { url: 'https://claude.ai/chat/123e4567-e89b-12d3-a456-426614174000', now: fixedNow });
    }

    const md = renderMarkdown(result.conversation);
    let golden = 'n/a';
    if (existsSync(expectedPath)) {
      const expected = readFileSync(expectedPath, 'utf8');
      const strip = (s) => s.replace(/^exported_at:.*$/gm, 'exported_at: <ignored>').trim();
      golden = strip(md) === strip(expected) ? 'match' : 'DIFF';
      if (golden === 'DIFF') failures++;
    }
    if (contractFails > 0) failures++;
    rows.push({
      fixture: basename(file),
      messages: result.diagnostics.messageCount,
      status: result.diagnostics.completeness,
      warnings: result.diagnostics.warnings.length,
      contractFails,
      golden,
    });
  }
} finally {
  await server.close();
}

console.table(rows);
if (failures) {
  console.error(`Fixture replay failed (${failures} issue(s)).`);
  process.exit(1);
}
console.log(`Replayed ${rows.length} fixture(s) cleanly.`);
