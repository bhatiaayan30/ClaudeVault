# Claude Vault v4.0.0 | Repository structure

This version contains **212 project files**. The tree includes source code, tests, assets, documentation and build configuration. It excludes generated builds, dependencies, local caches and Git metadata.

## Directory guide

| Directory | Contents |
| --- | --- |
| `extension/` | Browser manifests, popup, Vault, viewer, page scripts and packaging tools |
| `shared/` | Conversation parsers, exporters, usage tracking, bulk jobs and local storage |
| `standalone/` | Bookmarklet and console exports |
| `docs/` | Installation, development, privacy and distribution guides |
| `scripts/` and `config/` | Version checks, fixture tools and shared TypeScript settings |
| `.github/` | CI, tagged releases and contribution guidelines |

## Complete file tree

```text
ClaudeVault/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.yml
│   │   ├── config.yml
│   │   └── feature_request.yml
│   ├── workflows/
│   │   ├── ci.yml
│   │   └── release.yml
│   ├── CODE_OF_CONDUCT.md
│   ├── CONTRIBUTING.md
│   ├── SECURITY.md
│   ├── dependabot.yml
│   └── pull_request_template.md
├── config/
│   └── typescript/
│       └── base.json
├── docs/
│   ├── badges/
│   │   ├── browsers.svg
│   │   ├── license.svg
│   │   └── version.svg
│   ├── distribution/
│   │   ├── browser-packages.md
│   │   └── store-listing.md
│   ├── handbook/
│   │   ├── agent-setup.md
│   │   ├── installation.md
│   │   ├── project-guide.md
│   │   ├── setup.md
│   │   └── testing.md
│   ├── policies/
│   │   └── privacy.md
│   ├── reference/
│   │   ├── api-contract.md
│   │   ├── bulk-and-vault.md
│   │   └── parsers.md
│   └── README.md
├── extension/
│   ├── e2e/
│   │   ├── fake-claude.mjs
│   │   ├── real-chromium.mjs
│   │   ├── real-firefox.mjs
│   │   └── smoke.mjs
│   ├── manifest/
│   │   ├── base.json
│   │   ├── chromium.json
│   │   ├── firefox.json
│   │   ├── orion.json
│   │   ├── safari.json
│   │   └── webkit.json
│   ├── public/
│   │   └── icons/
│   │       ├── icon-128.png
│   │       ├── icon-16.png
│   │       ├── icon-32.png
│   │       ├── icon-48.png
│   │       ├── icon-64.png
│   │       ├── icon-96.png
│   │       ├── icon-dark-16.png
│   │       ├── icon-dark-32.png
│   │       ├── icon-light-16.png
│   │       ├── icon-light-32.png
│   │       ├── icon-toolbar-dark.svg
│   │       ├── icon-toolbar-light.svg
│   │       └── icon.svg
│   ├── scripts/
│   │   ├── templates/
│   │   │   └── letterhead.pdf
│   │   ├── build.mjs
│   │   ├── firefox-dependencies.mjs
│   │   ├── generate-icons.mjs
│   │   ├── release-check.mjs
│   │   ├── release-comparison.mjs
│   │   ├── release-documents.mjs
│   │   ├── release-files.mjs
│   │   ├── release-index.mjs
│   │   ├── release-notes.mjs
│   │   └── release-plan.mjs
│   ├── src/
│   │   ├── content/
│   │   │   └── index.ts
│   │   ├── lib/
│   │   │   ├── bridge.ts
│   │   │   ├── cacheTimer.ts
│   │   │   ├── export.ts
│   │   │   ├── messaging.ts
│   │   │   ├── pdf-document.ts
│   │   │   ├── pdf.ts
│   │   │   ├── protocol.ts
│   │   │   └── storage.ts
│   │   ├── page/
│   │   │   ├── injector.ts
│   │   │   └── interceptor.ts
│   │   ├── popup/
│   │   │   ├── AboutPanel.tsx
│   │   │   ├── App.tsx
│   │   │   ├── CacheTimer.tsx
│   │   │   ├── FuelGauge.tsx
│   │   │   ├── ImportPreview.tsx
│   │   │   ├── LiveTab.tsx
│   │   │   ├── PopupControls.tsx
│   │   │   ├── VaultApp.tsx
│   │   │   ├── VaultCard.tsx
│   │   │   ├── VaultJobsBanner.tsx
│   │   │   ├── VaultResults.tsx
│   │   │   ├── VaultTabs.tsx
│   │   │   ├── main.tsx
│   │   │   ├── popup.css
│   │   │   ├── popup.html
│   │   │   ├── theme.css
│   │   │   ├── useConversationView.ts
│   │   │   ├── useLimits.ts
│   │   │   ├── useOfflineVault.ts
│   │   │   ├── useTheme.ts
│   │   │   ├── useVaultSummary.ts
│   │   │   ├── vault.css
│   │   │   ├── vault.html
│   │   │   ├── vault.tsx
│   │   │   ├── vaultExport.ts
│   │   │   ├── vaultJobs.ts
│   │   │   ├── viewer.css
│   │   │   ├── viewer.html
│   │   │   └── viewer.tsx
│   │   ├── env.d.ts
│   │   └── vite-env.d.ts
│   ├── store-assets/
│   │   ├── icon-300.png
│   │   └── icon-512.png
│   ├── test/
│   │   ├── bridge.test.ts
│   │   ├── firefox-dependencies.test.ts
│   │   ├── manifests.test.ts
│   │   ├── pdf.test.ts
│   │   ├── popup-contrast.test.ts
│   │   ├── popup-layout.test.tsx
│   │   ├── release-documents.test.ts
│   │   ├── release-management.test.ts
│   │   └── storage.test.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.ts
├── scripts/
│   ├── check-versions.mjs
│   ├── replay-fixture.mjs
│   ├── sanitize-fixture.mjs
│   └── versions.mjs
├── shared/
│   ├── src/
│   │   ├── api/
│   │   │   ├── artifacts.ts
│   │   │   ├── client.ts
│   │   │   ├── conversation.ts
│   │   │   ├── list.ts
│   │   │   ├── renderer.ts
│   │   │   ├── tree.ts
│   │   │   └── types.ts
│   │   ├── bulk/
│   │   │   ├── index.ts
│   │   │   ├── package.ts
│   │   │   └── runner.ts
│   │   ├── contract/
│   │   │   ├── selftest.ts
│   │   │   ├── shape.ts
│   │   │   └── validate.ts
│   │   ├── exporters/
│   │   │   ├── context.ts
│   │   │   ├── csv.ts
│   │   │   ├── docx.ts
│   │   │   ├── html.ts
│   │   │   ├── json.ts
│   │   │   ├── latex.ts
│   │   │   ├── markdown.ts
│   │   │   ├── notion.ts
│   │   │   ├── obsidian.ts
│   │   │   ├── rag.ts
│   │   │   ├── registry.ts
│   │   │   ├── rtf.ts
│   │   │   ├── text.ts
│   │   │   └── topics.ts
│   │   ├── limits/
│   │   │   ├── banner.ts
│   │   │   ├── connect.ts
│   │   │   ├── format.ts
│   │   │   ├── signals.ts
│   │   │   ├── state.ts
│   │   │   └── types.ts
│   │   ├── md/
│   │   │   └── parse.ts
│   │   ├── page/
│   │   │   ├── download.ts
│   │   │   ├── load-conversation.ts
│   │   │   └── toast.ts
│   │   ├── parsers/
│   │   │   ├── parse-conversation.ts
│   │   │   ├── skeleton.ts
│   │   │   └── specs.ts
│   │   ├── vault/
│   │   │   ├── idb.ts
│   │   │   ├── import.ts
│   │   │   ├── index.ts
│   │   │   ├── search.ts
│   │   │   ├── types.ts
│   │   │   └── utils.ts
│   │   ├── dom-to-markdown.ts
│   │   ├── entitlements.ts
│   │   ├── filename.ts
│   │   ├── index.ts
│   │   ├── markdown-utils.ts
│   │   └── types.ts
│   ├── test/
│   │   ├── fixtures/
│   │   │   ├── api-conversation.expected.md
│   │   │   ├── api-conversation.json
│   │   │   ├── chat-v1.expected.md
│   │   │   └── chat-v1.html
│   │   ├── api.test.ts
│   │   ├── bulk-vault.test.ts
│   │   ├── context.test.ts
│   │   ├── contract.test.ts
│   │   ├── dom-to-markdown.test.ts
│   │   ├── formats.test.ts
│   │   ├── formats2.test.ts
│   │   ├── hardening.test.ts
│   │   ├── helpers.ts
│   │   ├── limits.test.ts
│   │   ├── misc.test.ts
│   │   ├── page.test.ts
│   │   ├── parse-and-export.test.ts
│   │   ├── safety.test.ts
│   │   └── vault-import.test.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.ts
├── standalone/
│   ├── scripts/
│   │   └── build.mjs
│   ├── src/
│   │   └── main.ts
│   ├── package.json
│   └── tsconfig.json
├── .editorconfig
├── .gitattributes
├── .gitignore
├── .nvmrc
├── .oxlintrc.json
├── AGENTS.md
├── CHANGELOG.md
├── LICENSE
├── README.md
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── structure.md
└── turbo.json
```
