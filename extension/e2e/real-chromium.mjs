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
const extDir = realpathSync(process.env.EXT_DIR ?? join(root, 'dist/chromium'));
const apiGolden = fx('api-conversation.expected.md');
const domGolden = fx('chat-v1.expected.md');
const ok = (m) => console.log('ok  ' + m);
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
async function axeClean(page, what) {
  await page.evaluate(axeSource); // evaluated over CDP: an injected <script> would be blocked by the extension's CSP
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.evaluate(async () => {
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      await Promise.allSettled(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished));
    });
    const res = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
    assert.deepEqual(res.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`), [], `axe violations: ${what}, ${scheme} mode`);
  }
  await page.emulateMedia({ colorScheme: null });
}
const extId = [...createHash('sha256').update(extDir, process.platform === 'win32' ? 'utf16le' : 'utf8').digest('hex').slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');

const fake = await startFakeClaude();
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'cce-real-')), {
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : process.env.BROWSER_CHANNEL
      ? { channel: process.env.BROWSER_CHANNEL }
      : { channel: 'chromium' }),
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
  await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).and(popup.locator('[aria-valuenow="33"]')).waitFor({ timeout: 10_000 });
  await popup.getByRole('progressbar', { name: 'Weekly Limit used' }).and(popup.locator('[aria-valuenow="24"]')).waitFor({ timeout: 10_000 });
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
  await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).and(popup.locator('[aria-valuenow="50"]')).waitFor({ timeout: 10_000 });
  ok('an SSE message_limit event seen in the page updates the gauge live');

  fake.state.completion = { status: 200, contentType: 'text/event-stream', body: 'data: {}\n\n', headers: { 'anthropic-ratelimit-unified-5h-utilization': '0.71', 'anthropic-ratelimit-unified-5h-reset': String(soon(50)), 'anthropic-ratelimit-unified-5h-status': 'allowed_warning' } };
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.text()), COMPLETION);
  await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).and(popup.locator('[aria-valuenow="71"]')).waitFor({ timeout: 10_000 });
  ok('rate-limit response headers update the gauge');

  fake.state.completion = { status: 429, contentType: 'application/json', headers: { 'retry-after': '900' }, body: JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: JSON.stringify({ type: 'exceeded_limit' }) } }) };
  await chat.evaluate((url) => new Promise((res) => { const x = new XMLHttpRequest(); x.open('POST', url); x.onloadend = () => res(x.status); x.send('{}'); }), COMPLETION);
  await popup.getByText(/Resets in 1[45]m/).waitFor({ timeout: 10_000 });
  ok('an XHR 429 with Retry-After shows "limit reached" with a reset countdown');

  fake.state.timeline = timelineWithLimits(0.61, 0.31);
  const RPC = '/claudeai-rpc/anthropic.bard.api.v1alpha.ConversationService';
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.arrayBuffer()), `${RPC}/PerformAction`);
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.arrayBuffer()), `${RPC}/StreamTimeline`);
  await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).and(popup.locator('[aria-valuenow="61"]')).waitFor({ timeout: 10_000 });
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
  assert.match(bodyText, /61%/);
  assert.doesNotMatch(bodyText, /limit reached/);
  await chat.evaluate(() => { document.getElementById('fp-a')?.remove(); document.getElementById('fp-b')?.remove(); }); // leave the page as it was
  ok('limit-sounding text inside conversation messages does not move the gauge');

  await chat.evaluate(() => { const d = document.createElement('div'); d.setAttribute('role', 'alert'); d.textContent = "You've hit your weekly limit. Resets Friday 9:00 AM"; document.body.append(d); });
  await popup.getByText(/100% · limit reached/).first().waitFor({ timeout: 10_000 });
  ok('the banner watcher catches a limit message injected into the real page');

  const pdf = await dl('PDF');
  assert.equal(pdf.data.subarray(0, 5).toString(), '%PDF-');
  assert.equal(await popup.getByRole('button', { name: 'Run self-test' }).count(), 0);
  ok('PDF downloads directly and the popup has no self-test action');

  await axeClean(popup, 'popup');
  ok('the real popup passes axe-core WCAG A/AA in light and dark mode');

  await popup.getByRole('radio', { name: 'Markdown', exact: true }).click();
  const [viewer] = await Promise.all([
    ctx.waitForEvent('page', { timeout: 10_000 }),
    popup.getByRole('button', { name: 'Preview', exact: true }).click(),
  ]);
  await viewer.getByRole('button', { name: 'Download file' }).waitFor({ timeout: 10_000 });
  await axeClean(viewer, 'Markdown viewer');
  await viewer.close();
  ok('the Markdown preview opens and passes axe-core WCAG A/AA in light and dark mode');

  // ---- on-page button
  const [fab] = await Promise.all([chat.waitForEvent('download'), chat.locator('#cce-fab-host button').click()]);
  assert.equal(strip(readFileSync(await fab.path(), 'utf8')), strip(apiGolden));
  ok('the on-page "Export MD" button downloads the conversation');

  // ---- switching tracking off reaches the page world
  await popup.locator('summary', { hasText: 'Settings' }).click();
  await popup.getByRole('switch', { name: /Usage tracking/ }).uncheck();
  await chat.waitForFunction(() => document.documentElement.getAttribute('data-cce-limits') === 'cache');
  const countUsage = () => fake.state.requests.filter((url) => url.endsWith('/usage')).length;
  const usageBefore = countUsage();
  await popup.getByRole('button', { name: 'Reload chat' }).click();
  await popup.locator('.chat').getByText(/7 messages/).waitFor();
  assert.equal(countUsage(), usageBefore, 'cache-only mode must not fetch usage');
  await popup.getByRole('switch', { name: /Cache timer/ }).uncheck();
  await chat.waitForFunction(() => document.documentElement.getAttribute('data-cce-limits') === 'off', null, { timeout: 10_000 });
  await popup.getByRole('switch', { name: /Usage tracking/ }).check();
  await chat.waitForFunction(() => document.documentElement.getAttribute('data-cce-limits') === 'on');
  await popup.getByRole('switch', { name: /Cache timer/ }).check();
  ok('turning tracking off in the popup flips the switch in the page (real storage.onChanged)');

  // ---- API failure falls back to the page and surfaces completeness banner
  await popup.getByRole('button', { name: 'Save chat to Local vault' }).click();
  await popup.getByText(/Saved to Local vault/).waitFor();
  fake.state.apiMode = 'fail';
  await popup.getByRole('button', { name: 'Reload chat' }).click();
  await popup.getByText(/from page/).waitFor({ timeout: 10_000 });
  await popup.getByText(/Export may be incomplete/).waitFor();
  await popup.locator('.chat').getByText(/4 messages/).waitFor();
  await popup.getByRole('button', { name: 'Save partial copy to Local vault' }).click();
  await popup.getByText(/Saved to Local vault .*partial copy/).waitFor();
  const vaultRows = () => popup.evaluate(async () => {
    const db = await new Promise((done) => {
      const req = indexedDB.open('cce-vault');
      req.onsuccess = () => done(req.result);
    });
    try {
      return await new Promise((done) => {
        const req = db.transaction('convs').objectStore('convs').getAll();
        req.onsuccess = () => done(req.result.map((row) => [row.id, row.conversation.messages.length]));
      });
    } finally { db.close(); }
  });
  const rows = await vaultRows();
  assert.equal(rows.length, 2);
  assert.equal(rows.find(([id]) => id === CID)[1], 7);
  assert.equal(rows.find(([id]) => id !== CID)[1], 4);
  ok('a page fallback saves separately and preserves the original API record');
  const fb = await dl('Markdown');
  assert.equal(strip(fb.data.toString('utf8')), strip(domGolden));
  ok('when the API fails the real extension falls back to the page and says so');
  fake.state.apiMode = 'ok';

  // ===================================================================== bulk export, vault, integrations
  const vaultPage = await ctx.newPage();
  await vaultPage.goto(`chrome-extension://${extId}/vault.html`);
  await vaultPage.getByRole('tab', { name: /Vault/ }).click();
  await vaultPage.getByRole('button', { name: 'Clear vault' }).click();
  await vaultPage.getByRole('button', { name: 'Click again to erase everything' }).click();
  await vaultPage.getByRole('tab', { name: /Vault\s*0/ }).waitFor();
  await vaultPage.getByRole('tab', { name: 'Claude.ai' }).click();
  await vaultPage.getByRole('button', { name: 'Load conversations' }).click();
  await vaultPage.locator('tbody tr').nth(2).waitFor({ timeout: 15_000 });
  assert.equal(await vaultPage.locator('tbody tr').count(), 3);
  ok('the Vault page lists the conversations from claude.ai (real content script, real API client)');

  await axeClean(vaultPage, 'vault, bulk export tab');
  ok('the Vault page (bulk export tab) passes axe-core WCAG A/AA in light and dark mode');

  await vaultPage.getByLabel('Filter by title').fill('rust');
  assert.equal(await vaultPage.locator('tbody tr').count(), 1);
  await vaultPage.getByLabel('Filter by title').fill('');
  await vaultPage.getByRole('button', { name: 'Select all shown' }).click();
  await vaultPage.getByLabel('Also save to the vault').uncheck();
  await vaultPage.getByLabel('Export format', { exact: true }).selectOption('json');
  await vaultPage.getByLabel('Pause between requests').selectOption('1000');
  await vaultPage.getByRole('button', { name: 'Export selected as ZIP' }).click();
  await vaultPage.getByText(/1 of 3/).first().waitFor();
  await vaultPage.getByRole('button', { name: 'Cancel', exact: true }).click();
  const restart = vaultPage.getByRole('button', { name: 'Restart all (3)' });
  await restart.waitFor();
  await vaultPage.reload();
  await restart.waitFor();
  assert.equal(await vaultPage.getByRole('button', { name: 'Export completed' }).count(), 0);
  const [restarted] = await Promise.all([vaultPage.waitForEvent('download'), restart.click()]);
  const entries = Object.entries(unzipSync(new Uint8Array(readFileSync(await restarted.path()))));
  const restoredIds = entries.filter(([p]) => p.endsWith('.json') && !p.endsWith('/manifest.json')).map(([, bytes]) => JSON.parse(strFromU8(bytes)).id);
  assert.deepEqual(restoredIds.sort(), [CID, ...EXTRA.map((x) => x.id)].sort());
  assert.deepEqual(await vaultRows(), []);
  ok('an interrupted unsaved export restarts all chats and keeps the vault empty');
  await vaultPage.getByRole('button', { name: 'Load conversations' }).click();
  await vaultPage.getByLabel('Pause between requests').selectOption('300');

  const zip = async (format, button = 'Export selected as ZIP') => {
    const panel = vaultPage.getByRole('tabpanel');
    await panel.getByRole('combobox', { name: /export format/i }).selectOption({ label: format });
    const [d] = await Promise.all([vaultPage.waitForEvent('download', { timeout: 30_000 }), panel.getByRole('button', { name: button }).click()]);
    return Object.fromEntries(Object.entries(unzipSync(new Uint8Array(readFileSync(await d.path())))).map(([k, v]) => [k, strFromU8(v)]));
  };
  await vaultPage.getByRole('button', { name: 'Select all shown' }).click();
  // A durable checkpoint must include chats from before AND after the reload.
  await vaultPage.getByLabel('Export format', { exact: true }).selectOption('json');
  await vaultPage.getByLabel('Pause between requests').selectOption('1000');
  await vaultPage.getByRole('button', { name: 'Export selected as ZIP' }).click();
  await vaultPage.getByText(/1 of 3/).first().waitFor();
  await vaultPage.getByRole('button', { name: 'Cancel', exact: true }).click();
  const resume = vaultPage.getByRole('button', { name: 'Resume (2)' });
  await resume.waitFor();
  await vaultPage.reload();
  const [resumed] = await Promise.all([vaultPage.waitForEvent('download'), resume.click()]);
  const files = Object.entries(unzipSync(new Uint8Array(readFileSync(await resumed.path()))));
  const archived = files.filter(([p]) => p.endsWith('.json') && !p.endsWith('/manifest.json')).map(([, bytes]) => JSON.parse(strFromU8(bytes)).id);
  assert.deepEqual(archived.sort(), [CID, ...EXTRA.map((x) => x.id)].sort());
  assert.equal((await vaultRows()).length, 3);
  ok('saved jobs resume from the checkpoint and include earlier chats');
  await vaultPage.getByRole('button', { name: 'Load conversations' }).click();
  await vaultPage.getByLabel('Pause between requests').selectOption('300');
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
  await vaultPage.getByRole('tab', { name: /Vault\s*3/ }).waitFor({ timeout: 30_000 });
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
  await vaultPage.getByRole('button', { name: /Select (all|shown) results/ }).click();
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
  await splitPage.getByRole('button', { name: /Select (all|shown) results/ }).click();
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
  await vaultPage.getByRole('tab', { name: /Vault\s*2/ }).waitFor();
  await vaultPage.getByRole('button', { name: 'Clear vault' }).click();
  await vaultPage.getByRole('button', { name: 'Click again to erase everything' }).click();
  await vaultPage.getByRole('tab', { name: /Vault\s*0/ }).waitFor();
  await vaultPage.reload();
  await vaultPage.getByRole('tab', { name: /Vault/ }).click();
  await vaultPage.getByText(/Your vault is empty/).waitFor();
  assert.equal(await vaultPage.getByRole('region', { name: 'Resumable exports' }).count(), 0);
  ok('deleting and clearing the vault also removes unfinished jobs');

  // Simulate storage exhaustion at the second import transaction, without filling the disk.
  const imports = Array.from({ length: 26 }, (_, i) => ({
    ...JSON.parse(fx('api-conversation.json')), uuid: `test-${i}`, name: `Restored ${i}`,
  }));
  await vaultPage.locator('input[type=file]').setInputFiles({
    name: 'restore.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(imports)),
  });
  await vaultPage.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction;
    let writes = 0;
    IDBDatabase.prototype.transaction = function (...args) {
      if (args[1] === 'readwrite' && ++writes === 2) {
        IDBDatabase.prototype.transaction = transaction;
        throw new DOMException('Simulated quota limit', 'QuotaExceededError');
      }
      return transaction.apply(this, args);
    };
  });
  await vaultPage.getByRole('button', { name: 'Import 26 conversations' }).click();
  await vaultPage.getByRole('status').filter({ hasText: /25 saved, 1 remaining/ }).waitFor();
  await vaultPage.getByRole('tab', { name: /Vault\s*25/ }).waitFor();
  await vaultPage.getByRole('button', { name: 'Import 1 conversation', exact: true }).click();
  await vaultPage.getByRole('tab', { name: /Vault\s*26/ }).waitFor();
  assert.equal((await vaultRows()).length, 26);
  ok('a failed second import batch refreshes the count and retries only the remaining conversation');

  assert.deepEqual(errors, [], 'no uncaught page errors');
} finally {
  await ctx.close();
  await fake.close();
}
