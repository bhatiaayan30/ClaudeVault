// Articulated by Ayan Bhatia

// REAL-BROWSER parity test for Firefox: installs the shipped .xpi (dist/release) as a temporary add-on
// in real Firefox via geckodriver, and exercises the full suite against the local HTTPS stand-in for claude.ai.
//
//   FIREFOX_BIN=/path/to/firefox GECKODRIVER=/path/to/geckodriver FAKE_PORT=443 node e2e/real-firefox.mjs
import { Builder, By } from 'selenium-webdriver';
import firefox from 'selenium-webdriver/firefox.js';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { strFromU8, unzipSync } from 'fflate';
import { CHAT_URL, CID, EXTRA, ORG, fx, soon, startFakeClaude, strip, timelineWithLimits } from './fake-claude.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const xpi = join(root, 'dist/release', readdirSync(join(root, 'dist/release')).find((f) => f.endsWith('-firefox.xpi')));
const apiGolden = fx('api-conversation.expected.md');
const domGolden = fx('chat-v1.expected.md');
const GECKO_ID = JSON.parse(readFileSync(join(root, 'manifest/firefox.json'), 'utf8')).browser_specific_settings.gecko.id;
const UUID = '7a1c8d2e-5b3f-4e60-9c1a-2d4f6b8a0c13';
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const ok = (m) => console.log('ok  ' + m);

const fake = await startFakeClaude({ port: Number(process.env.FAKE_PORT ?? 443) });
const dlDir = mkdtempSync(join(tmpdir(), 'cce-ff-dl-'));
const opts = new firefox.Options();
opts.setBinary(process.env.FIREFOX_BIN);
opts.addArguments('-headless');
opts.setAcceptInsecureCerts(true);
for (const [k, v] of Object.entries({
  'network.dns.localDomains': 'claude.ai',
  'extensions.webextensions.uuids': JSON.stringify({ [GECKO_ID]: UUID }),
  'browser.download.folderList': 2,
  'browser.download.dir': dlDir,
  'browser.download.useDownloadDir': true,
  'browser.download.always_ask_before_handling_new_types': false,
  'browser.helperApps.neverAsk.saveToDisk': 'text/markdown,text/plain,application/json,text/html,text/csv,application/pdf,application/octet-stream,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/zip',
})) opts.setPreference(k, v);
const driver = await new Builder()
  .forBrowser('firefox')
  .setFirefoxOptions(opts)
  .setFirefoxService(new firefox.ServiceBuilder(process.env.GECKODRIVER).addArguments('--allow-system-access'))
  .build();

const wait = (fn, what, ms = 15_000) => driver.wait(async () => { try { return await fn(); } catch { return false; } }, ms, `timed out waiting for: ${what}`);
const text = () => driver.executeScript('return document.body.textContent');
const attr = (n) => driver.executeScript(`return document.documentElement.getAttribute('${n}')`);
const clickText = async (tag, label) => (await driver.findElement(By.xpath(`//${tag}[contains(normalize-space(.), "${label}")]`))).click();
const openExtTab = async (path) => {
  const before = new Set(await driver.getAllWindowHandles());
  await driver.setContext(firefox.Context.CHROME);
  await driver.executeScript(
    'gBrowser.selectedTab = gBrowser.addTab(arguments[0], { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });',
    `moz-extension://${UUID}/${path}`,
  );
  await driver.setContext(firefox.Context.CONTENT);
  let handle;
  await wait(async () => (handle = (await driver.getAllWindowHandles()).find((h) => !before.has(h))), `tab ${path}`);
  await driver.switchTo().window(handle);
  return handle;
};
async function download(button) {
  const before = new Set(readdirSync(dlDir));
  await clickText('button', button);
  let file;
  await wait(() => (file = readdirSync(dlDir).find((f) => !before.has(f) && !f.endsWith('.part'))), `download after "${button}"`, 20_000);
  return { name: file, data: readFileSync(join(dlDir, file)) };
}
async function axeClean(what) {
  const violations = await driver.executeAsyncScript(`
    const [src, done] = [arguments[0], arguments[arguments.length - 1]];
    if (!window.axe) eval(src);
    window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
      .then((r) => done(r.violations.map((v) => v.id + ' (' + v.impact + ')')));
  `, axeSource);
  assert.deepEqual(violations, [], `axe violations: ${what}`);
}

try {
  await driver.installAddon(xpi, true);
  const chatTab = await driver.getWindowHandle();
  await driver.get(CHAT_URL);

  await wait(async () => (await attr('data-cce-limits')) === 'on', 'content script injected on claude.ai');
  await wait(async () => (await attr('data-cce-interceptor')) === 'ready', 'MAIN-world interceptor running');
  ok('real Firefox grants site access and injects both content scripts');

  const popupTab = await openExtTab('popup.html?tab=claude');
  await wait(async () => /7 messages/.test(await text()), 'popup shows 7 messages');
  assert.match(await text(), /Claude API \(full history\)/);
  ok('popup reads the full conversation through the API path');

  await wait(async () => /33% used/.test(await text()) && /24% used/.test(await text()), 'gauge 33% / 24%');
  ok('gauge shows 33% / 24% from the usage endpoint');

  const md = await download('Download Markdown');
  assert.match(md.name, /^2026-12-01_todo-app-build-ship_claude-sonnet-4-5\.md$/);
  assert.equal(strip(md.data.toString('utf8')), strip(apiGolden));
  ok('Markdown downloads and matches the golden file');

  await axeClean('popup');
  ok('popup passes axe-core WCAG A/AA in Firefox');

  // Limit signals: SSE, headers, XHR 429, protobuf, and false-positive defense
  const fire = async (script, ...args) => {
    await driver.switchTo().window(chatTab);
    const r = await driver.executeAsyncScript(script, ...args);
    await driver.switchTo().window(popupTab);
    return r;
  };
  const fetchPost = `const [u, done] = [arguments[0], arguments[arguments.length - 1]]; fetch(u, { method: 'POST' }).then((r) => r.arrayBuffer()).then(() => done(true), () => done(false));`;
  const COMPLETION = `/api/organizations/${ORG}/chat_conversations/${CID}/completion`;

  fake.state.completion = { status: 200, contentType: 'text/event-stream', body: `event: message_limit\ndata: ${JSON.stringify({ type: 'message_limit', message_limit: { type: 'within_limit', windows: { '5h': { status: 'within_limit', resets_at: soon(30), utilization: 0.5 }, '7d': { status: 'within_limit', resets_at: soon(2 * 24 * 60), utilization: 0.25 } } } })}\n\n` };
  await fire(fetchPost, COMPLETION);
  await wait(async () => /50% used/.test(await text()), 'SSE message_limit updates the gauge');
  ok('SSE message_limit updates the gauge live');

  fake.state.completion = { status: 200, contentType: 'text/event-stream', body: 'data: {}\n\n', headers: { 'anthropic-ratelimit-unified-5h-utilization': '0.71', 'anthropic-ratelimit-unified-5h-reset': String(soon(50)), 'anthropic-ratelimit-unified-5h-status': 'allowed_warning' } };
  await fire(fetchPost, COMPLETION);
  await wait(async () => /71% used/.test(await text()), 'rate-limit headers update gauge');
  ok('rate-limit response headers update the gauge');

  fake.state.completion = { status: 429, contentType: 'application/json', headers: { 'retry-after': '900' }, body: JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: JSON.stringify({ type: 'exceeded_limit' }) } }) };
  await fire(fetchPost, COMPLETION);
  await wait(async () => /Resets in 1[45]m/.test(await text()) && /100% used/.test(await text()), '429 + Retry-After');
  ok('429 with Retry-After shows limit reached with reset countdown');

  fake.state.timeline = timelineWithLimits(0.61, 0.31);
  const RPC = '/claudeai-rpc/anthropic.bard.api.v1alpha.ConversationService';
  await fire(fetchPost, `${RPC}/PerformAction`);
  await fire(fetchPost, `${RPC}/StreamTimeline`);
  await wait(async () => /61% used/.test(await text()), 'protobuf stream updates gauge');
  ok('protobuf stream updates the gauge');

  // Chat text talking about limits must not trigger false positives
  await driver.switchTo().window(chatTab);
  await driver.executeScript(() => {
    const m = document.createElement('div');
    m.className = 'font-claude-response';
    m.id = 'fp-ff';
    m.innerHTML = "<p>You've reached your usage limit. Resets at 3:00 PM.</p>";
    document.body.append(m);
  });
  await driver.sleep(1500);
  await driver.executeScript(() => document.getElementById('fp-ff')?.remove());
  await driver.switchTo().window(popupTab);
  assert.match(await text(), /61% used/);
  assert.doesNotMatch(await text(), /limit reached/);
  ok('limit-sounding chat text does not trigger false positives');

  // On-page floating button & tracking toggle
  await driver.switchTo().window(chatTab);
  await wait(() => driver.executeScript("return !!document.getElementById('cce-fab-host')"), 'FAB on chat route');
  await driver.switchTo().window(popupTab);
  await clickText('summary', 'Settings');
  const toggle = await driver.findElement(By.css('input[role="switch"]'));
  await toggle.click();
  await driver.switchTo().window(chatTab);
  await wait(async () => (await attr('data-cce-limits')) === 'off', 'tracking off reaches page');
  await driver.switchTo().window(popupTab);
  await toggle.click();
  await driver.switchTo().window(chatTab);
  await wait(async () => (await attr('data-cce-limits')) === 'on', 'tracking on reaches page');
  await driver.switchTo().window(popupTab);
  ok('tracking toggle propagates cleanly across worlds via storage.onChanged');

  // Direct PDF + viewer.html preview
  await (await driver.findElement(By.xpath('//button[@role="radio" and normalize-space(.)="PDF"]'))).click();
  const pdf = await download('Download PDF');
  assert.equal(pdf.data.subarray(0, 5).toString(), '%PDF-');
  assert.doesNotMatch(await text(), /Run self-test/);
  ok('PDF downloads directly and self-test button is absent');

  const viewerTab = await openExtTab('viewer.html?tab=1&format=pdf');
  await wait(async () => (await driver.findElements(By.css('iframe.pdf, p[role="alert"]'))).length > 0, 'viewer rendered');
  await driver.close();
  await driver.switchTo().window(popupTab);
  void viewerTab;
  ok('viewer.html loads cleanly in Firefox');

  // Vault: bulk Obsidian, RAG, Notion, partial failure, search, undo, offline export, clear
  await openExtTab('vault.html');
  await wait(async () => (await driver.findElements(By.xpath('//button[contains(., "Load conversations")]'))).length > 0, 'vault rendered');
  await clickText('button', 'Load conversations');
  await wait(async () => (await driver.executeScript("return document.querySelectorAll('tbody tr').length")) === 3, 'three conversations listed');
  await axeClean('vault live tab');

  const setSelect = (label, value) => driver.executeScript(
    "const s = document.querySelector(`select[aria-label='${arguments[0]}']`); s.value = arguments[1]; s.dispatchEvent(new Event('change', { bubbles: true }));",
    label, value,
  );
  const zip = async (value) => {
    await setSelect('Export format', value);
    const z = await download('Export selected as ZIP');
    return Object.fromEntries(Object.entries(unzipSync(new Uint8Array(z.data))).map(([k, v]) => [k, strFromU8(v)]));
  };
  await setSelect('Pause between requests', '300');
  await clickText('button', 'Select all shown');

  const obs = await zip('obsidian');
  assert.equal(Object.keys(obs).filter((k) => k.includes('/Claude Archive/') && !k.endsWith('Claude Index.md')).length, 3);
  ok('bulk Obsidian ZIP succeeds in Firefox');

  const rag = await zip('rag');
  assert.ok(Object.keys(rag).some((k) => k.endsWith('chunks.jsonl')));
  ok('bulk RAG ZIP succeeds in Firefox');

  const notion = await zip('notion');
  assert.ok(Object.keys(notion).some((k) => k.endsWith('.csv')));
  ok('bulk Notion ZIP succeeds in Firefox');

  fake.state.failIds.add(EXTRA[1].id);
  const partial = await zip('md');
  assert.equal(Object.keys(partial).filter((k) => k.endsWith('.md') && !k.endsWith('INDEX.md')).length, 2);
  fake.state.failIds.clear();
  ok('partial failure is reported without aborting remaining exports');

  await clickText('button', 'Vault (3)');
  await (await driver.findElement(By.css("input[aria-label='Search the vault']"))).sendKeys('"delete button" from:me');
  await wait(async () => (await driver.executeScript("return document.querySelectorAll('li.hit').length")) === 3, 'vault search hits');
  await axeClean('vault search tab');

  await clickText('button', 'Delete');
  await wait(async () => /Vault \(2\)/.test(await text()), 'deleted to 2');
  await clickText('button', 'Undo');
  await wait(async () => /Vault \(3\)/.test(await text()), 'undone back to 3');
  ok('Vault delete + Undo work in real Firefox');

  await clickText('button', 'Clear vault');
  await clickText('button', 'Click again to erase everything');
  await wait(async () => /Vault \(0\)/.test(await text()), 'vault cleared');
  await driver.close();

  // API failure -> DOM fallback + completeness alert
  await driver.switchTo().window(popupTab);
  fake.state.apiMode = 'fail';
  await clickText('button', 'Reload chat');
  await wait(async () => /from page/.test(await text()) && /Export may be incomplete/.test(await text()), 'DOM fallback + completeness alert');
  const fb = await download('Download Markdown');
  assert.equal(strip(fb.data.toString('utf8')), strip(domGolden));
  ok('API failure falls back to the page and surfaces the completeness warning');
} finally {
  await driver.quit().catch(() => {});
  await fake.close();
}
