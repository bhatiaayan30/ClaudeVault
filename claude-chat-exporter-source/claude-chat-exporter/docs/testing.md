# Testing

Four layers, from fast to realistic. Each one exists because the layer below it cannot catch a class of bug.

| Layer | Command | What it proves | Runs where |
| --- | --- | --- | --- |
| Static | `pnpm lint` (oxlint, warnings are errors) and `pnpm typecheck` (strict, no unused code) | Correctness rules, React hook rules, unused code | anywhere |
| Unit | `pnpm test` (199 tests) | Parsers, API reader, artifact folding, every exporter incl. Obsidian/Notion/RAG chunking, bulk runner (retries, cancel), ZIP packaging, vault on IndexedDB, search, limit parsers, state, message validation, Contract Guard, YAML/filename safety | anywhere |
| Shimmed browser | `pnpm test:e2e` (21 steps) | The built popup, content script and interceptor together, plus accessibility (axe-core, light and dark) and the bookmarklet links. Only the `browser.*` messaging layer is faked | any Chromium via Playwright |
| **Real Chromium** | `pnpm test:real` (29 steps) | The unmodified `dist/chromium` loaded as a real extension: manifest, injection into both JS worlds, real messaging and storage, every limit signal, exports, self-test, fallback, **bulk export (Obsidian, RAG, Notion, failures, split ZIPs), vault save/search/sync/delete, sandboxed preview, no false "limit reached" from chat text, accessibility of every page** | Playwright's Chromium (CI) or any non-branded Chromium |
| **Real Firefox** | `pnpm --filter @cce/extension test:real:firefox` (12 steps) | The shipped `.xpi` as a temporary add-on in real Firefox: site access is granted, MAIN-world injection works, messaging, storage, protobuf, self-test, fallback, bulk Obsidian ZIP, IndexedDB vault and search | Linux/macOS, needs port 443 |

The two real-browser tests talk to `e2e/fake-claude.mjs`, a local HTTPS server that stands in for claude.ai (page, conversation API,
usage API, SSE and protobuf streams, 429s). The browser is pointed at it with a host-resolver rule, so the extension sees an
ordinary `https://claude.ai/` page. **None of this proves Claude's real responses match the fixtures.** That is what the
in-popup **self-test** is for (see below).

## Running the real-browser tests

Needs `openssl` on PATH (on Windows, Git for Windows ships one in `C:\Program Files\Git\usr\bin`).

```bash
pnpm build
pnpm --filter @cce/extension exec playwright install chromium     # once
pnpm test:real                                                    # real Chromium
# or point at any non-branded Chromium:  CHROME_PATH=/path/to/chrome pnpm test:real
```

Branded Chrome 137+ ignores `--load-extension`; use Playwright's Chromium, Chromium, or ungoogled-chromium.

Firefox (Linux/macOS; the fake server must bind port 443, so run as root or allow low ports):

```bash
# any Firefox + geckodriver, e.g. from conda-forge:  micromamba create -p /tmp/ff -c conda-forge firefox geckodriver
FIREFOX_BIN=/tmp/ff/bin/firefox GECKODRIVER=/tmp/ff/bin/geckodriver FAKE_PORT=443 \
  pnpm --filter @cce/extension test:real:firefox
```

The Firefox test opens the popup with `popup.html?tab=claude`, which pins the popup page to the first claude.ai tab. That parameter
is also handy during development (as is `vault.html?splitKb=6`, which forces tiny ZIP parts so splitting can be tested): open `chrome-extension://<id>/popup.html?tab=claude` in a tab to inspect the popup like a page.

## Self-test (Contract Guard), run it on your own machine

Popup, **Self-test**, **Run self-test**. It checks your live Claude session against what this tool relies on and reports each item as
Pass, Warn, Fail or Skip with a reason:

access to claude.ai granted, organization found, conversation data matches expectations (field names, active branch, block types,
tools), conversation renders, usage endpoint readable, page reader fallback, page-side watcher running, storage works, usage data
received.

**Copy report** gives JSON with the results plus a structure-only fingerprint of Claude's responses (field names and types, never any
text, title, id or file name). Paste it into an issue and a mismatch can be fixed precisely. The same contract checks also run
silently on every export and add a "Claude's data format may have changed" warning to Diagnostics when something drifts.
