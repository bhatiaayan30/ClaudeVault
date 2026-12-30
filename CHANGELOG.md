# Changelog

All notable changes to Claude Vault are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.0]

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

## [0.2.0]

### Added

- Reordered popup and Side Panel layout placing Usage limits (`FuelGauge`) first, followed by Conversation & Export, Local vault, Diagnostics, and Settings.
- Added the **Notion ZIP** shortcut to bulk export.
- Added one-click **Save chat** / **Update** / **Saved** in the popup's Local vault card.
- Added offline export from the Local vault on non-`claude.ai` tabs with recent-chat switching and offline preview (`viewer.html?vaultId=<id>`).

### Changed

- Consolidated Chrome, Brave, and Edge into one shared Chromium MV3 package (`chromium`) alongside Firefox, Safari, and Orion targets.

## [0.1.0]

### Added

- Initial release with 13 export formats (Markdown, local PDF, lazy DOCX, standalone HTML, TXT, RTF, JSON, CSV, Context, Obsidian, Notion bulk ZIP, RAG JSONL, and LaTeX).
- API-first reader with active branch walking, artifact folding, Contract Guard, completeness indicators, diagnostics, and DOM fallback parser.
- Local Vault v2 (`cce-vault` IndexedDB) with persistent inverted search index, query syntax, import/restore, Undo deletion, and resumable split bulk ZIP exports.
- Six-source usage limit gauge (`/usage` endpoint, SSE `message_limit`, Connect/protobuf `StreamTimeline`, rate-limit headers/429, DOM banner watcher, and local send-timestamp estimate).
- Cross-browser MV3 manifests for Chromium, Firefox (`sidebar_action`, `theme_icons`, permanent UUID `gecko.id`), Safari, and Orion, plus standalone bookmarklet and console scripts.
