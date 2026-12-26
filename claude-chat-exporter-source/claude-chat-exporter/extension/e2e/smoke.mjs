// Articulated by Ayan Bhatia

// Integration test against the REAL build output (dist/chromium + ../standalone/dist).
//
// Runs the built interceptor.js + content.js inside a page that serves fixtures at a claude.ai URL, and the
// built popup in a second page. Only the `browser.*` messaging/storage layer is shimmed (popup -> content
// script bridging, and one shared in-memory storage). Network responses (conversation JSON, usage JSON, SSE,
// 429) are faked at the HTTP layer, so the interceptor, parsers, storage, gauge and every exporter are real.
//
// NOT covered: Chrome/Firefox actually loading the manifest and injecting the scripts. Check that by hand with
// "Load unpacked" / "Load Temporary Add-on" (see INSTALL.md).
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
const standalone = join(root, '../standalone/dist/claude-chat-exporter.min.js');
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
  ctx.on('weberror', (e) => errors.push(e.error().message));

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
    await p.addInitScript(shim('chat')); // an extension page in real life: it has browser.* APIs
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
  await popup.locator('details.diag').first().click();
  await popup.getByText('Claude API (full history)').waitFor();
  ok('popup loads the conversation from the Claude API (not the page)');

  // fuel gauge fed by the usage endpoint
  await popup.getByText('33% used').waitFor({ timeout: 10_000 });
  await popup.getByText('24% used').waitFor();
  await popup.getByText(/Resets in 1h 1\dm/).waitFor();
  await popup.getByText(/Resets in 1d 23h/).waitFor();
  assert.equal(await popup.getByRole('progressbar', { name: '5-Hour Limit used' }).getAttribute('aria-valuenow'), '33');
  ok('gauge shows 5-hour 33% and weekly 24% with reset countdowns');

  // every export format
  const formats = { Markdown: /\.md$/, Context: /_context\.md$/, JSON: /\.json$/, HTML: /\.html$/, DOCX: /\.docx$/, TXT: /\.txt$/, CSV: /\.csv$/ };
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
  assert.equal(files.CSV.toString('utf8').split('\r\n').length, 9);
  ok('Markdown (matches golden), Context, JSON, HTML, DOCX, TXT and CSV all download correctly');

  // PDF: print view
  const newPage = ctx.waitForEvent('page');
  await popup.getByRole('radio', { name: 'PDF', exact: true }).click();
  await popup.getByRole('button', { name: 'Open print view' }).click();
  const print = await newPage;
  await print.waitForFunction(() => window.__printed === true, null, { timeout: 5000 });
  assert.match(await print.locator('h1').textContent(), /Todo app: build & ship/);
  assert.equal(Object.keys(store).includes('cce.print'), false, 'print data must not persist');
  await print.close();
  ok('PDF opens the print view and does not keep conversation data in storage');

  // copy for context
  await popup.getByRole('button', { name: /Copy for context/ }).click();
  await popup.getByText(/Copied\. Paste it into/).waitFor();
  assert.match(await popup.evaluate(() => navigator.clipboard.readText()), /^You are taking over a conversation/);
  ok('"Copy for context" puts the handoff prompt on the clipboard');

  // interceptor: SSE message_limit event (classic transport)
  completion = {
    status: 200, contentType: 'text/event-stream',
    body: `data: {"type":"content_block_delta"}\n\nevent: message_limit\ndata: ${JSON.stringify({ type: 'message_limit', message_limit: { type: 'within_limit', windows: { '5h': { status: 'within_limit', resets_at: Math.floor((Date.now() + 30 * 60_000) / 1000), utilization: 0.5 }, '7d': { status: 'within_limit', resets_at: Math.floor((Date.now() + 2 * 86_400_000) / 1000), utilization: 0.25 } } } })}\n\n`,
  };
  await chat.evaluate(async (org) => (await fetch(`/api/organizations/${org}/chat_conversations/123e4567-e89b-12d3-a456-426614174000/completion`, { method: 'POST' })).text(), ORG);
  await popup.getByText('50% used').waitFor({ timeout: 10_000 });
  await popup.getByText('25% used').waitFor();
  ok('interceptor reads message_limit from a reply stream and the gauge updates live');

  // interceptor: HTTP 429 with limit data
  completion = { status: 429, contentType: 'application/json', body: JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: JSON.stringify({ type: 'exceeded_limit', resetsAt: Math.floor((Date.now() + 20 * 60_000) / 1000) }) } }) };
  await chat.evaluate(async (org) => (await fetch(`/api/organizations/${org}/chat_conversations/123e4567-e89b-12d3-a456-426614174000/completion`, { method: 'POST' })).status, ORG);
  await popup.getByText(/100% used · limit reached/).waitFor({ timeout: 10_000 });
  await popup.getByText(/Resets in (19|20)m/).waitFor();
  ok('a 429 with limit data shows "limit reached" with the reset countdown');

  // DOM banner fallback (weekly)
  await chat.evaluate(() => { const d = document.createElement('div'); d.setAttribute('role', 'alert'); d.textContent = "You've hit your weekly limit. Resets Friday 9:00 AM"; document.body.append(d); });
  await popup.getByText(/100% used · limit reached/).nth(1).waitFor({ timeout: 10_000 });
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
  await popup.getByText('71% used').waitFor({ timeout: 10_000 });
  await popup.getByText('40% used').waitFor();
  ok('rate-limit response headers update the gauge');

  // XHR: usage endpoint, then a 429 whose reset time only comes from Retry-After
  usage = { five_hour: { utilization: 12, resets_at: inMin(100) }, seven_day: { utilization: 52, resets_at: inMin(4 * 24 * 60) } };
  await chat.evaluate((url) => new Promise((res) => { const x = new XMLHttpRequest(); x.open('GET', url); x.onloadend = () => res(x.status); x.send(); }), `/api/organizations/${ORG}/usage`);
  await popup.getByText('12% used').waitFor({ timeout: 10_000 });
  await popup.getByText('52% used').waitFor();
  ok('the XHR interceptor reads the usage endpoint');

  completion = { status: 429, contentType: 'application/json', headers: { 'retry-after': '900' }, body: JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: JSON.stringify({ type: 'exceeded_limit' }) } }) };
  await chat.evaluate((url) => new Promise((res) => { const x = new XMLHttpRequest(); x.open('POST', url); x.onloadend = () => res(x.status); x.send('{}'); }), COMPLETION);
  await popup.getByText(/Resets in 1[45]m/).waitFor({ timeout: 10_000 });
  await popup.getByText(/100% used · limit reached/).first().waitFor();
  ok('the XHR interceptor catches a 429 and takes the reset time from Retry-After');

  // newer Connect/protobuf transport: send, then a timeline stream with a reply frame and limit frames
  const sentBefore = store['cce.limits.v1'].sent.length;
  const limitsFrame = frame(0, Buffer.from(ld(1, [...ld(4, [...vi(1, 1), ...str(9, 'five_hour'), ...win('5h', soon(40), 0.61), ...win('7d', soon(2 * 24 * 60), 0.31)])])));
  timeline = Buffer.concat([frame(1, Buffer.alloc(60, 7)), limitsFrame, frame(2, Buffer.from('{}'))]);
  const RPC = '/claudeai-rpc/anthropic.bard.api.v1alpha.ConversationService';
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.arrayBuffer()), `${RPC}/PerformAction`);
  await chat.evaluate((u) => fetch(u, { method: 'POST' }).then((r) => r.arrayBuffer()), `${RPC}/StreamTimeline`);
  await popup.getByText('61% used').waitFor({ timeout: 10_000 });
  await popup.getByText('31% used').waitFor();
  await popup.getByText(/Resets in 3\dm/).waitFor();
  await chat.waitForTimeout(300);
  assert.equal(store['cce.limits.v1'].sent.length, sentBefore + 1, 'one message counted for the send');
  ok('the protobuf transport updates the gauge and counts the message once');

  // Contract Guard: the live self-test, run against the (faked) Claude session
  await popup.locator('summary', { hasText: 'Self-test' }).click();
  await popup.getByRole('button', { name: 'Run self-test' }).click();
  await popup.getByText(/\d+ passed/).waitFor({ timeout: 10_000 });
  const rows = await popup.locator('.checks li').evaluateAll((els) => els.map((e) => e.textContent));
  for (const label of ['Access to claude.ai granted', 'Organization found', 'Conversation data matches expectations', 'Conversation renders to Markdown', 'Usage endpoint readable', 'Conversation list readable (bulk export)', 'Page-side limit watcher running', 'Local storage works', 'Usage data received']) {
    const row = rows.find((r) => r.includes(label));
    assert.ok(row?.startsWith('Pass'), `self-test: ${label} -> ${row}`);
  }
  await popup.getByRole('button', { name: 'Copy report' }).click();
  const report = JSON.parse(await popup.evaluate(() => navigator.clipboard.readText()));
  assert.equal(report.summary.fail, 0);
  assert.ok(report.shapes.conversation && report.shapes.usage && report.shapes.list);
  assert.doesNotMatch(JSON.stringify(report), /Build me|Todo app|spec\.txt|123e4567/, 'report must not contain conversation content');
  ok('the self-test passes every check on a healthy session, and its report contains no conversation text');

  // accessibility: axe-core on the popup, light and dark (WCAG 2.x A/AA rules)
  for (const scheme of ['light', 'dark']) {
    await popup.emulateMedia({ colorScheme: scheme });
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
  await popup.getByText('Settings').click();
  await popup.getByLabel(/Track usage limits/).uncheck();
  await popup.getByText('Usage tracking is off').waitFor();
  assert.equal(await chat.evaluate(() => document.documentElement.getAttribute('data-cce-limits')), 'off');
  await popup.getByLabel(/Track usage limits/).check();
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
