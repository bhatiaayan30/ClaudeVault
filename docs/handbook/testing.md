# Testing

Start with static checks and unit tests, then test the built extension in each available browser.

| Layer | Command | What it proves | Runs where |
| --- | --- | --- | --- |
| Static | `pnpm lint` (oxlint, warnings are errors) and `pnpm typecheck` (strict, no unused code) | Correctness rules, React hook rules, unused code | anywhere |
| Unit | `pnpm test` | Parsers, API reader, artifact folding, every exporter incl. Obsidian/Notion/RAG chunking, bulk runner (retries, cancel), ZIP packaging, vault on IndexedDB, search, limit parsers, state, message validation, Contract Guard, YAML/filename safety, merged-manifest permission locks, popup WCAG AA contrast across active light & dark palettes, and popup section order / `.toast.visible` / offline Vault export (`popup-layout.test.tsx`) | anywhere |
| Shimmed browser | `pnpm test:e2e` | The built popup, content script and interceptor together, plus accessibility (axe-core, light and dark) and the bookmarklet links. Only the `browser.*` messaging layer is faked | any Chromium via Playwright |
| **Real Chromium** | `pnpm test:real` | The unmodified `dist/chromium` loaded as a real extension: manifest, injection into both JS worlds, real messaging and storage, every limit signal, exports, fallback, **bulk export (Obsidian, RAG, Notion, failures, split ZIPs), vault save/search/sync/delete, sandboxed preview, no false "limit reached" from chat text, light and dark accessibility checks on the popup, Markdown viewer and both Vault tabs** | Playwright's Chromium (CI) or any non-branded Chromium |
| **Real Edge** | Set `BROWSER_CHANNEL=msedge` and run `pnpm --filter @claude-vault/extension test:real:edge` | The Chromium suite runs against the same unpacked extension in Microsoft Edge | Microsoft Edge with Playwright |
| **Real Firefox** | `pnpm --filter @claude-vault/extension test:real:firefox` | The shipped `.xpi` as a temporary add-on in real Firefox: site access is granted, MAIN-world injection works, messaging, storage, protobuf, fallback, bulk Obsidian ZIP, IndexedDB vault and search | Firefox and geckodriver, needs port 443 |

The real-browser tests talk to `e2e/fake-claude.mjs`, a local HTTPS server that stands in for claude.ai (page, conversation API,
usage API, SSE and protobuf streams, 429s). The browser is pointed at it with a host-resolver rule, so the extension sees an
ordinary `https://claude.ai/` page. **None of this proves Claude's real responses match the fixtures.** Use
**Diagnostics** to identify differences (see below).

## Release documents

Run `pnpm release:build` followed by `pnpm release:check`. The read-only check verifies the current documentation and changelog, the source tree, the PDF against freshly rendered notes, both checksum lists, archive sizes, and the manifests in the ZIPs, XPI and unpacked builds. It also checks local historical packages and their recorded hashes. Open the PDF to review the layout.

Use `pnpm release:check -- --all` to require every archived version. A fresh checkout normally has only the current build. Release tests simulate a bump, rejected overwrites, malformed records and rollback in temporary directories.

The checker also compares the generated index, comparison PDFs and their checksums with the changelog and package history. Open **About Claude Vault** below Settings, verify the version against the installed manifest, open the bundled license and switch changelog versions. Repeat in the side panel, in dark mode and off claude.ai.

## Firefox package checks

After `pnpm build`, run `npx --yes web-ext@10.10.0 lint --source-dir extension/dist/firefox --warnings-as-errors`. Both CI and tagged builds require zero warnings.

The Firefox build uses `extension/scripts/firefox-dependencies.mjs` to reject React raw HTML props, use native `bind` and `globalThis`, and remove an unused evaluator reference. It checks the expected dependency paths and replacement counts. After dependency updates, review any mismatches against the new sources and rerun the Firefox suite, including PDF download and preview.

## Running the real-browser tests

Run `pnpm build` first. Browser suites consume this build directly. Chromium and Edge test partial-copy preservation, saved and unsaved ZIP recovery, and a simulated storage failure during batch import.

Needs `openssl` on PATH (on Windows, Git for Windows ships one in `C:\Program Files\Git\usr\bin`).

```bash
pnpm build
pnpm --filter @claude-vault/extension exec playwright install chromium     # once
pnpm test:real                                                    # real Chromium
# or point at any non-branded Chromium:  CHROME_PATH=/path/to/chrome pnpm test:real
```

Branded Chrome 137+ ignores `--load-extension`; use Playwright's Chromium, Chromium, or ungoogled-chromium.

Firefox (Linux/macOS example, the fake server must bind port 443, so run as root or allow low ports):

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
