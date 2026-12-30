# Testing

Four layers, from fast to realistic. Each one exists because the layer below it cannot catch a class of bug.

| Layer | Command | What it proves | Runs where |
| --- | --- | --- | --- |
| Static | `pnpm lint` (oxlint, warnings are errors) and `pnpm typecheck` (strict, no unused code) | Correctness rules, React hook rules, unused code | anywhere |
| Unit | `pnpm test` (240 tests: 206 shared, 34 extension) | Parsers, API reader, artifact folding, every exporter incl. Obsidian/Notion/RAG chunking, bulk runner (retries, cancel), ZIP packaging, vault on IndexedDB, search, limit parsers, state, message validation, Contract Guard, YAML/filename safety, merged-manifest permission locks, popup WCAG AA contrast across active light & dark palettes, and popup section order / `.toast.visible` / offline Vault export (`popup-layout.test.tsx`) | anywhere |
| Shimmed browser | `pnpm test:e2e` (21 steps) | The built popup, content script and interceptor together, plus accessibility (axe-core, light and dark) and the bookmarklet links. Only the `browser.*` messaging layer is faked | any Chromium via Playwright |
| **Real Chromium** | `pnpm test:real` (29 steps) | The unmodified `dist/chromium` loaded as a real extension: manifest, injection into both JS worlds, real messaging and storage, every limit signal, exports, fallback, **bulk export (Obsidian, RAG, Notion, failures, split ZIPs), vault save/search/sync/delete, sandboxed preview, no false "limit reached" from chat text, accessibility of every page** | Playwright's Chromium (CI) or any non-branded Chromium |
| **Real Firefox** | `pnpm --filter @claude-vault/extension test:real:firefox` (12 steps) | The shipped `.xpi` as a temporary add-on in real Firefox: site access is granted, MAIN-world injection works, messaging, storage, protobuf, fallback, bulk Obsidian ZIP, IndexedDB vault and search | Linux/macOS, needs port 443 |

The two real-browser tests talk to `e2e/fake-claude.mjs`, a local HTTPS server that stands in for claude.ai (page, conversation API,
usage API, SSE and protobuf streams, 429s). The browser is pointed at it with a host-resolver rule, so the extension sees an
ordinary `https://claude.ai/` page. **None of this proves Claude's real responses match the fixtures.** That is what the
**Diagnostics** can help identify differences (see below).

## Running the real-browser tests

Needs `openssl` on PATH (on Windows, Git for Windows ships one in `C:\Program Files\Git\usr\bin`).

```bash
pnpm build
pnpm --filter @claude-vault/extension exec playwright install chromium     # once
pnpm test:real                                                    # real Chromium
# or point at any non-branded Chromium:  CHROME_PATH=/path/to/chrome pnpm test:real
```

Branded Chrome 137+ ignores `--load-extension`; use Playwright's Chromium, Chromium, or ungoogled-chromium.

Firefox (Linux/macOS; the fake server must bind port 443, so run as root or allow low ports):

```bash
# any Firefox + geckodriver, e.g. from conda-forge:  micromamba create -p /tmp/ff -c conda-forge firefox geckodriver
FIREFOX_BIN=/tmp/ff/bin/firefox GECKODRIVER=/tmp/ff/bin/geckodriver FAKE_PORT=443 \
  pnpm --filter @claude-vault/extension test:real:firefox
```

The Firefox test opens the popup with `popup.html?tab=claude`, which pins the popup page to the first claude.ai tab. Useful development URL parameters:
- `popup.html?mode=panel` — preview the responsive Side Panel / Sidebar layout (switches grids to 3 columns below 350 px).
- `popup.html?tab=claude` — pin the popup to the first `claude.ai` tab when opened in a regular tab.
- `vault.html?section=live&format=notion` — open the Vault bulk export tab with **Notion import** pre-selected.
- `vault.html?splitKb=6` — force tiny ZIP parts so splitting can be tested end to end.

## Turning a real breakage into a regression fixture

1. Save the raw API JSON or DOM HTML snapshot locally (never commit raw private chats).
2. Scrub personal content and deterministically remap UUIDs (preserving branch graphs):
   ```bash
   node scripts/sanitize-fixture.mjs raw-chat.json shared/test/fixtures/chat-new.json
   ```
3. Replay every fixture through the parsers, Contract Guard, completeness classifier, and Markdown renderer:
   ```bash
   pnpm fixture:replay
   ```

## Diagnostics on your own machine

Open a Claude chat and select **Diagnostics** in the popup. Contract checks run on every export and add warnings
when the data format changes. Use **Copy diagnostics** or **Copy structure** to collect troubleshooting details.
The popup no longer includes a self-test action.
