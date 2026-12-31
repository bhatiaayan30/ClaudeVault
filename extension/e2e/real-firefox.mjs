// Articulated by Ayan Bhatia

// REAL-BROWSER parity test for Firefox: installs the shipped .xpi (dist/release) as a temporary add-on
// in real Firefox via geckodriver, and exercises the full suite against the local HTTPS stand-in for claude.ai.
//
//   FIREFOX_BIN=/path/to/firefox GECKODRIVER=/path/to/geckodriver FAKE_PORT=443 node e2e/real-firefox.mjs
import { Builder, By } from 'selenium-webdriver';
import firefox from 'selenium-webdriver/firefox.js';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument, PDFName } from 'pdf-lib';
import { CHAT_URL, CID, EXTRA, ORG, fx, soon, startFakeClaude, strip, timelineWithLimits } from './fake-claude.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const xpi = join(root, 'dist/release', `claude-vault-${version}-firefox.xpi`);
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
  await wait(async () => (await driver.findElement(By.xpath(`//button[contains(normalize-space(.), "${button}")]`))).isEnabled(), button);
  await clickText('button', button);
  let file;
  await wait(() => {
    const files = readdirSync(dlDir).filter((f) => !before.has(f));
    if (files.some((f) => f.endsWith('.part'))) return false;
    file = files.find((f) => statSync(join(dlDir, f)).size > 0);
    return !!file;
  }, `completed download after "${button}"`, 20_000);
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
  await clickText('summary', 'Diagnostics');
  assert.match(await text(), /Claude API \(full history\)/);
  ok('popup reads the full conversation through the API path');

  await wait(async () => /33%/.test(await text()) && /24%/.test(await text()), 'gauge 33% / 24%');
  ok('gauge shows 33% / 24% from the usage endpoint');

  const md = await download('Download Markdown');
  assert.match(md.name, /^2026-12-01_todo-app-build-ship_claude-sonnet-4-5\.md$/);
  assert.equal(strip(md.data.toString('utf8')), strip(apiGolden));
  ok('Markdown downloads and matches the golden file');

  await axeClean('popup');
  ok('popup passes axe-core WCAG A/AA in Firefox');

  // Activating tabs can also refresh Firefox's sidebar. Isolate each live signal
  // from the initial account snapshot by using the no-percentage fixture now.
  fake.state.usage = { five_hour: null, seven_day: null };
  // WebDriver's isolated fetch does not pass through the page's MAIN-world wrapper.
  // Dispatch the request from the synthetic test page, just like a real send.
  // Keep the chat foregrounded until the interceptor has read its cloned stream.
  // Finishing the page's fetch alone does not guarantee the signal was posted.
  const fetchPost = async (source, ...paths) => {
    await driver.switchTo().window(chatTab);
    const observed = await driver.executeAsyncScript(function (expected, urls, done) {
      const script = document.createElement('script');
      script.dataset.endpoints = JSON.stringify(urls);
      script.dataset.expected = expected;
      script.textContent = `
        ((el) => {
          const signal = new Promise((resolve) => {
            const listen = ({ data }) => {
              if (data?.source === 'cce-interceptor' && data.payload?.signal?.source === el.dataset.expected) {
                window.removeEventListener('message', listen);
                resolve();
              }
            };
            window.addEventListener('message', listen);
          });
          const send = async () => {
            for (const url of JSON.parse(el.dataset.endpoints)) await (await fetch(url, {method: 'POST'})).arrayBuffer();
          };
          Promise.all([signal, send()])
            .then(() => el.dispatchEvent(new Event('complete')), () => el.dispatchEvent(new Event('failed')));
        })(document.currentScript);
      `;
      const timer = setTimeout(() => finish('timeout'), 10_000);
      function finish(result) {
        clearTimeout(timer);
        script.remove();
        done(result);
      }
      script.addEventListener('complete', () => finish('complete'));
      script.addEventListener('failed', () => finish('failed'));
      document.head.append(script);
    }, source, paths);
    assert.equal(observed, 'complete', `expected a ${source} signal from the page interceptor`);
    await driver.switchTo().window(popupTab);
  };
  const fixtureStore = () => driver.executeAsyncScript(`
    const done = arguments[0];
    browser.storage.local.get('cce.limits.v1').then(value => done(value['cce.limits.v1']));
  `);
  const expectGauge = async (pattern, name, sends) => {
    try {
      await wait(async () => pattern.test(await text()), name);
      assert.equal((await fixtureStore()).sent.length, sends, `${name}: stored sends`);
    } catch (error) {
      console.error('Firefox gauge', await driver.executeScript("return document.querySelector('.gauge')?.textContent"));
      console.error('Fixture readings', await fixtureStore());
      throw error;
    }
  };
  const COMPLETION = `/api/organizations/${ORG}/chat_conversations/${CID}/completion`;

  fake.state.completion = { status: 200, contentType: 'text/event-stream', body: `event: message_limit\ndata: ${JSON.stringify({ type: 'message_limit', message_limit: { type: 'within_limit', windows: { '5h': { status: 'within_limit', resets_at: soon(30), utilization: 0.5 }, '7d': { status: 'within_limit', resets_at: soon(2 * 24 * 60), utilization: 0.25 } } } })}\n\n` };
  await fetchPost('sse', COMPLETION);
  await expectGauge(/50%/, 'SSE message_limit updates the gauge', 1);
  ok('SSE message_limit updates the gauge live');

  fake.state.completion = { status: 200, contentType: 'text/event-stream', body: 'data: {}\n\n', headers: { 'anthropic-ratelimit-unified-5h-utilization': '0.71', 'anthropic-ratelimit-unified-5h-reset': String(soon(50)), 'anthropic-ratelimit-unified-5h-status': 'allowed_warning' } };
  await fetchPost('http-headers', COMPLETION);
  await expectGauge(/71%/, 'rate-limit headers update gauge', 2);
  ok('rate-limit response headers update the gauge');

  fake.state.completion = { status: 429, contentType: 'application/json', headers: { 'retry-after': '900' }, body: JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: JSON.stringify({ type: 'exceeded_limit' }) } }) };
  await fetchPost('http-429', COMPLETION);
  await expectGauge(/100%.*Resets in 1[45]m/, '429 + Retry-After', 2);
  ok('429 with Retry-After shows limit reached with reset countdown');

  fake.state.timeline = timelineWithLimits(0.61, 0.31);
  const RPC = '/claudeai-rpc/anthropic.bard.api.v1alpha.ConversationService';
  await fetchPost('connect', `${RPC}/PerformAction`, `${RPC}/StreamTimeline`);
  await expectGauge(/61%/, 'protobuf stream updates gauge', 3);
  assert.equal((await fixtureStore()).latest['5h'].utilization, 0.61);
  ok('protobuf stream updates the gauge and storage keeps both the reading and the send');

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
  assert.match(await text(), /61%/);
  assert.doesNotMatch(await text(), /limit reached/);
  ok('limit-sounding chat text does not trigger false positives');

  // On-page floating button & tracking toggle
  await driver.switchTo().window(chatTab);
  await wait(() => driver.executeScript("return !!document.getElementById('cce-fab-host')"), 'FAB on chat route');
  await driver.switchTo().window(popupTab);
  await clickText('summary', 'Settings');
  const toggle = await driver.findElement(By.xpath('//label[.//strong[text()="Usage tracking"]]//input'));
  const cache = await driver.findElement(By.xpath('//label[.//strong[text()="Cache timer"]]//input'));
  await toggle.click();
  await cache.click();
  await driver.switchTo().window(chatTab);
  await wait(async () => (await attr('data-cce-limits')) === 'off', 'tracking off reaches page');
  await driver.switchTo().window(popupTab);
  await toggle.click();
  await cache.click();
  await driver.switchTo().window(chatTab);
  await wait(async () => (await attr('data-cce-limits')) === 'on', 'tracking on reaches page');
  await driver.switchTo().window(popupTab);
  ok('tracking toggle propagates cleanly across worlds via storage.onChanged');

  // Direct PDF + viewer.html preview
  await (await driver.findElement(By.xpath('//button[@role="radio" and normalize-space(.)="PDF"]'))).click();
  const pdf = await download('Download PDF');
  assert.equal(pdf.data.subarray(0, 5).toString(), '%PDF-');
  const documentPdf = await PDFDocument.load(pdf.data);
  assert.equal(documentPdf.getCreator(), 'Claude Vault');
  assert.ok(documentPdf.getPageCount() > 0);
  assert.ok(documentPdf.getPage(0).node.Resources()?.lookup(PDFName.of('Font'))?.keys().length > 0, 'embedded PDF fonts');
  assert.doesNotMatch(await text(), /Run self-test/);
  ok('PDF downloads directly and self-test button is absent');

  const beforePreview = new Set(await driver.getAllWindowHandles());
  await (await driver.findElement(By.xpath('//button[normalize-space(.)="Preview"]'))).click();
  let viewerTab;
  await wait(async () => (viewerTab = (await driver.getAllWindowHandles()).find((h) => !beforePreview.has(h))), 'open PDF preview');
  await driver.switchTo().window(viewerTab);
  await wait(async () => (await driver.findElements(By.css('iframe.pdf[src^="blob:"]'))).length === 1, 'viewer rendered PDF');
  assert.equal((await driver.findElements(By.css('p[role="alert"]'))).length, 0);
  await driver.close();
  await driver.switchTo().window(popupTab);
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

  const vaultCount = async () => (await driver.findElement(By.css('#tab-vault .tab-count'))).getText();
  await wait(async () => (await vaultCount()) === '3', 'three saved');
  await (await driver.findElement(By.id('tab-vault'))).click();
  await (await driver.findElement(By.css("input[aria-label='Search the vault']"))).sendKeys('"delete button" from:me');
  await wait(async () => (await driver.executeScript("return document.querySelectorAll('li.hit').length")) === 3, 'vault search hits');
  await axeClean('vault search tab');

  await (await driver.findElement(By.css('li.hit button.danger-action'))).click();
  await wait(async () => (await vaultCount()) === '2', 'deleted to 2');
  // The count renders before refreshMeta finishes and the undo record becomes available.
  const undo = By.xpath('//button[normalize-space(.)="Undo (1)"]');
  await wait(async () => (await driver.findElement(undo)).isEnabled(), 'Undo for the deleted chat');
  await (await driver.findElement(undo)).click();
  await wait(async () => (await vaultCount()) === '3', 'undone back to 3');
  ok('Vault delete + Undo work in real Firefox');

  await clickText('button', 'Clear vault');
  await clickText('button', 'Click again to erase everything');
  await wait(async () => (await vaultCount()) === '0', 'vault cleared');
  await driver.close();

  // API failure -> DOM fallback + completeness alert
  await driver.switchTo().window(popupTab);
  fake.state.apiMode = 'fail';
  await (await driver.findElement(By.css('button[aria-label="Reload chat"]'))).click();
  await wait(async () => /from page/.test(await text()) && /Export may be incomplete/.test(await text()), 'DOM fallback + completeness alert');
  await (await driver.findElement(By.xpath('//button[@role="radio" and normalize-space(.)="Markdown"]'))).click();
  const fb = await download('Download Markdown');
  assert.equal(strip(fb.data.toString('utf8')), strip(domGolden));
  ok('API failure falls back to the page and surfaces the completeness warning');
} finally {
  await driver.quit().catch(() => {});
  await fake.close();
}
