# Claude Vault

Export **claude.ai** conversations in **13 formats**, move a thread to another AI without losing context, archive and search conversations locally in an **IndexedDB vault**, and track your **5-hour** and **weekly** usage limits — all inside your browser.

There is no backend server, no telemetry, no analytics, and nothing uploaded. The extension only communicates with `https://claude.ai` using your existing signed-in session. Production extension bundles are intentionally left **unminified** (`minify: false`) so anyone can audit them.

> **Repository status:** This README describes the current workspace (`package.json` version `0.3.0`, Apache-2.0 license).

---

## Table of Contents

- [Ways to Use It](#ways-to-use-it)
- [Export Formats (13 Total)](#export-formats-13-total)
- [Core Features](#core-features)
  - [Full-Fidelity API Reader & DOM Fallback](#full-fidelity-api-reader--dom-fallback)
  - [Completeness Indicators, Contract Guard & Diagnostics](#completeness-indicators-contract-guard--diagnostics)
  - [Direct Local PDF & DOCX Generation](#direct-local-pdf--docx-generation)
  - [Bulk ZIP Export & Safety Nets](#bulk-zip-export--safety-nets)
  - [Local Vault v2, Search & Import/Restore](#local-vault-v2-search--importrestore)
  - [Usage Limit Gauge](#usage-limit-gauge)
  - [Attachments & Opt-In Image Bundling](#attachments--opt-in-image-bundling)
  - [Extension UI, Side Panel, Preview & Preferences](#extension-ui-side-panel-preview--preferences)
- [Architecture & Data Flow](#architecture--data-flow)
- [Repository Layout](#repository-layout)
- [Privacy & Security](#privacy--security)
- [Browser Support & Release Artifacts](#browser-support--release-artifacts)
- [Development & Commands](#development--commands)
- [Verification Status](#verification-status)
- [Known Limitations & Placeholders](#known-limitations--placeholders)
- [Compared with the Reference Project](#compared-with-the-reference-project)
- [Docs Index & License](#docs-index--license)

---

## Ways to Use It

All three working surfaces share the same pure TypeScript engine (`@claude-vault/shared`):

| Surface | Best For | Formats / Capabilities | Built Artifact |
| --- | --- | --- | --- |
| **Browser Extension (MV3)** | Daily use across Chrome, Edge, Brave, Opera, Vivaldi, Arc, Firefox, Safari (via Xcode), and Orion | All 13 formats, usage gauge, Side Panel / Sidebar, preview viewer, bulk ZIP export, Vault v2, settings | `extension/dist/{chromium,firefox,safari,orion}/` & `extension/dist/release/*` |
| **Bookmarklet** | Zero-install one-click use | Two drag-to-bookmarks-bar links: Markdown export (`.md`) and Copy for AI (`_context.md`) | `standalone/dist/bookmarklet.html` (~179 KB) |
| **Console Script** | One-off use without installing anything | Paste into DevTools on a `claude.ai` chat (Markdown export; clipboard fallback for Context mode) | `standalone/dist/claude-vault.js` (~95 KB readable) / `.min.js` (~59 KB) |

Installation instructions without a web store are in [Installation guide](installation.md).

---

## Export Formats (13 Total)

The single source of truth for all formats is `ALL_FORMATS` in [shared/src/exporters/registry.ts](../../shared/src/exporters/registry.ts). Markdown is the default format.

| Format | Scope | Output | Copyable | How It Is Built | Key Details |
| --- | --- | --- | --- | --- | --- |
| **Markdown** (`md`) | Single + Bulk | `.md` | Yes | Sync (`markdown.ts`) | YAML frontmatter (title, source, conversation ID, model, created/updated/exported timestamps, message count, token estimate, parser version), UTC turn stamps, deterministic filenames |
| **PDF** (`pdf`) | Single + Bulk | `.pdf` | No | Async binary (`extension/src/lib/pdf.ts`, `pdf-document.ts`) | Locally generated via `pdf-lib` + `@pdf-lib/fontkit` with lazy font subsetting (Noto Sans Latin, Latin-Ext, Cyrillic, Greek, Devanagari), clickable URI link annotations, running headers/page numbers, O(1) glyph-width cache |
| **DOCX** (`docx`) | Single + Bulk | `.docx` | No | Async binary lazy-loaded (`docx.ts`) | Headings, styles, tables, blockquotes, hyperlinked runs, Consolas shaded code blocks (preserving line breaks inside list items), ordered list `start` offsets via distinct numbering instances |
| **HTML** (`html`) | Single + Bulk | `.html` | Yes | Sync (`html.ts`) | Standalone light/dark & print-ready page; zero scripts; strict `<meta>` CSP (`default-src 'none'; style-src 'unsafe-inline'; img-src data:`); optional base64 `data:` image embedding |
| **TXT** (`txt`) | Single + Bulk | `.txt` | Yes | Sync (`text.ts`) | AST-rendered plain text transcript with uppercase headings, indented code blocks, lists, and rule separators |
| **RTF** (`rtf`) | Single + Bulk | `.rtf` | Yes | Sync (`rtf.ts`) | RTF 1.x ANSI with signed 16-bit `\uN?` Unicode escapes (incl. surrogate pairs), styled code blocks, tables, lists, and escaped `HYPERLINK` fields |
| **JSON** (`json`) | Single + Bulk | `.json` | Yes | Sync (`json.ts`) | Full `Conversation` schema (`schemaVersion: 1`) for scripts and Vault re-import; optional omission of `exportedAt` for deterministic diffs |
| **CSV** (`csv`) | Single + Bulk | `.csv` | Yes | Sync (`csv.ts`) | One row per message, RFC 4180 quoting, CRLF line endings, UTF-8 BOM (`\uFEFF`) for Excel, formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`) |
| **Context** (`context`) | Single + Bulk | `_context.md` | Yes | Sync (`context.ts`) | Paste-ready prompt (`### User:` / `### Assistant:`) for ChatGPT, Gemini, or another Claude account; optional handoff instructions and token budget trimming (`Full`, `8k`, `16k`, `32k`, `64k`, `128k`) |
| **Obsidian** (`obsidian`) | Single + Bulk | `_obsidian.md` / ZIP vault | Yes | Sync (`obsidian.ts`, `topics.ts`, `package.ts`) | Properties frontmatter (`aliases`, `created`, `updated`, `tags`), callout banner, heading demotion (`+2`); bulk ZIP adds `Claude Index.md` grouped by month and `## Related` wikilinks (2+ shared deterministic TF-IDF topics via inverted index) |
| **Notion import** (`notion`) | **Bulk-only** | `.zip` | No | Package (`notion.ts`, `package.ts`) | `Claude Conversations/<name>.md` pages without frontmatter + `Claude Conversations.csv` database + `README.txt`. Page names match CSV `Name` values (deduplicated with `-2`, `-3`). *Not yet tested against live Notion.* |
| **RAG** (`rag`) | Single + Bulk | `_rag.jsonl` / `chunks.jsonl` | Yes | Sync (`rag.ts`) | Embedding-ready JSONL: structure-aware chunking (default target 350, max 500, overlap 40 tokens), valid fenced splits for oversized code (incl. surrogate-pair-safe splitting of single huge lines), stable IDs (`<conv>:<msg>:<chunk>`), `embed_text` context prefix |
| **LaTeX** (`tex`) | Single + Bulk | `.tex` | Yes | Sync (`latex.ts`) | Compilable article for Overleaf / TeX Live / MiKTeX; `fontspec` guard for XeLaTeX/LuaLaTeX, `amsmath`, `booktabs`, `tabularx` for wide tables, `enumitem` for list `start`, safe fallback across `verbatim` → `lstlisting` → escaped quote |

---

## Core Features

### Full-Fidelity API Reader & DOM Fallback

- **API-first path** (`shared/src/api/`): Reads `GET /api/organizations/{org}/chat_conversations/{id}?tree=true&rendering_mode=messages&render_all_tools=true` using the signed-in session cookie.
- **Organization ID resolution** (`client.ts`): Uses the `lastActiveOrg` cookie first; if missing or `HttpOnly`, calls `/api/organizations` **once per origin per fetch client** (cached in a `WeakMap` with in-flight request deduplication, invalidated on HTTP 401/403).
- **Active branch walk** (`tree.ts`): Follows `current_leaf_message_uuid` → `parent_message_uuid` back to root with cycle protection, discarding abandoned regenerations/edits. Falls back to sorting by `index` and `created_at` when no usable leaf exists.
- **Artifact folding** (`artifacts.ts`): Processes `create`, `rewrite`, and `update` tool calls in order, using a function replacer in `String.prototype.replace` so `$&`/`$1` inside code stay literal. Each artifact is emitted once in its final state at its last edit position.
- **Content rendering** (`renderer.ts`): Preserves Claude's Markdown verbatim; renders `artifacts`, `create_file`, and `visualize:show_widget` as labeled fenced blocks with dynamically sized fences (`markdown-utils.ts`); skips `web_search`, `bash`, and `tool_result` noise; includes `thinking` blocks only when toggled on; flags `interrupted` / `user_canceled` / `truncated` replies (never treating `stop_sequence` as an interruption).
- **DOM fallback** (`shared/src/parsers/`, `dom-to-markdown.ts`): When the API fails or returns zero messages, falls back to declarative selector specs (`dom-v1` → `dom-heuristic`). Converts assistant HTML to Markdown (headings, nested lists, GFM tables, code language labels, KaTeX `application/x-tex`, artifact cards) while escaping user plain text so raw characters cannot become markup.

### Completeness Indicators, Contract Guard & Diagnostics

- **Completeness classification** (`shared/src/types.ts`): Every export is classified as:
  - `complete` — API succeeded with no loss/drift warnings.
  - `partial` — streaming in progress, failed artifact update, unknown sender, new block types, missing `current_leaf_message_uuid`, empty turns, or direct DOM read.
  - `fallback` — API failed and the visible DOM was scraped instead.
- When completeness is not `complete`, the popup displays a warning badge, an alert banner above Download with explicit reasons, and a **Retry from API** button. On-page floating button and standalone toasts also append `[partial]` / `[page fallback]`.
- **Contract Guard** (`shared/src/contract/validate.ts`): Runs on every API export to flag renamed `chat_messages`, unexpected senders, unknown content block types, missing UUIDs, dangling parent links (while tolerating virtual root parents), and invalid leaf pointers.
- **Diagnostics & privacy-safe structure dump** (`parsers/skeleton.ts`, `contract/shape.ts`): The popup exposes **Copy diagnostics** (masked `<id>` URL, counts, warnings) and **Copy structure** (HTML tags, class names, and `data-testid`/`role`/`data-is-streaming` attributes only — zero message text). *Note: the standalone `SelfTest.tsx` button was removed from the popup UI, though `selfTestApi()` remains in `@claude-vault/shared` for programmatic/unit-test use.*

### Direct Local PDF & DOCX Generation

- **No print dialog required**: PDFs are built client-side in `extension/src/lib/pdf-document.ts` from the shared Markdown AST (`shared/src/md/parse.ts`) using `pdf-lib` and `@pdf-lib/fontkit` (bundled with `regenerator-runtime`, which `@pdf-lib/fontkit` requires at runtime).
- **Script-aware lazy font loading**: Five Noto Sans WOFF subsets (~178 KB total) are bundled locally; only subsets matching characters in the conversation are fetched, cached, and subset-embedded.
- **Performance**: Uses an ASCII fast-path array and `Map` cache for `widthOfTextAtSize(ch, 1)` to avoid repeated font scans during line wrapping.
- **DOCX**: Dynamically imported (`@claude-vault/shared/docx`) only when DOCX is selected, keeping initial popup load lighter.

### Bulk ZIP Export & Safety Nets

Implemented in `shared/src/bulk/` and `extension/src/popup/VaultApp.tsx` (full extension tab, because browser popups close on blur):

- **Conversation list & filtering**: Fetches `/api/organizations/{org}/chat_conversations` with `limit`/`offset` pagination (falls back to unpaged endpoint if rejected, stops on duplicate pages). Filters by title, model, updated date range; supports **Select all shown** and **Select new & changed**.
- **Polite sequential runner** (`runner.ts`): Fetches one conversation at a time with configurable pause (`300`, `600`, `1000`, `2000` ms; default `600` ms).
- **Retries & `Retry-After`**: Retries network errors, HTTP `429`, and `5xx` (default 3 retries, exponential backoff base 2 s). Parses numeric-second and HTTP-date `Retry-After` headers onto `ApiError.retryAfterMs`, waiting `min(max(backoff, retryAfter), 120s)`. Never retries hard `4xx` errors (e.g., `404` deleted chats).
- **Circuit breaker**: Stops early after **5 consecutive failures** (e.g., closed tab, signed out, rate-limit storm) instead of grinding through the remaining list.
- **Cancellation & reload guard**: `AbortController` cancels cleanly between requests and wakes `sleepAbortable()` immediately; `beforeunload` warns if you try to close the tab mid-run.
- **Incremental checkpointing & resumable jobs**: Each completed/failed item is immediately persisted to IndexedDB (`jobs` store) via `onItemComplete`. Reloading Vault surfaces unfinished jobs with **Resume**, **Retry failed**, **Export completed**, and **Dismiss**.
- **Deterministic & split ZIPs** (`package.ts`): Built via `fflate` with fixed mtime (`2026-01-01T00:00:00Z`) and sorted paths so identical inputs produce byte-identical ZIPs. Large exports split automatically above `25`, `100`, or `250 MB` estimated thresholds (`...-part-1-of-N.zip`; `?splitKb=6` dev query param forces small splits for testing). Progress reports both `rendering` and `zipping` phases.

### Local Vault v2, Search & Import/Restore

Implemented in `shared/src/vault/` using IndexedDB (`cce-vault`, schema version `2`):

- **5 object stores**:
  - `meta` — lightweight headers (`id`, `title`, `model`, `createdAt`, `updatedAt`, `savedAt`, `syncMarker`, `messageCount`, `tokenEstimate`) with an `updatedAt` index.
  - `convs` — full `Conversation` payloads.
  - `searchMeta` — compact headers + `hasCode`/`hasArtifact` flags + stored token lists for clean delta removal on update/delete.
  - `searchIndex` — persistent inverted index (`token -> id[]`, Unicode word tokens of length 2–48, capped at 1,200 tokens per doc).
  - `jobs` — unfinished bulk export checkpoints.
- **Batch operations & upgrade hygiene**: `putMany`, `getMany`, `deleteMany`, `onversionchange` (closes cleanly), `onblocked` (clear error if another tab holds an older version), and `ensureIndex()` to backfill v1 records. Page-read chats without UUIDs get collision-resistant IDs (`local-<slug>-<fnv1a8>`).
- **Offline search & query language** (`search.ts`, `queryVault()`):
  - Full-text terms (all required), `"exact phrase"`, `model:<substring>`, `from:me|claude`, `after:YYYY-MM-DD`, `before:YYYY-MM-DD`, `in:title`, `has:code`, `has:artifact`.
  - Metadata-only browsing and `in:title` queries never load message bodies. Text searches narrow candidates via `searchIndex` postings (keeping saturated 1,200-token docs eligible so late words are never missed), then verify exact phrases/snippets in batches of 50.
  - Sort by `Newest`, `Oldest`, `Title`, or `Most messages`; filter by model; paginate with **Show more** (25 results/page).
- **Sync only what changed**: Compares list `updated_at` against the saved `syncMarker` with 1-second tolerance (`sameInstant()`).
- **Safe deletion with Undo**: Single or multi-delete snapshots records into an in-memory **10-second Undo** buffer (`putMany` restores original `savedAt` and `syncMarker`). Multi-delete of 10+ records requires two clicks; **Clear vault** requires two clicks.
- **Import & restore** (`import.ts`): Local `.json` (native `schemaVersion: 1` or single Anthropic conversation), native `.zip` (ignoring `manifest.json`), or Anthropic's official `conversations.json` array. Dry-run preview shows `new`, `newer`, `older/same`, and `invalid` counts with `Keep newer`, `Skip existing`, or `Overwrite all`. Enforces path-traversal rejection and zip limits (10,000 entries, 25 MB/entry, 250 MB total uncompressed).
- **Offline viewing & export**: Export selected vault items with no `claude.ai` tab open, preview inline inside `<iframe sandbox="">`, or open `viewer.html?vaultId=<id>` to switch formats, copy, download, or print offline.
- **Persistent storage request**: Calls `navigator.storage.persist()` (fire-and-forget so Firefox permission prompts never block exports) and displays disk usage from `navigator.storage.estimate()`.

### Usage Limit Gauge

Implemented in `shared/src/limits/`, `extension/src/page/interceptor.ts`, `extension/src/lib/bridge.ts`, and `extension/src/popup/FuelGauge.tsx`.

Percentages are never guessed. Six signal sources are supported (rank order shown in `SOURCE_RANK`):

1. **Usage endpoint** (`rank 4`, `signals.ts`): `GET /api/organizations/{org}/usage` (`five_hour` / `seven_day`, 0–100 scale + ISO reset time). Returns nulls on Free plans.
2. **Classic SSE stream** (`rank 3`, `signals.ts`): Incremental `SseLimitScanner` reads `message_limit` events split across arbitrary chunks (8 MB stream cap, 1 MB line cap).
3. **Connect / protobuf stream** (`rank 3`, `connect.ts`): Schema-free `ConnectLimitScanner` reads `.../ConversationService/StreamTimeline` (`application/connect+proto`) 5-byte framed payloads. Skips compressed reply frames (`0x01`) and end-of-stream frames (`0x02`), deduplicates replays via FNV-1a hash, finds `"5h"` / `"7d"` messages, extracts the first plausible double in `0..1.5` (missing double = 0% due to proto3 omission) and near-term Unix varint timestamp.
4. **Rate-limit headers & HTTP 429** (`rank 2`, `signals.ts`): Parses `anthropic-ratelimit-unified-{5h,7d}-{utilization,reset,status}` on fetch and XHR responses, plus JSON-in-string 429 error bodies (ignoring bare burst-rate 429s). `Retry-After` fills missing reset times on `exceeded` readings.
5. **DOM banner fallback** (`rank 1`, `banner.ts`, `content/index.ts`): Throttled `MutationObserver` (400 ms cooldown + `requestAnimationFrame`) inspects English limit banners (`[role="alert"]`, dialogs, `[data-testid*="limit"]`). Elements inside or containing `MESSAGE_SELECTOR` (chat bubbles, `pre`, `code`, inputs) are ignored so conversations about limits cannot trigger false positives. Banners without a reset time fade after 30 minutes (`SOFT_BANNER_MS`) and never downgrade higher-trust source provenance unless severity rises.
6. **Local send estimate** (`state.ts`): Tracks only send timestamps in this browser (retained 8 days, max 2,000 entries) to estimate the 5-hour session reset and local message count when Claude provides no percentages.

State rules: 60-second reset jitter tolerance (avoids spurious "new windows"), ignores older readings, ignores out-of-order utilization drops within 2 minutes, never claims `0%` after a window expires without a fresh reading (`idle` / `estimate` state), and synchronizes read-modify-write via Web Locks (`navigator.locks`) plus an in-tab promise queue.

### Attachments & Opt-In Image Bundling

- **Default behavior (off)**: Text attachments with `extracted_content` are inlined as fenced blocks; other attachments/files appear as labeled italic placeholders (`*[Image: mock.png]*`, `*[File: notes.pdf · application/pdf]*`).
- **Opt-in toggle (`Include images & files`)**: When enabled in Settings, `CCE_FETCH_ASSET` fetches validated same-origin `https://claude.ai/*` URLs (rejecting cross-origin URLs, insecure schemes, off-origin redirects, and disallowed MIME types). Enforces **10 MB per file** and **50 MB per export** caps.
  - Single HTML exports embed fetched images as base64 `data:` URIs.
  - Bulk ZIP exports write fetched assets safely under `attachments/<convSlug>/<safeName>` (stripping `..` and control characters) and log `inline` / `bundled` / `unavailable` status in `manifest.json`.

### Extension UI, Side Panel, Preview & Preferences

- **Popup / Side Panel / Sidebar section order** (top to bottom under the header):
  1. **Usage limits (`FuelGauge`)** — always visible first, even when not on a `claude.ai` chat.
  2. **Conversation & Export card** — loading/error notice, `Current conversation` + `Export conversation` on a `claude.ai` chat, or `Open a Claude conversation` on non-`claude.ai` tabs (plus `Latest saved in vault` / `Offline` quick-export card with a recent-chat switcher for up to 15 chats when the Local vault is non-empty).
  3. **Local vault** — directly below the conversation/export card with live saved count, one-click **Save chat** / **Update** / **Saved** (when on a live chat), and **Open Vault ↗**.
  4. **Diagnostics** — visible only when a live conversation is loaded, above Settings.
  5. **Settings (Preferences)** — always at the bottom.
- **Format picker + Notion shortcut**: Keyboard-navigable 12-format `FormatPicker` radio group (`Markdown`, `PDF`, `DOCX`, `HTML`, `TXT`, `RTF`, `JSON`, `CSV`, `Context`, `Obsidian`, `RAG`, `LaTeX`, each with a description tooltip) paired with **Download `<Format>`**, **Preview**, and **Copy**. **Notion ZIP ↗** sits in the quick-actions row alongside **Copy for context** and **Budget…**, opening `vault.html?section=live&format=notion` with Notion import pre-selected.
- **Popup / Side Panel / Sidebar host**: Shared `popup.html` serves as the toolbar popup (396 px), Chrome/Edge `side_panel` (`popup.html?mode=panel`, 3-column grid below 350 px), and Firefox `sidebar_action`. Supports `?tab=claude` to pin to the first `claude.ai` tab for debugging/tests.
- **Format Viewer** (`viewer.html` / `viewer.tsx`): Opens exports in a new tab with format switching, Copy, Download, Print/Save PDF, inline PDF viewer (native iframe), sandboxed HTML/DOCX reading preview (`sandbox=""`), and HTML source toggle. Receives live conversations via `browser.storage.session` handoff (zero duplicate API call, 60 s expiry, cleaned on read) or reads offline via `?vaultId=<id>` (including from the popup's offline Vault export card).
- **On-page quick export button**: Optional shadow-DOM **Export MD** floating button shown only on `/chat/<uuid>` routes (SPA route checks via `popstate`, `hashchange`, and 1 s polling). Toasts use isolated shadow DOM.
- **9 persisted settings** (`extension/src/lib/protocol.ts`): Default format, Appearance (`system` / `light` / `dark`), Filename template (`{date}`, `{time}`, `{title}`, `{model}`, `{id}`, `{messages}` + live preview), Context token budget (`Full`, `8k`–`128k`), Context handoff instructions, Usage tracking kill switch, Quick export button, Include thinking (auto-reloads chat), and Include images & files (opt-in).
- **Theming & accessibility**: Unified `theme.css` uses standard CSS variables + `prefers-color-scheme` + `[data-theme]` (no `light-dark()`, supporting Chrome 114+/Edge 114+), `prefers-reduced-motion: reduce`, `forced-colors: active`, keyboard-navigable format radio group, WCAG 2.2 AA tap targets (`>= 28px`), fixed floating `.toast.visible` feedback, and automated WCAG AA contrast unit tests directly covering the active light and dark palettes (`--chip-bg`, `--hover-tint`, `--surface-subtle`, `--err`, `--spark`).

---

## Architecture & Data Flow

### How the Three Targets Share Code

```text
@claude-vault/shared  (pure TypeScript, zero extension dependencies)
├── api/          client, conversation, list, tree, artifacts, renderer, types
├── contract/     shape, validate, selftest
├── parsers/      specs (dom-v1, dom-heuristic), parse-conversation, skeleton
├── md/           lightweight Markdown AST parser (no raw HTML execution)
├── exporters/    registry (ALL_FORMATS) + 12 formatters + topics + docx
├── limits/       types, signals, connect (protobuf), banner, state, format
├── bulk/         runner, package (fflate ZIP, split planning, attachments)
├── vault/        idb (v2 + inverted index + jobs), search, import
└── page/         load-conversation, download, toast

       ▲                             ▲
       │                             │
@claude-vault/extension          @claude-vault/standalone
MV3 popup, viewer, vault,      IIFE console script &
content script (ISOLATED),     bookmarklet.html
interceptor (MAIN), pdf-lib
```

### Data Flow: `claude.ai` to Exported File / Vault

```text
[claude.ai page]
  │
  ├── MAIN world (interceptor.ts, document_start)
  │     Wraps fetch & XHR read-only -> SseLimitScanner / ConnectLimitScanner /
  │     parseUsageEndpoint / parseLimitHeaders / parseLimitErrorBody
  │     ── window.postMessage (same origin) ──►
  │
  ├── ISOLATED world (content/index.ts, document_idle or on-demand scripting)
  │     Re-validates bridge events (bridge.ts) -> Web Locks storage.local (cce.limits.v1)
  │     Watches DOM limit banners (throttled MutationObserver, excludes chat text)
  │     Handles RPC messages: CCE_LOAD, CCE_LIST, CCE_FETCH_CONV, CCE_FETCH_USAGE,
  │                           CCE_SKELETON, CCE_FETCH_ASSET
  │       └─► loadConversation(): API JSON -> tree walk -> artifact fold -> render
  │                                 └─► Contract Guard + classifyCompleteness()
  │                                 └─► on API failure: DOM fallback parser
  │     ── browser.tabs.sendMessage ──►
  │
  └── Extension UI (chrome-extension:// / moz-extension://)
        ├── popup.html  ──► renderExport() (sync text / lazy docx / local pdf-lib)
        │                   ──► Blob download, Clipboard copy, or viewer.html (storage.session handoff)
        └── vault.html  ──► runBulk() (sequential, retry, Retry-After, circuit breaker)
                            ──► IndexedDB v2 (cce-vault: meta, convs, searchMeta, searchIndex, jobs)
                            ──► buildPackage() + zipPackage() -> single or split .zip download
```

---

## Repository Layout

```text
ClaudeVault/
├── .github/                  # Workflows, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, templates, dependabot
│   └── workflows/
│       ├── ci.yml            # Lint, typecheck, unit, fixture replay, build, web-ext lint, e2e, real Chrome/Edge/Firefox
│       └── release.yml       # Tag-triggered v* GitHub Release with SHA256SUMS + optional AMO signing
├── config/                   # Shared tooling configuration
│   └── typescript/base.json  # Shared TypeScript settings
├── docs/
│   ├── README.md             # Documentation index
│   ├── handbook/             # Project guide, installation, setup and testing
│   ├── reference/            # API contract, parsers, bulk export and Vault
│   ├── distribution/         # Browser packages and store listings
│   └── policies/             # Privacy policy
├── extension/
│   ├── e2e/                   # fake-claude.mjs, smoke.mjs, real-chromium.mjs, real-firefox.mjs
│   ├── manifest/              # base.json + webkit.json + chromium.json / firefox.json / safari.json / orion.json overrides
│   ├── public/icons/          # icon.svg, theme SVGs, generated 16..128 + light/dark PNGs
│   ├── scripts/               # build.mjs (multi-target Vite + zip), generate-icons.mjs (Playwright rasterizer)
│   ├── src/
│   │   ├── content/index.ts   # ISOLATED-world RPC handler, bridge receiver, banner watcher, FAB
│   │   ├── lib/               # bridge.ts, export.ts, messaging.ts, pdf.ts, pdf-document.ts, protocol.ts, storage.ts
│   │   ├── page/              # interceptor.ts (MAIN-world observer), injector.ts (Safari/Orion loader)
│   │   └── popup/             # App.tsx, VaultCard.tsx, PopupControls.tsx, FuelGauge.tsx, VaultApp.tsx, LiveTab.tsx, VaultJobsBanner.tsx, ImportPreview.tsx, vaultExport.ts, viewer.tsx, hooks, CSS/HTML
│   ├── store-assets/          # icon-300.png (Edge) & icon-512.png (excluded from runtime ZIPs)
│   └── test/                  # 6 Vitest suites (bridge, manifests, pdf, popup-contrast, popup-layout, storage)
├── scripts/
│   ├── check-versions.mjs     # Verifies all workspace package.json versions (and optional Git tag) match
│   ├── sanitize-fixture.mjs   # Scrubs personal text, emails & UUIDs from raw JSON/HTML captures
│   └── replay-fixture.mjs     # Replays fixtures through parsers, Contract Guard, completeness & golden diff
├── shared/
│   ├── src/                   # Core engine (50 TypeScript files across api, bulk, contract, exporters, limits, md, page, parsers, vault)
│   └── test/                  # 14 Vitest suites + fixtures/ (api-conversation.json, chat-v1.html + golden .expected.md)
├── standalone/
│   ├── scripts/build.mjs      # Builds console scripts + drag-and-drop bookmarklet.html
│   └── src/main.ts            # Standalone entrypoint (markdown / context modes)
├── .oxlintrc.json            # Lint rules (auto-discovered by editors and CLI)
├── CHANGELOG.md              # Release history
├── LICENSE                   # Apache License 2.0
├── README.md                 # GitHub landing page
├── package.json              # Turborepo + pnpm 10 workspace root and OSS metadata
├── pnpm-workspace.yaml       # Workspace package discovery
└── turbo.json                # Turborepo task pipeline configuration
```

---

## Configuration files

Shared TypeScript settings live in `config/typescript/base.json` and browser manifests and overrides live in `extension/manifest/`. Each workspace package keeps its own `package.json` and `tsconfig.json` beside its source. Test data lives in `shared/test/fixtures/` and GitHub automation and community files live in `.github/`.

The root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.oxlintrc.json`, and `turbo.json` stay at the root for automatic tool and editor discovery. The root `.editorconfig`, `.gitattributes`, `.gitignore`, and `.nvmrc` also stay in place for their respective tools. Generated release archives (`releases/` and `extension/dist/release/`) are excluded from Git and published via GitHub Releases on `v*` tags.

## Privacy & Security

See [Privacy policy](../policies/privacy.md) for the full policy. Key technical controls verified in code:

- **Zero external network calls**: Only talks to `https://claude.ai` using the user's own session cookies (`credentials: 'include'`). Turborepo telemetry is disabled via `postinstall`.
- **Least-privilege permissions**:
  - `https://claude.ai/*` — read conversation/usage endpoints and run page-world limit watcher.
  - `scripting` — inject `content.js` on demand into `claude.ai` tabs opened before install.
  - `storage` — persist settings and numeric usage readings (`storage.local`) and temporary preview handoffs (`storage.session`).
  - `sidePanel` *(Chromium & Edge only)* — optional docked side panel view.
  - Firefox manifest sets `data_collection_permissions.required: ["none"]`.
- **Trust boundary validation** (`extension/src/lib/bridge.ts`): Because `claude.ai` scripts can post arbitrary `window.postMessage` events, `parseBridgeEvent()` checks origin, source, version, allowlisted enums, finite numbers, and max array length (4), dropping all extra fields.
- **UUID path enforcement** (`content/index.ts`): `CCE_FETCH_CONV` validates `req.id` strictly against a UUID regex before interpolating it into API paths.
- **Injection defenses**:
  - HTML export forbids scripts/external fetches via CSP meta tag and escapes all user content; raw HTML in Markdown is parsed as text.
  - Only `http:`, `https:`, and `mailto:` link schemes survive in `md/parse.ts` and `dom-to-markdown.ts`.
  - Markdown link destinations escape `(`, `)`, spaces, and control characters (`safeMdHref`); Obsidian wikilinks strip `[`, `]`, `|`, `#`, `^`.
  - CSV and Notion CSV neutralize formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
  - RTF hyperlinks escape `\`, `{`, `}`, `"`, and strip `\r`/`\n` to prevent control-group breakout.
  - Filename generation strips path/control characters, caps length, and prefixes Windows reserved names (`CON`, `PRN`, `AUX`, `NUL`, `COM*`, `LPT*`).
  - Asset fetching rejects cross-origin URLs, non-HTTPS, off-origin redirects, and disallowed MIME types; enforces 10 MB/file and 50 MB/ZIP caps.
  - Vault ZIP import rejects `..` / absolute paths and enforces entry-count and decompression size checks.
  - Vault inline previews run in `<iframe sandbox="">`.
- **Unminified extension output**: `minify: false` in `extension/scripts/build.mjs` keeps shipped JS readable for security review.

---

## Browser Support & Release Artifacts

| Browser | Target | Min Version | Panel / Extras | Artifact |
| --- | --- | --- | --- | --- |
| Google Chrome | `chromium` | 114 | `side_panel` | `chromium-unpacked.zip` (wrapper folder) / `chromium-store.zip` (root manifest) |
| Microsoft Edge | `chromium` | 114 | `side_panel` | Same Chromium packages as Chrome |
| Mozilla Firefox | `firefox` | 128 (`world: "MAIN"`) | `sidebar_action` + `theme_icons` | `firefox-unpacked.zip` (wrapper folder) / `firefox.xpi` (root manifest; UUID `gecko.id`, unsigned until AMO-signed) |
| Brave / Opera / Vivaldi / Arc | `chromium` | Chromium 114+ | `side_panel` where supported | `chromium-unpacked.zip` |
| Apple Safari (WebKit) | `safari` | Safari 16.4+ | Clean MV3 + `injector.js` (no `world: "MAIN"`) | `safari-unpacked.zip` (wrapper folder for Xcode `safari-web-extension-converter`) |
| Kagi Orion (WebKit) | `orion` | Orion (macOS / iOS) | Clean MV3 + `injector.js` (no `world: "MAIN"`) | `orion.zip` (`manifest.json` at root for **Install from File...**) |

Measured local build outputs (`extension/dist/release/` and `standalone/dist/`):

| Artifact | Size | Notes |
| --- | --- | --- |
| `extension/dist/{chromium,firefox,safari,orion}/` | ~3.91 MB each (unpacked) | Includes unminified JS (`pdf`, `docx`, popup/vault/viewer bundles) + Noto Sans WOFF fonts (~178 KB) |
| `claude-vault-0.3.0-chromium-unpacked.zip` | ~1,314 KB | Wrapper folder `claude-vault-chromium/` for manual loading in Chrome, Brave and Edge |
| `claude-vault-0.3.0-chromium-store.zip` | ~1,312 KB | `manifest.json` at ZIP root for Chrome Web Store or Edge Add-ons |
| `claude-vault-0.3.0-firefox-unpacked.zip` | ~1,314 KB | Wrapper folder `claude-vault-firefox/` for manual `about:debugging` load |
| `claude-vault-0.3.0-firefox.xpi` | ~1,312 KB | `manifest.json` at ZIP root (permanent UUID `gecko.id`, unsigned until AMO-signed) |
| `claude-vault-0.3.0-safari-unpacked.zip` | ~1,314 KB | Wrapper folder `claude-vault-safari/` for Xcode `safari-web-extension-converter` |
| `claude-vault-0.3.0-orion.zip` | ~1,313 KB | `manifest.json` at ZIP root for direct Orion **Install from File...** |
| `releases/v0.3.0/claude-vault-0.3.0-{chromium-edge,firefox,safari,orion}.zip` | ~1,312–1,313 KB each | Current flat-root packages synced automatically on every build (`pnpm release:build`) |
| `standalone/dist/claude-vault.js` | ~95 KB | Unminified console script |
| `standalone/dist/claude-vault.min.js` | ~59 KB | Minified console script |
| `standalone/dist/bookmarklet.html` | ~179 KB | Self-contained page with 2 drag-to-bar bookmarklet links |

See [docs/store-listing.md](../distribution/store-listing.md) for Chrome Web Store, Edge Add-ons, and Firefox AMO submission checklists.

---

## Development & Commands

Requires **Node.js >= 20** (Node 22 LTS recommended) and **pnpm 10** (`packageManager: pnpm@10.34.9`). On Windows inside OneDrive, keep pnpm's store outside OneDrive (`pnpm config set store-dir C:\.pnpm-store`) to avoid sync lock churn. See [docs/setup.md](setup.md).

```bash
corepack enable && pnpm install

pnpm lint            # oxlint --deny-warnings across shared, extension, standalone
pnpm typecheck       # strict tsc across shared, extension, standalone
pnpm test            # Vitest unit tests (240 tests: 206 shared, 34 extension)
pnpm fixture:replay  # Replay fixtures through parsers, Contract Guard, completeness & golden diffs
pnpm build           # Build standalone + extension (chromium, edge, firefox, safari, orion, release ZIPs + releases/v0.3.0/*.zip + SHA256SUMS.txt)
pnpm release:build  # Rebuild 4 targets and sync the shared Chromium and other browser ZIPs

# Browser automation (requires Playwright Chromium / Edge / Firefox + geckodriver + openssl)
pnpm test:e2e        # Shimmed browser test (popup + content + interceptor + axe-core + bookmarklets)
pnpm test:real       # Unmodified dist/chromium against local HTTPS fake-claude.mjs
pnpm --filter @claude-vault/extension test:real:edge
pnpm --filter @claude-vault/extension test:real:firefox

# Utilities
pnpm fixture:sanitize <input.{json,html}> <output.{json,html}>
node extension/scripts/generate-icons.mjs   # Regenerate PNG toolbar & store icons via Playwright
```

---

## Verification Status

Exact checks run against the **current local workspace** (Node `v26.13.0`, Windows PowerShell):

| Layer | Status | Result |
| --- | --- | --- |
| `oxlint --deny-warnings` | **Verified (ran locally)** | Passed — 0 warnings, 0 errors across 114 files (146 rules) |
| `tsc` (`shared`, `extension`, `standalone`) | **Verified (ran locally)** | Passed — exit code 0 on all three packages |
| `vitest` (`shared`) | **Verified (ran locally)** | Passed — **14/14 test files, 206/206 tests** |
| `vitest` (`extension`) | **Verified (ran locally)** | Passed — **6/6 test files, 34/34 tests** (incl. real light & dark WCAG AA contrast, `.primary` hover-flash lock, manifest permission lock, and `.toast.visible` assertion in `popup-layout.test.tsx`) |
| `scripts/replay-fixture.mjs` | **Verified (ran locally)** | Passed — `api-conversation.json` (7 msgs, `complete`, golden match), `chat-v1.html` (4 msgs, `partial`, golden match) |
| `extension` 4-target build & ZIP sync | **Verified (ran locally)** | v0.3.0 builds `chromium`, `firefox`, `safari`, and `orion`; Chrome, Brave and Edge share the Chromium package. |
| Popup headless Chrome visual + `axe-core` check | **Verified (ran locally)** | Passed — **0 WCAG 2.x A/AA violations** in `light live`, `dark live`, `light offline`, and `dark panel 300px offline`; no horizontal overflow at 300 px |
| `extension/e2e/smoke.mjs` | **Selector fixed** | Line 183 updated from `Open` to `Preview`; requires Playwright Chromium to run end to end |
| `extension/e2e/real-chromium.mjs` | **Documented, not run in this session** | Requires non-branded Chromium / Playwright Chromium + `openssl` |
| `extension/e2e/real-firefox.mjs` | **Documented, not run in this session** | Requires Firefox + `geckodriver` + port 443 |
| Live `claude.ai` API / DOM / `/usage` / banners | **Unverified automatically** | Tests use synthetic fixtures and `fake-claude.mjs`; use Popup **Diagnostics** to confirm on live sessions |
| Live Notion import | **Unverified** | Bundle is tested structurally only |

---

## Known Limitations & Placeholders

- **Live contract risk**: `claude.ai` internal endpoints, protobuf frame layouts, DOM selectors, and English banner phrases are undocumented and can break without notice.
- **Firefox signing**: `extension/manifest/firefox.json` now uses a permanent UUID `gecko.id` (`{722059ce-e9bf-44f4-a6f1-141684fb180f}`), but release `.xpi` files remain unsigned (temporary load only) until signed via Mozilla AMO.
- **PDF rendering limits**: Bundled fonts cover Latin, Latin-Ext, Cyrillic, Greek, and Devanagari in a single regular weight (400). Unsupported characters (emoji, CJK, Arabic, etc.) render as `[U+XXXX]` placeholders, and wide table cells truncate with `…` rather than wrapping.
- **Chromium packaging**: Chrome, Brave and Edge share `extension/manifest/chromium.json` and the same Chromium ZIP. Side-panel availability depends on the browser.
- **Vault ZIP import size guard**: `import.ts` checks both central-directory `originalSize` in the `unzipSync` filter and actual decompressed `byteLength` afterward; switching to streaming `Unzip` would bound peak memory against crafted archives too.
- **Vault index saturation**: Each document stores at most 1,200 index tokens (`MAX_TOKENS_PER_DOC`), so very long chats stay eligible as candidates and trigger body loads during text searches.
- **Planned features**: A CLI for scheduled backups remains a future idea. `shared/src/entitlements.ts` keeps all features free (`freeLicenseProvider`), and the Pro entries remain unimplemented.

---

## Compared with the Reference Project

Inspired by [agarwalvishal/claude-chat-exporter](https://github.com/agarwalvishal/claude-chat-exporter) (MIT) as described in its README. This repository is an independent implementation; no code was copied.

| Capability | Reference | ClaudeVault (This Repo) |
| --- | --- | --- |
| Delivery | Bookmarklet, console script | Extension (Chrome, Edge, Firefox), bookmarklet, console script |
| Data source | Claude API | Claude API first, DOM fallback with completeness alert |
| Active branch, artifact folding, files, widgets | Yes | Yes |
| Formats | Markdown | 13 formats (MD, PDF, DOCX, HTML, TXT, RTF, JSON, CSV, Context, Obsidian, Notion, RAG, LaTeX) |
| Context handoff for another AI | No | Yes (with token budget trimming & handoff toggle) |
| Bulk export & searchable local Vault | No | Yes (IndexedDB v2, inverted index, resumable jobs, import/restore, Undo) |
| 5-hour / weekly usage gauge | No | Yes (6 signal sources + local send estimate fallback) |
| Images / attachments | Text inlined, images embedded, docs linked | Text inlined; opt-in same-origin image/file bundling (10 MB/file, 50 MB/ZIP) |
| Update check notification | Yes | No (deliberately zero external network calls) |

---

## Docs Index & License

- [Installation guide](installation.md) — sideloading instructions for Chromium, Firefox, bookmarklet, and console script
- [Privacy policy](../policies/privacy.md) — data access, storage, permissions, and security details
- [docs/api-contract.md](../reference/api-contract.md) — internal API, SSE, Connect/protobuf, headers, and Contract Guard
- [docs/bulk-and-vault.md](../reference/bulk-and-vault.md) — bulk export, safety nets, Vault search syntax, Obsidian/Notion/RAG
- [docs/parsers.md](../reference/parsers.md) — DOM fallback specs and HTML-to-Markdown conversion rules
- [docs/store-listing.md](../distribution/store-listing.md) — CWS, Edge Add-ons, and AMO submission checklist
- [docs/testing.md](testing.md) — testing layers and fixture workflow
- [docs/setup.md](setup.md) — Windows setup guide

Licensed under the [Apache License 2.0](../../LICENSE). Not affiliated with Anthropic; use only for your own data in accordance with Anthropic's terms.

---

*Articulated by Ayan Bhatia.*
