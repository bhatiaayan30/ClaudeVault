# Claude Vault

[![Version v4.0.0](docs/badges/version.svg)](CHANGELOG.md)
[![CI status](https://github.com/bhatiaayan30/ClaudeVault/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bhatiaayan30/ClaudeVault/actions/workflows/ci.yml)
[![Apache-2.0 license](docs/badges/license.svg)](LICENSE)
[![Chrome, Brave, Edge, Firefox, Safari and Orion](docs/badges/browsers.svg)](docs/handbook/installation.md)

Claude Vault is a local-first browser extension and standalone toolset for tracking Claude usage limits, estimating tokens and cache windows, and saving or exporting conversations in 13 formats to an offline vault — with zero external servers or telemetry.

## Get started

- [Installation guide](docs/handbook/installation.md)
- [Browser packages](docs/distribution/browser-packages.md) · [GitHub Releases](https://github.com/bhatiaayan30/ClaudeVault/releases)
- [Documentation index](docs/README.md)

Chrome, Brave, and Edge share one Chromium package (`chromium-edge.zip` in local `releases/v4.0.0/`, `chromium-store.zip` / `chromium-unpacked.zip` in `extension/dist/release/`). Firefox 142+, Safari, and Orion have separate builds.

Every full build places four browser ZIPs, a complete `structure.md` and a versioned release-notes PDF in `releases/vX.Y.Z/`. The accompanying `SHA256SUMS.txt` covers all six files. Run `pnpm release:build` to regenerate the current version.

Open `releases/README.md` after a full build to browse the local archive, download links, sizes, SHA-256 checksums and comparison PDFs for each pair of consecutive versions. Run `pnpm release:index` to regenerate this catalog independently. The [historical release records](docs/distribution/browser-packages.md#historical-release-documents) explain the source inventories and how to check the downloads.

Run `pnpm release:check` to verify the current build and any local snapshots. To preview the next patch without changing files, run `pnpm version:bump patch --dry-run`. The [release guide](docs/distribution/browser-packages.md#updating-future-versions) covers preparing a new version and protecting previous releases.

## What's new in v4.0.0

- **About Claude Vault** sits below Settings in the popup and side panel. Check the installed version, release date and license, or choose a version to read its changelog offline.
- **Save copy** keeps partial captures separate from the original. ZIP filenames cannot replace the index or manifest.
- With Vault saving enabled, **Resume** includes previously saved chats. With saving off, **Restart all** fetches the entire selection again.
- Imports choose the newest dated copy of each ID. If storage fills, the Vault shows how many chats were saved and lets you retry the remainder.
- **Usage tracking** and **Cache timer** work independently. **Clear vault** also removes unfinished export records.

## Highlights

- **13 export formats:** Markdown, local PDF, lazy DOCX, standalone HTML, TXT, RTF, JSON, CSV, Context (with token budget), Obsidian vault, Notion bulk ZIP, RAG JSONL, and LaTeX.
- **Usage limits & cache timer:** Optional account indicators and local per-chat send timers.
- **Local Vault v2:** IndexedDB archive with persistent inverted search, import/restore, Undo deletion, offline popup export, and resumable split bulk ZIP exports.
- **Privacy & auditability:** Requests stay restricted to `https://claude.ai/*`, extension bundles stay unminified (`minify: false`), and the **Obsidian Monolith v4** icon is pure auditable SVG.

## Development

Uses Node.js 22 (`.nvmrc`) and pnpm 10 (`pnpm@10.34.9`).

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm version:check
pnpm lint
pnpm typecheck
pnpm test
pnpm fixture:replay
pnpm build
pnpm release:check
```

See the [setup guide](docs/handbook/setup.md), [project guide](docs/handbook/project-guide.md), [repository structure](structure.md), [agent setup guide](docs/handbook/agent-setup.md), and [contributing guide](.github/CONTRIBUTING.md) for architecture and workflows.

[Changelog](CHANGELOG.md) · [Security policy](.github/SECURITY.md) · [Code of conduct](.github/CODE_OF_CONDUCT.md) · [Privacy policy](docs/policies/privacy.md) · [Apache 2.0 license](LICENSE)

Claude Vault is an independent project and is not affiliated with Anthropic.
