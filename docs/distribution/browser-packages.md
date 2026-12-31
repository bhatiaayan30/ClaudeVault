# Browser Extension Packages — v4.0.0 (`releases/v4.0.0/`)

Ready-to-use Manifest V3 packages built directly from the **ClaudeVault** source code (`extension/scripts/build.mjs`). Every archive places `manifest.json` directly at the ZIP root. Generated archives under `releases/` and `extension/dist/release/` are ignored by Git and published to [GitHub Releases](https://github.com/bhatiaayan30/ClaudeVault/releases) on `v*` tags.

## Current local build · v4.0.0

| File | Browser Family | How to Use |
| --- | --- | --- |
| `claude-vault-4.0.0-chromium-edge.zip` | **Chromium** (Chrome, Brave, Edge, Opera, Vivaldi, Arc) | Unzip into a permanent folder and use **Load unpacked** on the browser's extensions page. |
| `claude-vault-4.0.0-firefox.zip` | **Firefox 142+** | Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** and select this `.zip` (permanent installs require Mozilla AMO signing; see [Installation guide](../handbook/installation.md)) |
| `claude-vault-4.0.0-safari.zip` | **Safari** | Unzip on macOS and run `xcrun safari-web-extension-converter <folder>` in Xcode |
| `claude-vault-4.0.0-orion.zip` | **Orion** | Open **Tools > Extensions > Install from File...** and select this `.zip` directly |

The same folder includes `structure.md`, a complete inventory of project files, and `claude-vault-4.0.0-release-notes.pdf`, a summary of improvements and fixes. The four ZIPs and both documents have checksums in `releases/v4.0.0/SHA256SUMS.txt`. The separate `extension/dist/release/SHA256SUMS.txt` covers the six store and sideload archives.

## Major Features in v4.0.0

### New in v4.0.0

- **Firefox.** Strict package lint runs in CI and before release. The minimum version is 142, with a single Gecko setting and no change to the permission list.
- **Vault recovery.** Partial captures save as separate copies. Saved bulk jobs resume from committed records, and unsaved ZIP jobs restart the full selection. Archive metadata keeps its reserved filenames.
- **Imports and clearing.** Import previews account for duplicate IDs. Interrupted imports can retry the remaining chats. Clearing the Vault also removes search indexes and bulk checkpoints.
- **Usage preferences.** The cache timer can run independently while usage tracking is off.
- **Release tools.** Preview and prepare a version change, verify both package sets and prevent builds from overwriting older or tagged releases.
- **About and release history.** The popup and side panel include an offline changelog. Full builds generate the release index and comparison PDFs for consecutive versions.

### Carried forward from v3.0.0
- **Obsidian Monolith v4 icon**: pure auditable SVG with optical `16px`/`32px` tuning, matching monochrome Firefox `theme_icons`, and regenerated PNG/store icons (`16`–`512`).
- **UI/UX & design-system polish pass**: unified `theme.css` (removed duplicated `light.css` and dead tokens), removed the green left accent border from `.chat` cards, added dark-mode card elevation and subtle coral `.spark-dot` brand cue, fixed the invisible popup `.toast.visible` pill (`pointer-events: none`), increased quick-action tap targets to `>= 28px`, standardized radii/weights, replaced `float: right` summary metadata with flex + animated chevrons, and validated active light & dark WCAG AA palettes in `popup-contrast.test.ts`.
- **Primary button hover fix**: eliminated the `.primary` dark/transparent flash on hover and unhover across popup, Vault, and Viewer by pairing opaque `background-color: var(--accent)` with `background-image: var(--btn-primary-bg)`.
- **Open-source structure, security & CI hardening**: root `.oxlintrc.json` and `turbo.json`, `@claude-vault/*` scope, OSS metadata and `.github/` community files, `pnpm version:check`, shared `extension/manifest/webkit.json` with exact permission locks, actual decompressed `byteLength` checks in `shared/src/vault/import.ts`, strategy-driven `ASYNC_BINARY_RENDERERS` export dispatch, split vault/popup/Vault UI modules, `import.meta.url` test paths, and provenance-attested release workflow.

### Carried Forward from v2.0.0
- **Reordered popup & Side Panel** (`popup.html` / `popup.html?mode=panel`):
  1. **Usage limits (`FuelGauge`)** — moved to the very top so 5-hour and weekly quotas are always visible first, even off `claude.ai`.
  2. **Conversation & Export card** — live chat card, loading/error state, or `Open a Claude conversation` off-site (with offline Local vault export when chats are saved).
  3. **Local vault** — directly below the conversation/export card with live saved-chat count, **Save chat** / **Update** / **Saved**, and **Open Vault ↗**.
  4. **Diagnostics** — visible only when a live chat is loaded, above Settings.
  5. **Settings (Preferences)** — kept at the bottom.
- **Format picker**: select a format, then use Download, Preview, or Copy. The **Notion ZIP ↗** shortcut opens the bulk export view.
- **One-click Save to Vault from the popup**: save or update the current live chat straight into IndexedDB from the popup's **Local vault** card (`Save chat` / `Update` / `Saved`).
- **Offline export from Local vault on non-`claude.ai` tabs**: when saved chats exist, the popup surfaces **Latest saved in vault** (**Offline**) with a selector for recent chats, the format picker, **Copy**, and offline **Preview** (`viewer.html?vaultId=<id>`).
- **Export and restore.** The archived v2.0.0 build supports 12 single-chat formats, including direct PDF, RTF and LaTeX, plus Notion ZIP. The Vault can preview JSON and ZIP imports and undo a chat deletion for ten seconds.
- **Browser controls.** Supported Chromium browsers can open a side panel. Firefox includes a sidebar and theme-specific toolbar icons.

### Carried Forward from v1.0.0
- **Original formats.** Claude Chat Exporter offered Markdown, Context, Obsidian, RAG JSONL, JSON, HTML, PDF through the browser print dialog, DOCX, TXT and CSV. Notion import used a bulk ZIP.
- **Conversation capture.** The reader followed the active branch and kept the final version of each artifact. Diagnostics reported the data source and any warnings. The self-test checked response structure without including message text.
- **Local archive.** Saved chats supported offline search, preview and export. Bulk jobs could select new or changed chats, retry failed requests and split large ZIPs.
- **6-source Usage limit gauge**: `/usage` endpoint, SSE `message_limit`, Connect/protobuf `StreamTimeline`, rate-limit headers/429, DOM banner watcher (excluding message content), and local send-timestamp estimate.
- **Local packages.** Chromium and Firefox used a popup. The Safari and Orion ZIPs also included `injector.js`. All four manifests restricted host access to `https://claude.ai/*`.

## Updating Future Versions

To refresh the current untagged build, run `pnpm release:build` or `pnpm build`. A full build updates the root and versioned source inventories, release PDF, archive sizes and checksums. Targeted browser builds leave the documents alone. The `edge` command builds the shared Chromium package.

When preparing the next release, follow these steps.

1. Add at least one bullet under `## [Unreleased]` in `CHANGELOG.md`. Use headings such as `### Added` or `### Fixed` and bullets such as `- **Export files.** Choose a download folder.`
2. Preview with `pnpm version:bump patch --dry-run`. Replace `patch` with `minor`, `major` or a higher stable `X.Y.Z`. A preview writes nothing.
3. Run the same command without `--dry-run` to update all four package versions, move the pending notes into a dated section (UTC), refresh the active documentation and build both package sets. The command preserves previous history rows and updates `releases/README.md` if present. Review the generated highlights and the support policy for a new release series.
4. Run `pnpm release:check` and inspect the rendered PDF. On a machine holding the complete archive, `pnpm release:check -- --all` also requires every version listed in the changelog. Use `pnpm release:check -- --tag vX.Y.Z` to check a proposed tag.

The commands run locally and never commit, tag, push or publish. Builds check the four packages, changelog, recorded history, local release folders, store archives and local Git tags. An existing tagged build is protected. A clean checkout can build that tag once. Keep local tags up to date before preparing a release because the tools do not contact GitHub.

### Release index and comparison PDFs

Every full build regenerates `releases/README.md`. It lists the release dates, available downloads, byte counts, SHA-256 hashes, source inventories and release notes. On a fresh checkout, earlier versions use the recorded package history and have no local download links. The README version badge follows the package version. The CI badge links to the GitHub Actions workflow for `main`.

For each consecutive pair, `releases/comparisons/` contains a PDF of package size differences and changelog highlights. The first two comparisons summarize the historical records. Later comparisons use the changelog headings and bullet titles. The comparison PDFs have a separate `SHA256SUMS.txt`, so each version folder still has six checksums. Tagged releases include the comparison PDFs.

After a full build, use `pnpm release:index` to restore the index and comparisons without rebuilding any browser or editing a version folder. The command verifies the result and restores the previous index if verification fails.

Only one build can write releases at a time. It stages all requested browsers first and restores previous files on verification failure. If an interrupted process leaves `extension/dist/.release.lock`, check that the recorded process is no longer building before removing the lock. Run a full build after a targeted build to refresh the complete record.

## Version History (`releases/vX.Y.Z/`)

Every version gets its own separate directory under `releases/vX.Y.Z/` (kept locally and ignored by Git; published builds live on [GitHub Releases](https://github.com/bhatiaayan30/ClaudeVault/releases)). Previous version directories are preserved and never overwritten. See [CHANGELOG.md](../../CHANGELOG.md) for feature details.

| Version | Local folder | Status / Source | Archives & SHA-256 |
| --- | --- | --- | --- |
| `4.0.0` | `releases/v4.0.0/` | Current local build (Vault recovery, imports, usage preferences and packaging fixes, untagged) | `chromium-edge.zip` (`1,354,904` B, `2272597a4687257a8b0dc494fe68dc99d1dd2448e420efad72a1cbc3d8f80ebe`) · `firefox.zip` (`1,355,209` B, `43eb13a2ff31fde0a9f12af6e4975a5a6c1a6d73348a318bc1c48a8d0a54a049`) · `safari.zip` (`1,355,422` B, `efd08ebe3702bfe987d9177542ad881677022550373aee0c9f2a4d6ee7013487`) · `orion.zip` (`1,355,422` B, `efd08ebe3702bfe987d9177542ad881677022550373aee0c9f2a4d6ee7013487`) |
| `3.0.0` | `releases/v3.0.0/` | Preserved local snapshot (Obsidian Monolith v4 icon, clean `.chat` card, unified `theme.css` + UI/UX polish pass, `.primary` hover-flash fix, Batches A–C OSS/CI/security/architecture upgrades; untagged) | `chromium-edge.zip` (`1,343,781` B, `4327466848c4a42177ca793281db153fc86f03d06baa70681d9dec3f7800c2a6`) · `firefox.zip` (`1,343,930` B, `f0498b691b4234139cedd7cd41a6044a759922ac6897d116b3a7745114672734`) · `safari.zip` (`1,344,306` B, `374b89c8289b155b59f53cd2bacff50f047fa544e902e16a48bd093c2c8a3210`) · `orion.zip` (`1,344,306` B, `374b89c8289b155b59f53cd2bacff50f047fa544e902e16a48bd093c2c8a3210`) |
| `2.0.0` | `releases/v2.0.0/` | Previous local build snapshot (preserved prior to `3.0.0` promotion; untagged) | `chromium-edge.zip` (`1,343,781` B, `40512a5f3f426976ab5f7376813e01e9a62d347bac57e8ac3aa5094b693f1dc7`) · `firefox.zip` (`1,343,931` B, `30f0d20cd563085dfba4d78852747a3db166a2367cfc0cd860f1014e0abf085d`) · `safari.zip` (`1,344,306` B, `c483591b5fe29c330502643454e516e7c1c08a6c33077d41cc5aea63574c1c4d`) · `orion.zip` (`1,344,306` B, `c483591b5fe29c330502643454e516e7c1c08a6c33077d41cc5aea63574c1c4d`) |
| `1.0.0` | `releases/v1.0.0/` | Historical snapshot based on commit `411350e` (*Claude Chat Exporter* + Safari/Orion MV3 `injector.js`) | `chromium.zip` (`392,055` B, `19aa06020aec421b867c92691b988c5656ea939ed5dbb1b84aebd15a3bbcef35`) · `firefox.zip` (`392,142` B, `dc89f0ca245ea65d58d88016de66ac68949d57dde22984b07897e6c549e3001a`) · `safari.zip` (`392,609` B, `babd93d7c64424cf9dfef8f4aa2c5b0f34909571d08427fb3f03b1e6fb758647`) · `orion.zip` (`392,609` B, `babd93d7c64424cf9dfef8f4aa2c5b0f34909571d08427fb3f03b1e6fb758647`) |

## Historical release documents

The local archive index at `releases/README.md` links to the PDF, file tree and checksums for each version. The historical PDFs and source inventories were added on 31 December 2026. The PDFs identify the source commit or local snapshot because the original publication dates are unknown.

The table covers the current build and older releases. When the first three local snapshots were renumbered, only the manifest version changed inside each ZIP.

| Version | Basis for `structure.md` | SHA-256 of the local `SHA256SUMS.txt` |
| --- | --- | --- |
| v4.0.0 | Full build inventory (212 files) | `cf3d647de5d4b3fd08f5d3a1172c9db69126d6639cc8d05ab337115f34925a21` |
| v3.0.0 | All 194 files at commit `7f532e2` | `1c6ef9f6598e657abb4d215e6bc915b749fcd0f2ecd241a1ffd9951c66568217` |
| v2.0.0 | **Partial.** 75 distinct source paths recorded in the four browser bundles. No separate source commit was available. | `553cd2fa4c2cace76a5431ea228cd475a33819bfb6eea012cf52c78ea2ece71f` |
| v1.0.0 | All 131 files under `claude-chat-exporter-source/claude-chat-exporter/` at commit `411350e` | `35194046c3be7e10cd43d7ac996eae804d60314b51e7b6911e5e781547296441` |

Comparing the extracted files for each browser shows that v2.0.0 and v3.0.0 differ only in the `version` field of `manifest.json`. The v3.0.0 notes follow the changelog and include work already present in the v2.0.0 local build.

### Verify archived files

From the version folder, compare the SHA-256 of `SHA256SUMS.txt` with the value above. Then verify all four ZIPs, the PDF and `structure.md`. On Windows, use PowerShell.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\SHA256SUMS.txt
$entries = Get-Content -LiteralPath .\SHA256SUMS.txt
if ($entries.Count -ne 6) { throw 'Expected six checksums' }
foreach ($entry in $entries) {
    $expected, $file = $entry -split '  ', 2
    $actual = Get-FileHash -Algorithm SHA256 -LiteralPath $file -ErrorAction Stop
    if ($actual.Hash -ne $expected) { throw "Checksum mismatch for $file" }
    "OK  $file"
}
```

On macOS, run `shasum -a 256 SHA256SUMS.txt` followed by `shasum -a 256 -c SHA256SUMS.txt`. On Linux, use `sha256sum SHA256SUMS.txt` followed by `sha256sum -c SHA256SUMS.txt`.

## Notes

- **Chrome, Brave, Edge, Opera, Vivaldi, Arc** use `chromium-edge.zip` from v2.0.0 onward. The v1.0.0 archive uses `chromium.zip`. Side-panel availability depends on the browser.
- **LibreWolf, Waterfox, Zen, Floorp, Tor Browser** are Gecko-based — use `firefox.zip`.
- **Safari & Orion** omit `world: "MAIN"` and browser-specific panel keys, loading `interceptor.js` via `injector.js` + `web_accessible_resources` (scoped to `https://claude.ai/*`). If `claude.ai`'s CSP blocks injected script tags, live stream interception is skipped while exports, Vault and bulk ZIP still work. `/usage` polling continues when Usage tracking is enabled.
- See [Installation guide](../handbook/installation.md) for full setup and troubleshooting details.
