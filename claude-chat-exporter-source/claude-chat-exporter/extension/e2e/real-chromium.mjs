// Articulated by Ayan Bhatia

// REAL-BROWSER test: loads the built extension (dist/chromium) into real Chromium, unmodified, and drives it against a
// local HTTPS stand-in for claude.ai. Nothing is shimmed: the manifest, MAIN-world interceptor injection, content
// script, cross-world messaging, storage and popup are all the browser's own.
//
//   pnpm build:chromium && node e2e/real-chromium.mjs
//   CHROME_PATH=/path/to/chromium   (default: Playwright's Chromium)    FAKE_PORT=8443
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { unzipSync, strFromU8 } from 'fflate';
import { CHAT_URL, CID, EXTRA, ORG, fx, soon, startFakeClaude, strip, timelineWithLimits } from './fake-claude.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const extDir = realpathSync(join(root, 'dist/chromium'));
const apiGolden = fx('api-conversation.expected.md');
const domGolden = fx('chat-v1.expected.md');
const ok = (m) => console.log('ok  ' + m);
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
async function axeClean(page, what) {
  await page.evaluate(axeSource); // evaluated over CDP: an injected <script> would be blocked by the extension's CSP
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    const res = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
    assert.deepEqual(res.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`), [], `axe violations: ${what}, ${scheme} mode`);
  }
  await page.emulateMedia({ colorScheme: null });
}
const extId = [...createHash('sha256').update(extDir).digest('hex').slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');

const fake = await startFakeClaude();
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'cce-real-')), {
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }),
  headless: true,
  acceptDownloads: true,
  args: ['--no-sandbox', '--ignore-certificate-errors', `--host-resolver-rules=MAP claude.ai 127.0.0.1:${fake.port}`, `--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
});
try {
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = [];
  ctx.on('weberror', (e) => errors.push(e.error().message));

  // ---- the extension is really installed and really injects into https://claude.ai/*
  const chat = await ctx.newPage();
  await chat.goto(CHAT_URL);
  await chat.waitForFunction(() => document.documentElement.getAttribute('data-cce-limits') === 'on', null, { timeout: 15_000 });
  assert.equal(await chat.evaluate(() => window.__cceInterceptor), true, 'MAIN-world interceptor must be visible to the page');
  assert.equal(await chat.evaluate(() => document.documentElement.getAttribute('data-cce-interceptor')), 'ready');
  ok('real Chromium injects the content script and the MAIN-world interceptor on claude.ai');

  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html?tab=claude`);
  await popup.locator('.chat').getByText(/7 messages/).waitFor({ timeout: 15_000 });
  await popup.getByText('Todo app: build & ship').waitFor();
  await popup.locator('summary', { hasText: 'Diagnostics' }).click();
  await popup.getByText('Claude API (full history)').waitFor();
  ok('the real popup reads the full conversation through the real content script (API path)');

  // ---- usage gauge from the real usage endpoint
  await popup.getByText('33% used').waitFor({ timeout: 10_000 });
  await popup.getByText('24% used').waitFor();
  ok('the gauge shows 33% / 24% from the usage endpoint, stored in real chrome.storage');

  // ---- exports
  const dl = async (label, button = `Download ${label}`) => {
    await popup.getByRole('radio', { name: label, exact: true }).click();
    const [d] = await Promise.all([popup.waitForEvent('download', { timeout: 10_000 }), popup.getByRole('button', { name: button }).click()]);
    return { name: d.suggestedFilename(), data: readFileSync(await d.path()) };
  };
  const md = await dl('Markdown');
  assert.match(md.name, /^2026-12-01_todo-app-build-ship_claude-sonnet-4-5\.md$/);
  assert.equal(strip(md.data.toString('utf8')), strip(apiGolden));
  const docx = await dl('DOCX');
  assert.ok(strFromU8(unzipSync(new Uint8Array(docx.data))['word/document.xml']).includes('Add a delete button.'));
  const json = await dl('JSON');
  assert.equal(JSON.parse(json.data.toString('utf8')).messages.length, 7);
  ok('Markdown (matches golden), DOCX and JSON download from the real popup');
  await popup.getByRole('button', { name: /Copy for context/ }).click();
  await popup.getByText(/Copied\. Paste it into/).waitFor();
  assert.match(await popup.evaluate(() => navigator.clipboard.readText()), /^You are taking over a conversation/);
  ok('"Copy for context" writes the handoff prompt to the real clipboard');

  // ---- the page-world interceptor against real network traffic, crossing the real world boundary
  const COMPLETION = `/api/organizations/${ORG}/chat_conversations/${CID}/completion`;
  fake.state.completion = { status: 200, contentType: 'text/event-stream', body: `event: message_limit\ndata: ${JSON.stringify({ type: 'message_limit', message_limit: { type: 'within_limit', windows: { '5h': { status: 'within_limit', resets_at: soon(30), utilization: 0.5 }, '7d': { status: 'within_limit', resets_at: soon(2 * 24 * 60), utilization: 0.25 } } } })}\n\n` };
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.text()), COMPLETION);
  await popup.getByText('50% used').waitFor({ timeout: 10_000 });
  ok('an SSE message_limit event seen in the page updates the gauge live');

  fake.state.completion = { status: 200, contentType: 'text/event-stream', body: 'data: {}\n\n', headers: { 'anthropic-ratelimit-unified-5h-utilization': '0.71', 'anthropic-ratelimit-unified-5h-reset': String(soon(50)), 'anthropic-ratelimit-unified-5h-status': 'allowed_warning' } };
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.text()), COMPLETION);
  await popup.getByText('71% used').waitFor({ timeout: 10_000 });
  ok('rate-limit response headers update the gauge');

  fake.state.completion = { status: 429, contentType: 'application/json', headers: { 'retry-after': '900' }, body: JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: JSON.stringify({ type: 'exceeded_limit' }) } }) };
  await chat.evaluate((url) => new Promise((res) => { const x = new XMLHttpRequest(); x.open('POST', url); x.onloadend = () => res(x.status); x.send('{}'); }), COMPLETION);
  await popup.getByText(/Resets in 1[45]m/).waitFor({ timeout: 10_000 });
  ok('an XHR 429 with Retry-After shows "limit reached" with a reset countdown');

  fake.state.timeline = timelineWithLimits(0.61, 0.31);
  const RPC = '/claudeai-rpc/anthropic.bard.api.v1alpha.ConversationService';
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.arrayBuffer()), `${RPC}/PerformAction`);
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.arrayBuffer()), `${RPC}/StreamTimeline`);
  await popup.getByText('61% used').waitFor({ timeout: 10_000 });
  ok('the newer protobuf stream format updates the gauge');

  // a conversation that merely TALKS about limits must not move the gauge (the watcher reads banners, never messages)
  await chat.evaluate(() => {
    const m = document.createElement('div');
    m.className = 'font-claude-response';
    m.id = 'fp-a';
    m.innerHTML = "<p>You've reached your usage limit. Your limit will reset at 3:00 PM.</p>";
    document.body.append(m);
    const w = document.createElement('section');
    w.id = 'fp-b';
    w.innerHTML = "<div data-testid='user-message'><p>You've hit your weekly limit. Resets Friday 9:00 AM</p></div>";
    document.body.append(w);
  });
  await chat.waitForTimeout(1500);
  const bodyText = await popup.locator('.gauge').textContent();
  assert.match(bodyText, /61% used/);
  assert.doesNotMatch(bodyText, /limit reached/);
  await chat.evaluate(() => { document.getElementById('fp-a')?.remove(); document.getElementById('fp-b')?.remove(); }); // leave the page as it was
  ok('limit-sounding text inside conversation messages does not move the gauge');

  await chat.evaluate(() => { const d = document.createElement('div'); d.setAttribute('role', 'alert'); d.textContent = "You've hit your weekly limit. Resets Friday 9:00 AM"; document.body.append(d); });
  await popup.getByText(/100% used · limit reached/).first().waitFor({ timeout: 10_000 });
  ok('the banner watcher catches a limit message injected into the real page');

  // ---- Contract Guard on the real extension
  await popup.locator('summary', { hasText: 'Self-test' }).click();
  await popup.getByRole('button', { name: 'Run self-test' }).click();
  await popup.getByText(/\d+ passed/).waitFor({ timeout: 10_000 });
  const rows = await popup.locator('.checks li').evaluateAll((els) => els.map((e) => e.textContent));
  for (const label of ['Access to claude.ai granted', 'Organization found', 'Conversation data matches expectations', 'Conversation renders to Markdown', 'Usage endpoint readable', 'Conversation list readable (bulk export)', 'Page-side limit watcher running', 'Local storage works', 'Usage data received']) {
    assert.ok(rows.find((r) => r.includes(label))?.startsWith('Pass'), `self-test: ${label} -> ${rows.find((r) => r.includes(label))}`);
  }
  ok('the self-test passes every check in the real browser, including the permission check');

  await axeClean(popup, 'popup');
  ok('the real popup passes axe-core WCAG A/AA in light and dark mode');

  // ---- on-page button
  const [fab] = await Promise.all([chat.waitForEvent('download'), chat.locator('#cce-fab-host button').click()]);
  assert.equal(strip(readFileSync(await fab.path(), 'utf8')), strip(apiGolden));
  ok('the on-page "Export MD" button downloads the conversation');

  // ---- switching tracking off reaches the page world
  await popup.locator('summary', { hasText: 'Settings' }).click();
  await popup.getByLabel(/Track usage limits/).uncheck();
  await chat.waitForFunction(() => document.documentElement.getAttribute('data-cce-limits') === 'off', null, { timeout: 10_000 });
  await popup.getByLabel(/Track usage limits/).check();
  ok('turning tracking off in the popup flips the switch in the page (real storage.onChanged)');

  // ---- API failure falls back to the page
  fake.state.apiMode = 'fail';
  await popup.getByRole('button', { name: 'Reload chat' }).click();
  await popup.getByText(/from page/).waitFor({ timeout: 10_000 });
  await popup.locator('.chat').getByText(/4 messages/).waitFor();
  const fb = await dl('Markdown');
  assert.equal(strip(fb.data.toString('utf8')), strip(domGolden));
  ok('when the API fails the real extension falls back to the page and says so');
  fake.state.apiMode = 'ok';

  // ===================================================================== bulk export, vault, integrations
  const vaultPage = await ctx.newPage();
  await vaultPage.goto(`chrome-extension://${extId}/vault.html`);
  await vaultPage.getByRole('button', { name: 'Load conversations' }).click();
  await vaultPage.locator('tbody tr').nth(2).waitFor({ timeout: 15_000 });
  assert.equal(await vaultPage.locator('tbody tr').count(), 3);
  ok('the Vault page lists the conversations from claude.ai (real content script, real API client)');

  await axeClean(vaultPage, 'vault, bulk export tab');
  ok('the Vault page (bulk export tab) passes axe-core WCAG A/AA in light and dark mode');

  await vaultPage.getByLabel('Filter by title').fill('rust');
  assert.equal(await vaultPage.locator('tbody tr').count(), 1);
  await vaultPage.getByLabel('Filter by title').fill('');
  await vaultPage.getByLabel('Pause between requests').selectOption('300');

  const zip = async (format, button = 'Export selected as ZIP') => {
    await vaultPage.getByLabel('Export format').selectOption({ label: format });
    const [d] = await Promise.all([vaultPage.waitForEvent('download', { timeout: 30_000 }), vaultPage.getByRole('button', { name: button }).first().click()]);
    return Object.fromEntries(Object.entries(unzipSync(new Uint8Array(readFileSync(await d.path())))).map(([k, v]) => [k, strFromU8(v)]));
  };
  await vaultPage.getByRole('button', { name: 'Select all shown' }).click();
  const obs = await zip('Obsidian vault');
  const notes = Object.keys(obs).filter((k) => k.includes('/Claude Archive/') && !k.endsWith('Claude Index.md'));
  assert.equal(notes.length, 3);
  assert.ok(Object.keys(obs).some((k) => k.endsWith('Claude Index.md')));
  assert.ok(notes.some((k) => /## Related\n\n- \[\[/.test(obs[k])), 'related conversations are linked');
  ok('bulk export builds an Obsidian vault ZIP: 3 notes, an index, and backlinks between related conversations');

  const rag = await zip('RAG chunks (JSONL)');
  const chunkLines = Object.entries(rag).find(([k]) => k.endsWith('chunks.jsonl'))[1].trimEnd().split('\n').map((l) => JSON.parse(l));
  assert.ok(chunkLines.length >= 21 && chunkLines.every((c) => c.id && c.embed_text.startsWith('Conversation: ')));
  ok('bulk export builds RAG chunks.jsonl with ids and embedding text');

  const notion = await zip('Notion import');
  const csv = Object.entries(notion).find(([k]) => k.endsWith('.csv'))[1].split('\n');
  assert.equal(csv.length, 5);
  assert.ok(Object.keys(notion).some((k) => k.endsWith('Claude Conversations/Rust lifetimes deep dive.md')));
  ok('bulk export builds a Notion import ZIP: a CSV database and matching pages');

  // failures are reported, not fatal; the ZIP still contains everything that worked
  fake.state.failIds.add(EXTRA[1].id);
  const mdZip = await zip('Markdown');
  assert.equal(Object.keys(mdZip).filter((k) => k.endsWith('.md') && !k.endsWith('INDEX.md')).length, 2);
  await vaultPage.getByText('1 could not be fetched').waitFor();
  await vaultPage.getByText(/Sourdough starter tips: .*404/).waitFor();
  fake.state.failIds.clear();
  ok('one failing conversation is reported with its reason and the rest are still exported');

  // vault: save, search, sync-only-changed, offline export
  await vaultPage.getByRole('button', { name: 'Save selected to vault' }).click();
  await vaultPage.getByRole('tab', { name: /Vault \(3\)/ }).waitFor({ timeout: 30_000 });
  await vaultPage.getByRole('button', { name: /Select new & changed \(0\)/ }).waitFor();
  fake.state.updated[EXTRA[0].id] = '2026-12-09T00:00:00Z';
  await vaultPage.getByRole('button', { name: 'Reload conversations' }).click();
  await vaultPage.getByRole('button', { name: /Select new & changed \(1\)/ }).waitFor({ timeout: 15_000 });
  ok('the vault remembers what was saved: only the changed conversation is flagged for the next sync');

  await vaultPage.getByRole('tab', { name: /Vault/ }).click();
  await vaultPage.getByLabel('Search the vault').fill('"delete button" from:me');
  await vaultPage.locator('li.hit').first().waitFor();
  assert.equal(await vaultPage.locator('li.hit').count(), 3);
  assert.ok((await vaultPage.locator('li.hit mark').first().textContent()).toLowerCase().includes('delete'));
  await vaultPage.getByLabel('Search the vault').fill('nonexistent-term-xyz');
  await vaultPage.getByText(/0 matches/).waitFor();
  await vaultPage.getByLabel('Search the vault').fill('model:sonnet has:artifact');
  await vaultPage.locator('li.hit').first().waitFor();
  assert.equal(await vaultPage.locator('li.hit').count(), 3, 'all three saved conversations are sonnet and contain artifacts');
  await vaultPage.getByLabel('Search the vault').fill('model:opus');
  await vaultPage.getByText(/0 matches/).waitFor();
  await vaultPage.getByLabel('Search the vault').fill('');
  ok('vault search runs locally with highlights, filters and the query language');

  await axeClean(vaultPage, 'vault, search tab');
  ok('the Vault page (search tab) passes axe-core WCAG A/AA in light and dark mode');

  await vaultPage.getByRole('button', { name: 'Preview' }).first().click();
  const frame = vaultPage.locator('iframe[title="Conversation preview"]');
  await frame.waitFor();
  assert.equal(await frame.getAttribute('sandbox'), '', 'preview must be fully sandboxed');
  assert.match(await frame.contentFrame().locator('h1').textContent(), /./);
  await vaultPage.getByRole('button', { name: 'Close preview' }).click();
  ok('Preview renders in a fully sandboxed frame');

  await chat.close(); // the vault works with no claude.ai tab open
  await vaultPage.getByLabel('Search the vault').fill('rust');
  await vaultPage.locator('li.hit').first().waitFor();
  await vaultPage.getByRole('button', { name: 'Select all results' }).click();
  const offline = await zip('Markdown');
  assert.equal(Object.keys(offline).filter((k) => k.endsWith('.md') && !k.endsWith('INDEX.md')).length, 1 + 0 + (await vaultPage.locator('li.hit').count()) - 1);
  ok('exporting from the vault works offline, with no claude.ai tab');

  // a big export is split into several ZIPs (forced small with ?splitKb so the path can be tested)
  const splitPage = await ctx.newPage();
  await splitPage.goto(`chrome-extension://${extId}/vault.html?splitKb=6`);
  const parts = [];
  splitPage.on('download', (d) => parts.push(d.suggestedFilename()));
  await splitPage.getByRole('tab', { name: /Vault/ }).click();
  await splitPage.getByLabel('Search the vault').fill('');
  await splitPage.getByRole('button', { name: 'Select all results' }).click();
  await splitPage.getByLabel('Vault export format').selectOption({ label: 'Markdown' });
  await splitPage.getByRole('button', { name: 'Export selected as ZIP' }).click();
  for (let i = 0; i < 60 && parts.length < 2; i++) await new Promise((r) => setTimeout(r, 250));
  await new Promise((r) => setTimeout(r, 1500)); // let any remaining parts arrive
  await splitPage.close();
  const today = new Date().toISOString().slice(0, 10);
  assert.ok(parts.length >= 2, `expected several ZIP parts, got ${parts.length}`);
  assert.deepEqual([...parts].sort(), parts.map((_, i) => `claude-export-md-${today}-part-${i + 1}-of-${parts.length}.zip`), 'parts are numbered 1..N of N');
  ok(`a big export is split into numbered ZIP parts (${parts.length} parts, part-N-of-${parts.length})`);

  await vaultPage.getByRole('button', { name: 'Delete' }).first().click();
  await vaultPage.getByRole('tab', { name: /Vault \(2\)/ }).waitFor();
  await vaultPage.getByRole('button', { name: 'Clear vault' }).click();
  await vaultPage.getByRole('button', { name: 'Click again to erase everything' }).click();
  await vaultPage.getByRole('tab', { name: /Vault \(0\)/ }).waitFor();
  ok('deleting and clearing the vault work');

  assert.deepEqual(errors, [], 'no uncaught page errors');
} finally {
  await ctx.close();
  await fake.close();
}
