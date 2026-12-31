// Articulated by Ayan Bhatia

// Integration test against the REAL build output (dist/chromium + ../standalone/dist).
//
// Runs the built interceptor.js + content.js inside a page that serves fixtures at a claude.ai URL, and the
// built popup in a second page. Only the `browser.*` messaging/storage layer is shimmed (popup -> content
// script bridging, and one shared in-memory storage). Network responses (conversation JSON, usage JSON, SSE,
// 429) are faked at the HTTP layer, so the interceptor, parsers, storage, gauge and every exporter are real.
//
// NOT covered: Chrome/Firefox actually loading the manifest and injecting the scripts. Check that by hand with
// "Load unpacked" / "Load Temporary Add-on" (see docs/handbook/installation.md).
//
//   pnpm build && node e2e/smoke.mjs        (CHROME_PATH=/path/to/chrome to pick a browser)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { createRequire } from 'node:module';
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist/chromium');
const standalone = join(root, '../standalone/dist/claude-vault.min.js');
const fx = (n) => readFileSync(join(root, '../shared/test/fixtures', n), 'utf8').replace(/\r\n/g, '\n'); // CRLF-safe on Windows
const domHtml = fx('chat-v1.html');
const apiJson = fx('api-conversation.json');
const apiGolden = fx('api-conversation.expected.md');
const domGolden = fx('chat-v1.expected.md');
const ORG = '0aaaaaaa-1111-2222-3333-444444444444';
const CID = '123e4567-e89b-12d3-a456-426614174000';
const CHAT_URL = `https://claude.ai/chat/${CID}`;
const strip = (s) => s.replace(/^exported_at: .*\n/m, '');
const inMin = (m) => new Date(Date.now() + m * 60_000).toISOString();

const varint = (n) => { const o = []; while (n >= 128) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); return o; };
const tag = (num, wire) => varint(num * 8 + wire);
const ld = (num, b) => [...tag(num, 2), ...varint(b.length), ...b];
const vi = (num, v) => [...tag(num, 0), ...varint(v)];
const dbl = (num, v) => { const b = Buffer.alloc(8); b.writeDoubleLE(v); return [...tag(num, 1), ...b]; };
const str = (num, t) => ld(num, [...Buffer.from(t)]);
const win = (label, reset, util) => ld(13, [...str(1, label), ...ld(2, [...vi(1, 1), ...ld(2, vi(1, reset)), ...dbl(3, util)])]);
const frame = (flags, payload) => Buffer.from([flags, 0, 0, (payload.length >> 8) & 255, payload.length & 255, ...payload]);

const shim = (kind) => `
  window.chrome = { runtime: { id: 'cce-test' } };
  const listeners = [];
  window.__fireChanged = (ch) => listeners.forEach((fn) => fn(ch, 'local'));
  const area = {
    get: async (k) => { const all = await window.__sGet(); if (k == null) return all; const ks = typeof k === 'string' ? [k] : Array.isArray(k) ? k : Object.keys(k); return Object.fromEntries(ks.filter((x) => x in all).map((x) => [x, all[x]])); },
    set: (o) => window.__sSet(o),
    remove: (k) => window.__sRemove(k),
  };
  window.browser = {
    permissions: { contains: async () => true },
    runtime: { id: 'cce-test', getManifest: () => ({ version: '0.0.0-test' }), getURL: (p) => 'https://claude.ai/__ext/' + p,
      onMessage: { addListener: (fn) => (window.__l = window.__l || []).push(fn) } },
    storage: { local: area, session: area, onChanged: { addListener: (fn) => listeners.push(fn), removeListener: () => {} } },
    ${kind === 'popup' ? `tabs: { query: async () => [{ id: 1, url: window.__tabUrl ?? ${JSON.stringify(CHAT_URL)} }], sendMessage: (id, msg) => window.bridge(msg), create: (o) => window.__newTab(o.url) },
    scripting: { executeScript: async () => {} },` : ''}
  };
  window.__dispatch = (msg) => Promise.resolve(window.__l[0](msg, {}));
`;

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ok = (m) => console.log('ok  ' + m);
try {
  const ctx = await browser.newContext({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const errors = [];
ctx.on('weberror', (e) => {
  const error = e.error();
  const url = e.page()?.url() ?? '';
  // Brave's built-in PDF viewer can emit this in headless mode.
  if (url.includes('/viewer.html?') && url.includes('format=pdf')
    && error.message.includes('SaveRequestType')
    && error.stack?.includes('chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/pdf_viewer_wrapper.js')) return;
  errors.push(`${url || 'unknown page'}: ${error.stack ?? error.message}`);
});

  // one shared storage for every page, with change notifications
  const store = {};
  await ctx.exposeFunction('__sGet', () => structuredClone(store));
  await ctx.exposeFunction('__sRemove', (k) => { delete store[k]; });
  await ctx.exposeFunction('__sSet', async (o) => {
    Object.assign(store, structuredClone(o));
    const changes = Object.fromEntries(Object.keys(o).map((k) => [k, { newValue: o[k] }]));
    await Promise.all(ctx.pages().map((p) => p.evaluate((c) => window.__fireChanged?.(c), changes).catch(() => {})));
  });
  await ctx.addInitScript(() => { window.print = () => { window.__printed = true; }; });

  let apiMode = 'ok';
  let usage = { five_hour: { utilization: 33, resets_at: inMin(72) }, seven_day: { utilization: 24, resets_at: inMin(2 * 24 * 60) } };
  let completion = null;
  let timeline = Buffer.alloc(0);
  await ctx.route('https://claude.ai/**', (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.pathname.startsWith('/__ext/')) return route.fulfill({ path: join(dist, u.pathname.slice('/__ext/'.length)) });
    if (u.pathname === `/api/organizations/${ORG}/chat_conversations`) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ uuid: CID, name: 'Todo app: build & ship', model: 'claude-sonnet-4-5', created_at: '2026-12-01T09:00:00Z', updated_at: '2026-12-02T09:30:00Z' }]) });
    if (u.pathname === `/api/organizations/${ORG}/chat_conversations/${CID}/completion`) {
      return completion ? route.fulfill(completion) : route.fulfill({ status: 500, body: '{}' });
    }
    if (u.pathname === `/api/organizations/${ORG}/chat_conversations/${CID}`) {
      return apiMode === 'ok' ? route.fulfill({ status: 200, contentType: 'application/json', body: apiJson }) : route.fulfill({ status: 500, body: '{}' });
    }
    if (u.pathname.endsWith('/PerformAction')) return route.fulfill({ status: 200, contentType: 'application/connect+proto', body: Buffer.alloc(0) });
    if (u.pathname.endsWith('/StreamTimeline')) return route.fulfill({ status: 200, contentType: 'application/connect+proto', body: timeline });
    if (u.pathname === `/api/organizations/${ORG}/usage`) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(usage) });
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: domHtml });
  });
  await ctx.exposeFunction('__newTab', async (url) => {
    const p = await ctx.newPage();
    await p.addInitScript(shim('popup'));
    await p.exposeFunction('bridge', (msg) => chat.evaluate((m) => window.__dispatch(m), msg));
    await p.goto(url);
  });

  // ---- page 1: claude.ai chat with the built interceptor (page world) and content script
  const chat = await ctx.newPage();
  await chat.addInitScript(shim('chat'));
  await chat.addInitScript({ path: join(dist, 'interceptor.js') });
  await chat.addInitScript(`document.cookie = 'lastActiveOrg=${ORG}; path=/';`);
  await chat.goto(CHAT_URL);
  await chat.addScriptTag({ path: join(dist, 'content.js') });
  assert.equal(await chat.evaluate(() => window.__cceLoaded), true);
  assert.equal(await chat.evaluate(() => window.__cceInterceptor), true);
  assert.equal(await chat.evaluate(() => document.documentElement.getAttribute('data-cce-limits')), 'on');
  ok('interceptor.js and content.js run as classic scripts and register');

  // ---- page 2: the built popup, wired to page 1
  const popup = await ctx.newPage();
  await popup.addInitScript(shim('popup'));
  await popup.exposeFunction('bridge', (msg) => chat.evaluate((m) => window.__dispatch(m), msg));
  await popup.goto('https://claude.ai/__ext/popup.html');

  await popup.getByText('Todo app: build & ship').waitFor({ timeout: 10_000 });
  await popup.getByText(/7 messages/).waitFor();
  const diagnostics = popup.locator('details').filter({ has: popup.locator('summary', { hasText: 'Diagnostics' }) });
  if ((await diagnostics.getAttribute('open')) === null) await diagnostics.locator('summary').click();
  await popup.getByText('Claude API (full history)').waitFor();
  ok('popup loads the conversation from the Claude API (not the page)');

  // fuel gauge fed by the usage endpoint
  await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).and(popup.locator('[aria-valuenow="33"]')).waitFor({ timeout: 10_000 });
  await popup.getByRole('progressbar', { name: 'Weekly Limit used' }).and(popup.locator('[aria-valuenow="24"]')).waitFor({ timeout: 10_000 });
  await popup.getByText(/Resets in 1h 1\dm/).waitFor();
  await popup.getByText(/Resets in 1d 23h/).waitFor();
  assert.equal(await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).getAttribute('aria-valuenow'), '33');
  ok('gauge shows 5-hour 33% and weekly 24% with reset countdowns');

  // every export format (all 12, with Markdown selected by default)
  assert.equal(await popup.getByRole('radio', { name: 'Markdown', exact: true }).getAttribute('aria-checked'), 'true', 'Markdown should be the default format');
  const formats = { Markdown: /\.md$/, Context: /_context\.md$/, Obsidian: /_obsidian\.md$/, RAG: /_rag\.jsonl$/, JSON: /\.json$/, HTML: /\.html$/, DOCX: /\.docx$/, TXT: /\.txt$/, RTF: /\.rtf$/, CSV: /\.csv$/, LaTeX: /\.tex$/ };
  const files = {};
  for (const [label, re] of Object.entries(formats)) {
    await popup.getByRole('radio', { name: label, exact: true }).click();
    const [dl] = await Promise.all([popup.waitForEvent('download', { timeout: 8000 }), popup.getByRole('button', { name: `Download ${label}` }).click()]).catch(async (e) => { throw new Error(`download failed for ${label}: ${e.message.split('\n')[0]} | toast: ${await popup.locator('.toast').textContent()} | page errors: ${errors.join(' || ')}`); });
    assert.match(dl.suggestedFilename(), re, label);
    assert.match(dl.suggestedFilename(), /^2026-12-01_todo-app-build-ship_claude-sonnet-4-5/);
    files[label] = readFileSync(await dl.path());
  }
  assert.equal(strip(files.Markdown.toString('utf8')), strip(apiGolden));
  assert.match(files.Context.toString('utf8'), /### User:\n[\s\S]*### Assistant:\n/);
  assert.equal(JSON.parse(files.JSON.toString('utf8')).messages.length, 7);
  assert.match(files.HTML.toString('utf8'), /<section class="turn assistant">/);
  assert.doesNotMatch(files.HTML.toString('utf8'), /<script/i);
  assert.ok(strFromU8(unzipSync(new Uint8Array(files.DOCX))['word/document.xml']).includes('Add a delete button.'));
  assert.match(files.TXT.toString('utf8'), /^Todo app: build & ship\n=+/);
  assert.match(files.RTF.toString('utf8'), /^\{\\rtf1\\ansi/);
  assert.match(files.LaTeX.toString('utf8'), /^% Exported by Claude Vault[\s\S]*\\end\{document\}/);
  assert.equal(files.CSV.toString('utf8').split('\r\n').length, 9);
  ok('Markdown (default, matches golden), Context, Obsidian, RAG, JSON, HTML, DOCX, TXT, RTF, CSV and LaTeX all download correctly');

  // PDF downloads directly, and the preview opens separately.
  await popup.getByRole('radio', { name: 'PDF', exact: true }).click();
  const [pdf] = await Promise.all([popup.waitForEvent('download', { timeout: 30000 }), popup.getByRole('button', { name: 'Download PDF' }).click()]);
  assert.match(pdf.suggestedFilename(), /\.pdf$/);
  assert.equal(readFileSync(await pdf.path()).subarray(0, 5).toString(), '%PDF-');
  ok('PDF downloads directly without a print dialog');

  const previewPage = ctx.waitForEvent('page');
  await popup.getByRole('button', { name: 'Preview', exact: true }).click();
  const preview = await previewPage;
  await preview.getByRole('button', { name: 'Download file' }).waitFor({ timeout: 30000 });
  await preview.getByTitle('PDF document').waitFor();
  await preview.getByRole('link', { name: 'Open PDF in browser' }).waitFor();
  await preview.close();
  ok('PDF preview opens with a downloadable file');

  // copy for context
  await popup.getByRole('button', { name: /Copy for context/ }).click();
  await popup.getByText(/Copied\. Paste it into/).waitFor();
  assert.match(await popup.evaluate(() => navigator.clipboard.readText()), /^You are taking over a conversation/);
  ok('"Copy for context" puts the handoff prompt on the clipboard');

  // interceptor: SSE message_limit event (classic transport)
  const beforeStream = store['cce.limits.v1'].sent.length;
  completion = {
    status: 200, contentType: 'text/event-stream',
    body: `data: {"type":"content_block_delta"}\n\nevent: message_limit\ndata: ${JSON.stringify({ type: 'message_limit', message_limit: { type: 'within_limit', windows: { '5h': { status: 'within_limit', resets_at: Math.floor((Date.now() + 30 * 60_000) / 1000), utilization: 0.5 }, '7d': { status: 'within_limit', resets_at: Math.floor((Date.now() + 2 * 86_400_000) / 1000), utilization: 0.25 } } } })}\n\n`,
  };
  await chat.evaluate(async (org) => (await fetch(`/api/organizations/${org}/chat_conversations/123e4567-e89b-12d3-a456-426614174000/completion`, { method: 'POST' })).text(), ORG);
  await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).and(popup.locator('[aria-valuenow="50"]')).waitFor({ timeout: 10_000 });
  await popup.getByRole('progressbar', { name: 'Weekly Limit used' }).and(popup.locator('[aria-valuenow="25"]')).waitFor({ timeout: 10_000 });
  assert.equal(store['cce.limits.v1'].sent.length, beforeStream + 1, 'SSE reading and send are both retained');
  ok('interceptor reads message_limit from a reply stream and the gauge updates live');

  // interceptor: HTTP 429 with limit data
  completion = { status: 429, contentType: 'application/json', body: JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: JSON.stringify({ type: 'exceeded_limit', resetsAt: Math.floor((Date.now() + 20 * 60_000) / 1000) }) } }) };
  await chat.evaluate(async (org) => (await fetch(`/api/organizations/${org}/chat_conversations/123e4567-e89b-12d3-a456-426614174000/completion`, { method: 'POST' })).status, ORG);
  await popup.getByText(/100% · limit reached/).waitFor({ timeout: 10_000 });
  await popup.getByText(/Resets in (19|20)m/).waitFor();
  ok('a 429 with limit data shows "limit reached" with the reset countdown');

  // DOM banner fallback (weekly)
  await chat.evaluate(() => { const d = document.createElement('div'); d.setAttribute('role', 'alert'); d.textContent = "You've hit your weekly limit. Resets Friday 9:00 AM"; document.body.append(d); });
  await popup.getByText(/100% · limit reached/).nth(1).waitFor({ timeout: 10_000 });
  ok('the banner watcher catches a weekly-limit message');

  // rate-limit response headers on an ordinary reply
  const soon = (m) => Math.floor((Date.now() + m * 60_000) / 1000);
  completion = {
    status: 200, contentType: 'text/event-stream', body: 'data: {"type":"message_stop"}\n\n',
    headers: {
      'anthropic-ratelimit-unified-5h-utilization': '0.71', 'anthropic-ratelimit-unified-5h-reset': String(soon(50)), 'anthropic-ratelimit-unified-5h-status': 'allowed_warning',
      'anthropic-ratelimit-unified-7d-utilization': '0.4', 'anthropic-ratelimit-unified-7d-reset': String(soon(3 * 24 * 60)), 'anthropic-ratelimit-unified-7d-status': 'allowed',
    },
  };
  const COMPLETION = `/api/organizations/${ORG}/chat_conversations/${CID}/completion`;
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.text()), COMPLETION);
  await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).and(popup.locator('[aria-valuenow="71"]')).waitFor({ timeout: 10_000 });
  await popup.getByRole('progressbar', { name: 'Weekly Limit used' }).and(popup.locator('[aria-valuenow="40"]')).waitFor({ timeout: 10_000 });
  ok('rate-limit response headers update the gauge');

  // XHR: usage endpoint, then a 429 whose reset time only comes from Retry-After
  usage = { five_hour: { utilization: 12, resets_at: inMin(100) }, seven_day: { utilization: 52, resets_at: inMin(4 * 24 * 60) } };
  await chat.evaluate((url) => new Promise((res) => { const x = new XMLHttpRequest(); x.open('GET', url); x.onloadend = () => res(x.status); x.send(); }), `/api/organizations/${ORG}/usage`);
  await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).and(popup.locator('[aria-valuenow="12"]')).waitFor({ timeout: 10_000 });
  await popup.getByRole('progressbar', { name: 'Weekly Limit used' }).and(popup.locator('[aria-valuenow="52"]')).waitFor({ timeout: 10_000 });
  ok('the XHR interceptor reads the usage endpoint');

  completion = { status: 429, contentType: 'application/json', headers: { 'retry-after': '900' }, body: JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: JSON.stringify({ type: 'exceeded_limit' }) } }) };
  await chat.evaluate((url) => new Promise((res) => { const x = new XMLHttpRequest(); x.open('POST', url); x.onloadend = () => res(x.status); x.send('{}'); }), COMPLETION);
  await popup.getByText(/Resets in 1[45]m/).waitFor({ timeout: 10_000 });
  await popup.getByText(/100% · limit reached/).first().waitFor();
  ok('the XHR interceptor catches a 429 and takes the reset time from Retry-After');

  // newer Connect/protobuf transport: send, then a timeline stream with a reply frame and limit frames
  const sentBefore = store['cce.limits.v1'].sent.length;
  const limitsFrame = frame(0, Buffer.from(ld(1, [...ld(4, [...vi(1, 1), ...str(9, 'five_hour'), ...win('5h', soon(40), 0.61), ...win('7d', soon(2 * 24 * 60), 0.31)])])));
  timeline = Buffer.concat([frame(1, Buffer.alloc(60, 7)), limitsFrame, frame(2, Buffer.from('{}'))]);
  const RPC = '/claudeai-rpc/anthropic.bard.api.v1alpha.ConversationService';
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.arrayBuffer()), `${RPC}/PerformAction`);
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.arrayBuffer()), `${RPC}/StreamTimeline`);
  await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).and(popup.locator('[aria-valuenow="61"]')).waitFor({ timeout: 10_000 });
  await popup.getByRole('progressbar', { name: 'Weekly Limit used' }).and(popup.locator('[aria-valuenow="31"]')).waitFor({ timeout: 10_000 });
  await popup.getByText(/Resets in 3\dm/).waitFor();
  await chat.waitForTimeout(300);
  assert.equal(store['cce.limits.v1'].sent.length, sentBefore + 1, 'one message counted for the send');
  ok('the protobuf transport updates the gauge and counts the message once');

  await popup.locator('summary', { hasText: 'Settings' }).click();
  await popup.getByLabel('Appearance').selectOption('dark');
  assert.equal(await popup.locator('html').getAttribute('data-theme'), 'dark');
  await popup.getByLabel('Default format').selectOption('json');
  assert.equal(await popup.getByRole('radio', { name: 'JSON', exact: true }).getAttribute('aria-checked'), 'true');
  await popup.getByRole('button', { name: 'Restore defaults' }).click();
  assert.equal(await popup.getByRole('button', { name: 'Run self-test' }).count(), 0);
  ok('settings apply immediately and restore to defaults, with diagnostics retained');

  const about = popup.locator('details.about');
  await about.locator('summary').click();
  assert.match(await about.locator('summary').innerText(), /v0\.0\.0-test/);
  assert.match(await about.locator('time').first().getAttribute('datetime'), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(await about.getByRole('link', { name: 'Apache-2.0' }).getAttribute('href'), 'license.txt');
  const history = about.getByLabel('Changelog');
  const installedVersion = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8')).version;
  assert.equal(await history.locator('option').first().innerText(), 'v' + installedVersion + ' · Installed');
  await history.selectOption('1');
  assert.ok(await about.locator('.release-history li').count());
  await history.selectOption('0');
  ok('About shows installed version, release date, license and local changelog');

  // accessibility: axe-core on the popup, light and dark (WCAG 2.x A/AA rules)
  for (const scheme of ['light', 'dark']) {
    await popup.emulateMedia({ colorScheme: scheme });
    await popup.waitForTimeout(200);
    await popup.addScriptTag({ path: axePath });
    const res = await popup.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
    const bad = res.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    assert.deepEqual(bad, [], `axe violations in ${scheme} mode`);
  }
  await popup.emulateMedia({ colorScheme: null });
  ok('popup passes axe-core WCAG 2.x A/AA checks in light and dark mode');

  // the on-page "Export MD" button
  const [fabDl] = await Promise.all([chat.waitForEvent('download'), chat.locator('#cce-fab-host button').click()]);
  assert.equal(strip(readFileSync(await fabDl.path(), 'utf8')), strip(apiGolden));
  ok('the floating "Export MD" button on claude.ai downloads the full Markdown');

  // the generated bookmarklet links actually run
  const page = readFileSync(join(root, '../standalone/dist/bookmarklet.html'), 'utf8');
  const links = [...page.matchAll(/href="javascript:([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));
  assert.equal(links.length, 2);
  const [blDl] = await Promise.all([chat.waitForEvent('download'), chat.evaluate(links[0])]);
  assert.equal(strip(readFileSync(await blDl.path(), 'utf8')), strip(apiGolden));
  await chat.evaluate(links[1]);
  await chat.waitForFunction(() => document.getElementById('cce-toast-host')?.shadowRoot?.textContent?.includes('Copied'), null, { timeout: 8000 });
  assert.match(await chat.evaluate(() => navigator.clipboard.readText()), /^You are taking over a conversation/);
  await chat.evaluate(() => { delete window.CCE_MODE; }); // the bookmarklet sets a mode global; reset for later steps
  ok('both bookmarklet links work (Markdown download, and copy-for-AI to the clipboard)');

  // tracking off => interceptor goes quiet
  await popup.getByRole('switch', { name: /Usage tracking/ }).uncheck();
  await chat.waitForFunction(() => document.documentElement.getAttribute('data-cce-limits') === 'cache');
  await popup.getByRole('switch', { name: /Cache timer/ }).uncheck();
  await popup.getByRole('region', { name: 'Usage limits' }).getByText('Usage tracking is off').waitFor();
  await chat.waitForFunction(() => document.documentElement.getAttribute('data-cce-limits') === 'off', null, { timeout: 5000 });
  await popup.getByRole('switch', { name: /Usage tracking/ }).check();
  await chat.waitForFunction(() => document.documentElement.getAttribute('data-cce-limits') === 'on');
  await popup.getByRole('switch', { name: /Cache timer/ }).check();
  await chat.waitForFunction(() => document.documentElement.getAttribute('data-cce-limits') === 'on', null, { timeout: 5000 });
  ok('turning tracking off flips the page-world switch');

  // API failure => falls back to the page
  apiMode = 'fail';
  await popup.getByRole('button', { name: 'Reload chat' }).click();
  await popup.getByText(/from page/).waitFor({ timeout: 10_000 });
  await popup.getByText(/Used the page instead/).waitFor();
  await popup.locator('.chat').getByText(/4 messages/).waitFor();
  ok('when the API fails the export falls back to the page and says so');
  const [domDl] = await Promise.all([popup.waitForEvent('download'), (async () => { await popup.getByRole('radio', { name: 'Markdown', exact: true }).click(); await popup.getByRole('button', { name: 'Download Markdown' }).click(); })()]);
  assert.equal(strip(readFileSync(await domDl.path(), 'utf8')), strip(domGolden));
  apiMode = 'ok';

  // standalone console script / bookmarklet bundle
  const [saDl] = await Promise.all([chat.waitForEvent('download'), chat.addScriptTag({ path: standalone })]);
  assert.match(saDl.suggestedFilename(), /^2026-12-01_todo-app-build-ship_claude-sonnet-4-5\.md$/);
  assert.equal(strip(readFileSync(await saDl.path(), 'utf8')), strip(apiGolden));
  ok('standalone bundle downloads the same Markdown with no extension');

  // off claude.ai
  await popup.evaluate(() => { window.__tabUrl = 'https://example.com/'; });
  await popup.getByRole('button', { name: 'Reload chat' }).click();
  await popup.getByText('Open a Claude conversation').waitFor();
  ok('popup shows the empty state off claude.ai');

  assert.deepEqual(errors, [], 'no uncaught page errors');
} finally {
  await browser.close();
}
