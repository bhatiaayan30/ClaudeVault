# Claude Chat Exporter

Export Claude.ai conversations in the format you need, move a conversation to another AI without losing context,
and see how much of your **5-hour** and **weekly** usage is left. Everything runs in your browser: no server of
its own, no telemetry, nothing uploaded.

Three ways to use the same engine:

| Way | Best for | How |
| --- | --- | --- |
| Browser extension (Chromium + Firefox) | Daily use: usage gauge, all formats, one-click export | [INSTALL.md](INSTALL.md) |
| Bookmarklet | Zero install | Open `standalone/dist/bookmarklet.html`, drag a button to the bookmarks bar |
| Console script | One-off, no extension | Paste `standalone/dist/claude-chat-exporter.js` into DevTools on a claude.ai chat |

## What you get

- **Export formats:** Markdown, JSON, HTML (single file, light/dark, print-ready), PDF (via the browser's print
  dialog), DOCX, TXT, CSV.
- **Bulk export and a local vault:** list every conversation, filter, tick, and export many at once to one ZIP, politely (one at a
  time, pauses, retries, cancel, per-item error report). Optionally keep a searchable archive on your device (IndexedDB) with an offline
  query language (`"phrase"`, `model:`, `from:me`, `after:`, `has:code`...), and sync only what changed.
  See [docs/bulk-and-vault.md](docs/bulk-and-vault.md).
- **Obsidian, Notion and RAG exports:** an Obsidian vault with properties, tags and related-note backlinks; a Notion
  Markdown + CSV import bundle; and embedding-ready `chunks.jsonl`.
- **Copy for context:** one paste-ready prompt (`### User:` / `### Assistant:` turns, plus optional handoff
  instructions) for ChatGPT, Gemini or a second Claude account.
- **Usage gauge:** "5-Hour Limit: 33% used (Resets in 1h 12m)" and "Weekly Limit: 24% used", fed by Claude's own limit
  data. See [how it works](#how-the-usage-gauge-works).
- **Full fidelity:** reads Claude's conversation JSON, not the rendered page, so long chats are complete and the
  Markdown is Claude's own. Follows the active branch, renders each artifact once in its final form, includes
  created files and widgets, skips thinking and tool noise, flags interrupted replies.
- **Resilient:** if the API path fails, the export falls back to reading the page and says so in **Diagnostics**.
- **Contract Guard:** a one-click **self-test** in the popup checks your live Claude session against everything this tool
  assumes (pass / warn / fail with reasons) and produces a report that contains structure only, never message text. The same
  checks run silently on every export and warn if Claude's data format drifts.

## How the usage gauge works

Percentages come from Claude, never from guesswork. Sources, in order of trust:

1. The JSON behind Claude's usage settings page (`/api/organizations/{org}/usage`), read when you open the popup or press Refresh.
2. `message_limit` events in reply streams (classic SSE) and limit frames in the newer Connect/protobuf transport.
3. Rate-limit response headers, and HTTP 429 responses that carry limit data (with `Retry-After` for the reset time). Both `fetch` and `XMLHttpRequest` are watched.
4. Limit banners in the page (best effort, English text only).
5. If none of that is available, the popup shows an **estimate of the reset time** from messages sent in this browser, labelled as an estimate, and no percentage.

Only timestamps and numbers are stored (`storage.local`), never conversation text. Turn it off under Settings.
Details and caveats: [docs/api-contract.md](docs/api-contract.md).

## Compared with the reference project

Reference: [agarwalvishal/claude-chat-exporter](https://github.com/agarwalvishal/claude-chat-exporter) (MIT), as described in its README.
This project is an independent implementation of the same idea with more on top; no code was copied.

| | Reference | This project |
| --- | --- | --- |
| Delivery | Bookmarklet, console script | Bookmarklet, console script, **extension (Chromium, Firefox)** |
| Data source | Claude API, no DOM | Claude API first, **DOM fallback with a warning** |
| Active branch, artifacts once at final edit, files, widgets | Yes | Yes |
| Interrupted / truncated notes, per-message timestamps | Yes | Yes |
| Frontmatter | title, source, model, exported | + conversation id, created/updated, message count, token estimate, parser |
| Formats | Markdown | **Markdown, JSON, HTML, PDF, DOCX, TXT, CSV** |
| Paste-into-another-AI export | No | **Yes** (with token estimate and optional trimming) |
| Bulk export, searchable local vault | No | **Yes** (rate-limited, resumable by "only changed") |
| Obsidian / Notion / RAG outputs | Obsidian-ready Markdown | **Obsidian vault with backlinks, Notion bundle, RAG chunks** |
| 5-hour / weekly usage gauge | No | **Yes** |
| Attachments | Text inlined; images embedded; documents linked | Text inlined; others listed with type and size (**images are not embedded yet**) |
| Update notification | Yes (bookmarklet) | No, on purpose: the tool makes no network calls of its own |
| Turn heading level | `#` | `##` (heading offset is an option) |

## Develop

First time on Windows? See [docs/setup.md](docs/setup.md) for install, browser loading and pushing to GitHub.

```bash
corepack enable && pnpm install
pnpm test          # 199 unit tests (parsers, API, limits, exporters, bulk, vault, search, Contract Guard, safety)
pnpm lint          # oxlint, warnings are errors
pnpm typecheck     # strict, incl. no unused code
pnpm build         # turbo: extension/dist/{chromium,firefox,release}, standalone/dist
pnpm test:e2e      # 21-step shimmed browser test, incl. accessibility
pnpm test:real     # 29-step test of the REAL extension in real Chromium (see docs/testing.md)
```

| Path | Purpose |
| --- | --- |
| `shared/` | Pure TypeScript core: API client, tree walk, artifact folding, renderers, exporters, limit parsers, DOM fallback, bulk runner, vault, search |
| `extension/` | MV3 extension: page-world interceptor, content script, React popup and Vault page, manifests, packaging |
| `standalone/` | Bookmarklet and console-script bundles |
| `cli/` | Placeholder for scheduled backups |
| `docs/` | `api-contract.md` (what we rely on and where to patch it), `parsers.md` (DOM fallback) |

Design seams: parsers are versioned data (`shared/src/parsers/specs.ts`); formats are a registry
(`shared/src/exporters/registry.ts`); Free/Pro is one module (`shared/src/entitlements.ts`, currently everything is free and
the Pro entries are placeholders); builds are per-target (`extension/scripts/build.mjs`).

## What is verified, and what only you can verify

Verified automatically (see [docs/testing.md](docs/testing.md)): the real built extension loads and works in **real Chromium 159**
and the shipped `.xpi` in **real Firefox 162** (site access granted, both JS worlds injected, messaging, storage, all limit-signal
paths, exports, fallback), against a local HTTPS stand-in for claude.ai.

Not verifiable without your account: whether the real claude.ai responses match what the stand-in serves. That is a 30-second check:

1. Load the extension ([INSTALL.md](INSTALL.md)), open a real chat, open the popup, **Self-test**, **Run self-test**.
2. Anything not green says exactly what differs. **Copy report** (structure only, no message text) and open an issue.
3. Send a message in Claude and reopen the popup: the gauge should show real percentages.

## Disclaimer

Not affiliated with Anthropic. The tool reads claude.ai's undocumented internal API and page, which can change without notice;
use it for your own data and in line with Anthropic's terms. See [PRIVACY.md](PRIVACY.md).

---

*Articulated by Ayan Bhatia.*
