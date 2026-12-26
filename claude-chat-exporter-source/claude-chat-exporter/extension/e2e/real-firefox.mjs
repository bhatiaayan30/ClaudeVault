// Articulated by Ayan Bhatia

// REAL-BROWSER test for Firefox: installs the shipped .xpi (dist/release) as a temporary add-on in real Firefox via
// geckodriver, and drives it against the local HTTPS stand-in for claude.ai. Nothing is shimmed.
//
//   FIREFOX_BIN=/path/to/firefox GECKODRIVER=/path/to/geckodriver FAKE_PORT=443 node e2e/real-firefox.mjs
// Needs port 443 (run as root / allow low ports), because Firefox cannot remap ports for a fixed claude.ai URL.
import { Builder, By } from 'selenium-webdriver';
import firefox from 'selenium-webdriver/firefox.js';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { strFromU8, unzipSync } from 'fflate';
import { CHAT_URL, CID, ORG, fx, soon, startFakeClaude, strip, timelineWithLimits } from './fake-claude.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const xpi = join(root, 'dist/release', readdirSync(join(root, 'dist/release')).find((f) => f.endsWith('-firefox.xpi')));
const apiGolden = fx('api-conversation.expected.md');
const GECKO_ID = JSON.parse(readFileSync(join(root, 'manifest/firefox.json'), 'utf8')).browser_specific_settings.gecko.id;
const UUID = '7a1c8d2e-5b3f-4e60-9c1a-2d4f6b8a0c13';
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
  'browser.helperApps.neverAsk.saveToDisk': 'text/markdown,text/plain,application/json,text/html,text/csv,application/octet-stream,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/zip',
})) opts.setPreference(k, v);
// --allow-system-access: chrome context, needed to open a moz-extension:// tab
const driver = await new Builder().forBrowser('firefox').setFirefoxOptions(opts).setFirefoxService(new firefox.ServiceBuilder(process.env.GECKODRIVER).addArguments('--allow-system-access')).build();

const wait = (fn, what, ms = 15_000) => driver.wait(async () => { try { return await fn(); } catch { return false; } }, ms, `timed out waiting for: ${what}`);
const text = () => driver.executeScript('return document.body.textContent');
const attr = (n) => driver.executeScript(`return document.documentElement.getAttribute('${n}')`);
const clickText = async (tag, label) => (await driver.findElement(By.xpath(`//${tag}[contains(normalize-space(.), "${label}")]`))).click();
async function download(button) {
  const before = new Set(readdirSync(dlDir));
  await clickText('button', button);
  let file;
  await wait(() => (file = readdirSync(dlDir).find((f) => !before.has(f) && !f.endsWith('.part'))), `download after "${button}"`, 15_000);
  return { name: file, data: readFileSync(join(dlDir, file)) };
}

try {
  await driver.installAddon(xpi, true);
  const chatTab = await driver.getWindowHandle();
  await driver.get(CHAT_URL);

  await wait(async () => (await attr('data-cce-limits')) === 'on', 'content script injected on claude.ai (is site access granted?)');
  await wait(async () => (await attr('data-cce-interceptor')) === 'ready', 'MAIN-world interceptor running');
  ok('real Firefox grants site access to the temporary add-on and injects both content scripts');

  // WebDriver may not navigate to moz-extension:// directly (and the popup is deliberately not web-accessible), so open
  // the tab from Firefox's privileged chrome context, the way the toolbar button would.
  await driver.setContext(firefox.Context.CHROME);
  await driver.executeScript('gBrowser.selectedTab = gBrowser.addTab(arguments[0], { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });', `moz-extension://${UUID}/popup.html?tab=claude`);
  await driver.setContext(firefox.Context.CONTENT);
  await wait(async () => (await driver.getAllWindowHandles()).length === 2, 'popup tab opened');
  const popupTab = (await driver.getAllWindowHandles()).find((h) => h !== chatTab);
  await driver.switchTo().window(popupTab);
  await wait(async () => /7 messages/.test(await text()), 'popup shows 7 messages');
  assert.match(await text(), /Claude API \(full history\)/);
  ok('the real popup reads the full conversation through the real content script (API path)');

  await wait(async () => /33% used/.test(await text()) && /24% used/.test(await text()), 'gauge 33% / 24%');
  ok('the gauge shows 33% / 24% from the usage endpoint, stored in real browser.storage');

  const md = await download('Download Markdown');
  assert.match(md.name, /^2026-12-01_todo-app-build-ship_claude-sonnet-4-5\.md$/);
  assert.equal(strip(md.data.toString('utf8')), strip(apiGolden));
  ok('Markdown downloads from the real popup and matches the golden file');

  const fire = async (script, ...args) => { await driver.switchTo().window(chatTab); const r = await driver.executeAsyncScript(script, ...args); await driver.switchTo().window(popupTab); return r; };
  const fetchPost = `const [u, done] = [arguments[0], arguments[arguments.length - 1]]; fetch(u, { method: 'POST' }).then((r) => r.arrayBuffer()).then(() => done(true), () => done(false));`;
  const COMPLETION = `/api/organizations/${ORG}/chat_conversations/${CID}/completion`;

  fake.state.completion = { status: 200, contentType: 'text/event-stream', body: `event: message_limit\ndata: ${JSON.stringify({ type: 'message_limit', message_limit: { type: 'within_limit', windows: { '5h': { status: 'within_limit', resets_at: soon(30), utilization: 0.5 }, '7d': { status: 'within_limit', resets_at: soon(2 * 24 * 60), utilization: 0.25 } } } })}\n\n` };
  await fire(fetchPost, COMPLETION);
  await wait(async () => /50% used/.test(await text()), 'SSE message_limit updates the gauge');
  ok('an SSE message_limit event seen in the page updates the gauge live (real cross-world messaging)');

  fake.state.completion = { status: 429, contentType: 'application/json', headers: { 'retry-after': '900' }, body: JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: JSON.stringify({ type: 'exceeded_limit' }) } }) };
  await fire(fetchPost, COMPLETION);
  await wait(async () => /Resets in 1[45]m/.test(await text()) && /100% used/.test(await text()), '429 + Retry-After');
  ok('a 429 with Retry-After shows "limit reached" with a reset countdown');

  fake.state.timeline = timelineWithLimits(0.61, 0.31);
  const RPC = '/claudeai-rpc/anthropic.bard.api.v1alpha.ConversationService';
  await fire(fetchPost, `${RPC}/PerformAction`);
  await fire(fetchPost, `${RPC}/StreamTimeline`);
  await wait(async () => /61% used/.test(await text()), 'protobuf stream updates the gauge');
  ok('the newer protobuf stream format updates the gauge');

  await clickText('summary', 'Self-test');
  await clickText('button', 'Run self-test');
  await wait(async () => /\d+ passed/.test(await text()), 'self-test finished');
  const rows = await driver.executeScript("return [...document.querySelectorAll('.checks li')].map((e) => e.textContent)");
  const bad = rows.filter((r) => !r.startsWith('Pass'));
  assert.deepEqual(bad, [], 'every self-test check should pass');
  assert.ok(rows.some((r) => r.includes('Access to claude.ai granted')));
  ok('the self-test passes every check in real Firefox, including "access to claude.ai granted"');

  // ---- bulk export, vault (IndexedDB) and search in real Firefox
  await driver.setContext(firefox.Context.CHROME);
  await driver.executeScript('gBrowser.selectedTab = gBrowser.addTab(arguments[0], { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });', `moz-extension://${UUID}/vault.html`);
  await driver.setContext(firefox.Context.CONTENT);
  await wait(async () => (await driver.getAllWindowHandles()).length === 3, 'vault tab opened');
  await driver.switchTo().window((await driver.getAllWindowHandles()).find((h) => h !== chatTab && h !== popupTab));
  await wait(async () => (await driver.findElements(By.xpath('//button[contains(., "Load conversations")]'))).length > 0, 'vault page rendered');
  await clickText('button', 'Load conversations');
  await wait(async () => (await driver.executeScript("return document.querySelectorAll('tbody tr').length")) === 3, 'three conversations listed');
  ok('the Vault page lists the conversations in real Firefox');

  const setSelect = (label, value) => driver.executeScript("const s = document.querySelector(`select[aria-label='${arguments[0]}']`); s.value = arguments[1]; s.dispatchEvent(new Event('change', { bubbles: true }));", label, value);
  await setSelect('Pause between requests', '300');
  await setSelect('Export format', 'obsidian');
  await clickText('button', 'Select all shown');
  const z = await download('Export selected as ZIP');
  const files = Object.fromEntries(Object.entries(unzipSync(new Uint8Array(z.data))).map(([k, v]) => [k, strFromU8(v)]));
  const notes = Object.keys(files).filter((k) => k.includes('/Claude Archive/') && !k.endsWith('Claude Index.md'));
  assert.equal(notes.length, 3);
  assert.ok(notes.some((k) => /## Related\n\n- \[\[/.test(files[k])), 'related conversations are linked');
  ok('bulk export builds an Obsidian vault ZIP in real Firefox (3 notes, index, backlinks)');

  await clickText('button', 'Vault (3)');
  await (await driver.findElement(By.css("input[aria-label='Search the vault']"))).sendKeys('"delete button" from:me');
  await wait(async () => (await driver.executeScript("return document.querySelectorAll('li.hit').length")) === 3 && (await driver.executeScript("return document.querySelectorAll('li.hit mark').length")) > 0, 'vault search hits with highlights');
  ok('the vault (IndexedDB) saves conversations and searches them in real Firefox');
  await driver.close();
  await driver.switchTo().window(popupTab);

  fake.state.apiMode = 'fail';
  await clickText('button', 'Reload chat');
  await wait(async () => /from page/.test(await text()), 'DOM fallback after API failure');
  ok('when the API fails the real extension falls back to the page');
} finally {
  await driver.quit().catch(() => {});
  await fake.close();
}
