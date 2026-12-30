# Claude Vault

Claude Vault is a local-first browser extension and standalone toolset for tracking Claude usage limits, estimating tokens and cache windows, and saving or exporting conversations in 13 formats to an offline vault — with zero external servers or telemetry.

## Get started

- [Installation guide](docs/handbook/installation.md)
- [Browser packages](docs/distribution/browser-packages.md) · [GitHub Releases](https://github.com/bhatiaayan30/ClaudeVault/releases)
- [Documentation index](docs/README.md)

Chrome, Brave, and Edge share one Chromium package (`chromium-edge.zip` in local `releases/v0.3.0/`, `chromium-store.zip` / `chromium-unpacked.zip` in `extension/dist/release/`). Firefox, Safari, and Orion have separate builds.

## Highlights

- **13 export formats:** Markdown, local PDF, lazy DOCX, standalone HTML, TXT, RTF, JSON, CSV, Context (with token budget), Obsidian vault, Notion bulk ZIP, RAG JSONL, and LaTeX.
- **Usage limits & cache timer:** Always visible at the top of the popup and side panel, driven by 6 signal sources plus a local send-timestamp estimate.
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
```

See the [setup guide](docs/handbook/setup.md), [project guide](docs/handbook/project-guide.md), [repository structure](structure.md), [agent setup guide](docs/handbook/agent-setup.md), and [contributing guide](.github/CONTRIBUTING.md) for architecture and workflows.

[Changelog](CHANGELOG.md) · [Security policy](.github/SECURITY.md) · [Code of conduct](.github/CODE_OF_CONDUCT.md) · [Privacy policy](docs/policies/privacy.md) · [Apache 2.0 license](LICENSE)

Claude Vault is an independent project and is not affiliated with Anthropic.
