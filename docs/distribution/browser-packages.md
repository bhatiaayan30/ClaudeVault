# Browser Extension Packages — v0.3.0 (`releases/v0.3.0/`)

Ready-to-use Manifest V3 packages built directly from the **ClaudeVault** source code (`extension/scripts/build.mjs`). Every archive places `manifest.json` directly at the ZIP root. Generated archives under `releases/` and `extension/dist/release/` are ignored by Git and published to [GitHub Releases](https://github.com/bhatiaayan30/ClaudeVault/releases) on `v*` tags.

## Current Release: v0.3.0

| File | Browser Family | How to Use |
| --- | --- | --- |
| `claude-vault-0.3.0-chromium-edge.zip` | **Chromium** (Chrome, Brave, Edge, Opera, Vivaldi, Arc) | Unzip into a permanent folder and use **Load unpacked** on the browser's extensions page. |
| `claude-vault-0.3.0-firefox.zip` | **Firefox** | Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** and select this `.zip` (permanent installs require Mozilla AMO signing; see [Installation guide](../handbook/installation.md)) |
| `claude-vault-0.3.0-safari.zip` | **Safari** | Unzip on macOS and run `xcrun safari-web-extension-converter <folder>` in Xcode |
| `claude-vault-0.3.0-orion.zip` | **Orion** | Open **Tools > Extensions > Install from File...** and select this `.zip` directly |

Release archive checksums are listed in `extension/dist/release/SHA256SUMS.txt`.

## Major Features in v0.3.0

### New in v0.3.0
- **Obsidian Monolith v4 icon**: pure auditable SVG with optical `16px`/`32px` tuning, matching monochrome Firefox `theme_icons`, and regenerated PNG/store icons (`16`–`512`).
- **UI/UX & design-system polish pass**: unified `theme.css` (removed duplicated `light.css` and dead tokens), removed the green left accent border from `.chat` cards, added dark-mode card elevation and subtle coral `.spark-dot` brand cue, fixed the invisible popup `.toast.visible` pill (`pointer-events: none`), increased quick-action tap targets to `>= 28px`, standardized radii/weights, replaced `float: right` summary metadata with flex + animated chevrons, and validated active light & dark WCAG AA palettes in `popup-contrast.test.ts`.
- **Primary button hover fix**: eliminated the `.primary` dark/transparent flash on hover and unhover across popup, Vault, and Viewer by pairing opaque `background-color: var(--accent)` with `background-image: var(--btn-primary-bg)`.
- **Open-source structure, security & CI hardening**: root `.oxlintrc.json` and `turbo.json`, `@claude-vault/*` scope, OSS metadata and `.github/` community files, `pnpm version:check`, shared `extension/manifest/webkit.json` with exact permission locks, actual decompressed `byteLength` checks in `shared/src/vault/import.ts`, strategy-driven `ASYNC_BINARY_RENDERERS` export dispatch, split vault/popup/Vault UI modules, `import.meta.url` test paths, and provenance-attested release workflow.

### Carried Forward from v0.2.0
- **Reordered popup & Side Panel** (`popup.html` / `popup.html?mode=panel`):
  1. **Usage limits (`FuelGauge`)** — moved to the very top so 5-hour and weekly quotas are always visible first, even off `claude.ai`.
  2. **Conversation & Export card** — live chat card, loading/error state, or `Open a Claude conversation` off-site (with offline Local vault export when chats are saved).
  3. **Local vault** — directly below the conversation/export card with live saved-chat count, **Save chat** / **Update** / **Saved**, and **Open Vault ↗**.
  4. **Diagnostics** — visible only when a live chat is loaded, above Settings.
  5. **Settings (Preferences)** — kept at the bottom.
- **Format picker**: select a format, then use Download, Preview, or Copy. The **Notion ZIP ↗** shortcut opens the bulk export view.
- **One-click Save to Vault from the popup**: save or update the current live chat straight into IndexedDB from the popup's **Local vault** card (`Save chat` / `Update` / `Saved`).
- **Offline export from Local vault on non-`claude.ai` tabs**: when saved chats exist, the popup surfaces **Latest saved in vault** (**Offline**) with a selector for recent chats, the format picker, **Copy**, and offline **Preview** (`viewer.html?vaultId=<id>`).

### Carried Forward from v0.1.0
- **13 export formats**: 12 single-chat formats (Markdown, local PDF via `pdf-lib`, lazy DOCX, standalone CSP-locked HTML, TXT, RTF, JSON, CSV, Context with token budget, Obsidian, RAG JSONL, LaTeX) + Notion import (bulk ZIP).
- **API-first reader with DOM fallback**, active branch walking, artifact folding, Contract Guard, completeness indicators, and privacy-safe structure dump.
- **Local Vault v2** (`cce-vault` IndexedDB): persistent inverted search index, query language, import/restore, Undo deletion, resumable bulk ZIP exports, retry/`Retry-After`, circuit breaker, and automatic ZIP splitting.
- **6-source Usage limit gauge**: `/usage` endpoint, SSE `message_limit`, Connect/protobuf `StreamTimeline`, rate-limit headers/429, DOM banner watcher (excluding message content), and local send-timestamp estimate.
- **Cross-browser MV3**: Chrome/Edge `side_panel`, Firefox `sidebar_action` + `theme_icons` + permanent UUID `gecko.id`, Safari/Orion `injector.js` bridge (no `world: "MAIN"`).
- **Privacy-first**: zero external servers, zero telemetry, unminified JS (`minify: false`), opt-in same-origin attachment bundling (10 MB/file, 50 MB/ZIP).

## Updating Future Versions

1. Bump `"version"` in root `package.json`, `extension/package.json`, `shared/package.json`, and `standalone/package.json`.
2. Rebuild and sync all four top-level archives:

```bash
pnpm release:build     # or: pnpm build / node extension/scripts/build.mjs
```

A full build writes `releases/v<version>/claude-vault-<version>-{chromium-edge,firefox,safari,orion}.zip` and updates `extension/dist/release/` and `SHA256SUMS.txt`. Chrome, Brave and Edge share the Chromium package. The `edge` build command remains an alias for `chromium`.

## Version History (`releases/vX.Y.Z/`)

Every version gets its own separate directory under `releases/vX.Y.Z/` (kept locally and ignored by Git; published builds live on [GitHub Releases](https://github.com/bhatiaayan30/ClaudeVault/releases)). Previous version directories are preserved and never overwritten. See [CHANGELOG.md](../../CHANGELOG.md) for feature details.

| Version | Local folder | Status / Source | Archives & SHA-256 |
| --- | --- | --- | --- |
| `0.3.0` | `releases/v0.3.0/` | Current workspace build (Obsidian Monolith v4 icon, clean `.chat` card, unified `theme.css` + UI/UX polish pass, `.primary` hover-flash fix, Batches A–C OSS/CI/security/architecture upgrades; untagged) | `chromium-edge.zip` (`1,343,781` B, `12a5c20d5c922ff3bd25110ed56af2f80fd14bdb6d1828f9a9bac3fd8b943ada`) · `firefox.zip` (`1,343,930` B, `ad38bcaf1ad0792c56a798652902449593a4e0ccc8e40a7a3b5376e198849208`) · `safari.zip` (`1,344,306` B, `836f8628d73d9ee82706d07368b08c4510e4192d1cff46916a55dfd06f750b8f`) · `orion.zip` (`1,344,306` B, `836f8628d73d9ee82706d07368b08c4510e4192d1cff46916a55dfd06f750b8f`) |
| `0.2.0` | `releases/v0.2.0/` | Previous local build snapshot (preserved prior to `0.3.0` promotion; untagged) | `chromium-edge.zip` (`1,343,781` B, `be0b5a24853df6f5e5d20ecc9acce3e58c40e03b9d0f38d529ae47048bd5e99f`) · `firefox.zip` (`1,343,931` B, `06ca030a6c3e7e43dc0c8d41eb9be83143531556bc2e11e9f1f87515d00377ed`) · `safari.zip` (`1,344,306` B, `2304c140a1cbcb9e475f8e766a652c4843c16517d1f649fe55985f2268c9b687`) · `orion.zip` (`1,344,306` B, `2304c140a1cbcb9e475f8e766a652c4843c16517d1f649fe55985f2268c9b687`) |
| `0.1.0` | `releases/v0.1.0/` | Historical snapshot built from commit `411350e` (*Claude Chat Exporter* + Safari/Orion MV3 `injector.js`) | `chromium.zip` (`392,055` B, `8032eb18829ac9c82d98612828fe29dbfdbf51f2c13deab64178bca305fb2d72`) · `firefox.zip` (`392,142` B, `fadc085fbcbba84f7e694e6c811078ace7f862e4b98ba161d9e33b462bbe4ea2`) · `safari.zip` (`392,609` B, `9cd941e5e21e3dad0e76eaeb2bc40e20d670287c20381722abeda951bab2943d`) · `orion.zip` (`392,609` B, `9cd941e5e21e3dad0e76eaeb2bc40e20d670287c20381722abeda951bab2943d`) |

## Notes

- **Chrome, Brave, Edge, Opera, Vivaldi, Arc** use `chromium-edge.zip`. Side-panel availability depends on the browser.
- **LibreWolf, Waterfox, Zen, Floorp, Tor Browser** are Gecko-based — use `firefox.zip`.
- **Safari & Orion** omit `world: "MAIN"` and browser-specific panel keys, loading `interceptor.js` via `injector.js` + `web_accessible_resources` (scoped to `https://claude.ai/*`). If `claude.ai`'s CSP blocks injected script tags, live stream interception is skipped while exports, Vault, bulk ZIP, and `/usage` polling continue normally.
- See [Installation guide](../handbook/installation.md) for full setup and troubleshooting details.
