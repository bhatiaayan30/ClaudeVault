# Changelog

All notable changes to Claude Vault are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [4.0.0] - 2026-12-31

The four local releases now use v1.0.0 through v4.0.0 in chronological order. The earlier browser packages retain their original code and assets.

### Added

- **Save a partial copy.** When Claude shows only part of a chat, use **Save copy** to keep the visible messages under a new ID. The original Vault record stays intact.
- **Restart an unsaved export.** If you close the Vault during a ZIP export with saving off, **Restart all** fetches the full selection again. Chat contents stay in memory during the export.
- **Retry an interrupted import.** The Vault shows how many chats it saved before an error. Once space is available, retry just the remaining chats.

### Changed

- **Resume saved exports.** With Vault saving enabled, **Resume** combines chats saved before the interruption with newly fetched chats. If ZIP creation fails, the job stays available.
- **Control usage tracking separately.** Turn off account usage requests and keep the cache timer running. In this mode, the timer records the last send time for each chat without reading usage percentages.
- **Read the changelog offline.** Open About Claude Vault below Settings to see the installed version, release date and license. Choose an earlier version to read its changes.
- **Prepare and compare releases.** One command updates versions, badges, the release index and comparison PDFs. Builds verify packages and checksums and protect older and tagged archives.

### Fixed

- **Incomplete bulk captures.** Bulk exports flag incomplete chats and mismatched IDs. Open the affected chat to retry or save a separate partial copy.
- **Lost or duplicated progress.** The Vault saves each chat and its progress together. A failed write stops the job. Cancelling during a retry delay prevents another fetch.
- **Conflicting files and imports.** ZIP exports reserve index and manifest names. JSON and ZIP imports validate messages, recalculate token estimates and keep the newest dated copy of each ID.
- **Leftover Vault data.** Clear Vault removes chats, search indexes and unfinished jobs before reporting success. It leaves preferences and downloaded files in place.
- **Stale usage readings.** When a send time and usage percentage arrive together, Firefox saves both in one write. The gauge keeps the current value and counts the send once.
- **Firefox compatibility.** Firefox 142 or later is required. The package still declares no data collection. Removing unused React and PDF code resolved all seven Firefox lint warnings.
- **Browser checks and accessibility.** The import field now has an accessible label. Tests cover Windows extension loading, ZIP recovery, usage settings and light and dark previews.

## [3.0.0]

The changes below follow source commit `7f532e2`. The preserved v2.0.0 ZIPs already contain the same code and assets as v3.0.0. Only the version in each browser manifest differs.

### Added

- Open-source metadata (`description`, `license`, `repository`, `homepage`, `bugs`) in root `package.json`.
- Community health files and automation under `.github/`: `SECURITY.md`, `CODE_OF_CONDUCT.md`, `ISSUE_TEMPLATE/`, `pull_request_template.md`, and `dependabot.yml`.
- Persistent project memory in `AGENTS.md`, `docs/handbook/agent-setup.md`, and `CHANGELOG.md`, plus permanent version-history tracking in `docs/distribution/browser-packages.md`.
- `scripts/check-versions.mjs` (`pnpm version:check`, with optional `--tag vX.Y.Z`).
- Shared `extension/manifest/webkit.json` layer for Safari and Orion, plus exact least-privilege permission lock tests in `extension/test/manifests.test.ts`.
- Actual decompressed `byteLength` verification in `shared/src/vault/import.ts`.
- Build provenance attestations, `.nvmrc` pinning, pnpm caching, concurrency limits, and tag-vs-version validation in `.github/workflows/ci.yml` and `release.yml`.

### Changed

- Moved `.oxlintrc.json` and `turbo.json` to the repository root for editor and CLI auto-discovery while keeping shared TypeScript settings in `config/typescript/base.json`.
- Renamed internal workspace packages from `@cce/*` to `@claude-vault/*`.
- Excluded generated browser archives (`releases/` and `extension/dist/release/`) from Git in favor of GitHub Releases artifacts, and standardized local Chromium package naming on `claude-vault-<version>-chromium-edge.zip`.
- Redesigned the extension icon as **Obsidian Monolith v4** (pure auditable SVG with optical `16px`/`32px` tuning and matching monochrome Firefox `theme_icons`).
- Removed the green left accent border from `.chat` cards in both light and dark modes.
- Unified `theme.css` (removing the duplicated 344-line `light.css` and dead CSS rules/tokens), added dark-mode card elevation and a subtle coral `.spark-dot` brand cue, fixed the invisible popup `.toast` pill, increased quick-action tap targets to `>= 28px`, standardized radii and font weights, replaced `float: right` summary metadata with flex + animated chevrons, differentiated inactive gauge tracks, and updated `popup-contrast.test.ts` to validate the active light and dark palettes.
- Refactored `extension/src/lib/export.ts` to use strategy-driven `ASYNC_BINARY_RENDERERS` dispatch; split `shared/src/vault/idb.ts` (`types.ts`, `utils.ts`, `idb.ts`), `extension/src/popup/App.tsx` (`useOfflineVault.ts`, `VaultCard.tsx`), and `extension/src/popup/VaultApp.tsx` (`vaultExport.ts`, `VaultJobsBanner.tsx`, `ImportPreview.tsx`, `LiveTab.tsx`).
- Converted test fixture/asset paths in `shared/test/helpers.ts`, `extension/test/manifests.test.ts`, and `extension/test/popup-contrast.test.ts` from `process.cwd()` to `import.meta.url`.

### Fixed

- Fixed the stale `Preview` button selector in `extension/e2e/smoke.mjs` line 183.
- Fixed the React controlled-to-uncontrolled warning in `extension/test/popup-layout.test.tsx` by supplying `cacheTimer` and `cacheWindowMinutes` defaults.
- Fixed the permanently hidden popup toast (`.toast.visible` toggle) and `pointer-events: none` floating pill behavior.
- Fixed the `.primary` button dark/transparent flash on hover and unhover across popup, Vault, and Viewer by setting opaque `background-color: var(--accent)` beside `background-image: var(--btn-primary-bg)`.

## [2.0.0]

### Added

- Reordered popup and Side Panel layout placing Usage limits (`FuelGauge`) first, followed by Conversation & Export, Local vault, Diagnostics, and Settings.
- Added the **Notion ZIP** shortcut to bulk export.
- Added one-click **Save chat** / **Update** / **Saved** in the popup's Local vault card.
- Added offline export from the Local vault on non-`claude.ai` tabs with recent-chat switching and offline preview (`viewer.html?vaultId=<id>`).
- The archived build also includes RTF and LaTeX export, JSON and ZIP import previews, and a ten-second Undo window for deleted chats.

### Changed

- The extension appears as **Claude Vault**. Chrome, Brave and Edge share the `chromium-edge.zip` package with side-panel support. Firefox has a sidebar and toolbar icons for both themes.
- PDF downloads now use a local renderer with selectable text. The original print dialog is no longer required.

## [1.0.0]

### Added

- **Claude Chat Exporter** offered ten single-chat formats (Markdown, Context, Obsidian, RAG JSONL, JSON, HTML, PDF through the browser print dialog, DOCX, TXT and CSV). Notion import was available as a bulk ZIP.
- The reader followed the active branch and kept the final revision of each artifact. Diagnostics showed warnings when the reader fell back to the visible page. Contract Guard checked the structure of Claude's responses.
- Local IndexedDB storage supported offline search, preview and export. **Select new & changed** picked chats missing from the Vault or updated since the last save. Large ZIP exports could split into numbered parts.
- Six-source usage limit gauge (`/usage` endpoint, SSE `message_limit`, Connect/protobuf `StreamTimeline`, rate-limit headers/429, DOM banner watcher, and local send-timestamp estimate).
- Source commit `411350e` included Chromium and Firefox manifests, a bookmarklet and a console script. The local archive also includes Safari and Orion packages with a WebKit injector.
