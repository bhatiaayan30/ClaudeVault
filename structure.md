# Repository structure

This map covers the source-controlled project layout. Generated build output (including `releases/` and `extension/dist/release/`), dependency folders, and local caches are omitted.

```text
ClaudeVault/
├── .github/                  # Workflows, community docs, issue/PR templates, Dependabot
│   ├── ISSUE_TEMPLATE/       # Bug report and feature request forms
│   ├── workflows/            # CI and tag-based release workflows
│   ├── CODE_OF_CONDUCT.md    # Contributor Covenant v2.1
│   ├── CONTRIBUTING.md       # Contributor guide
│   ├── dependabot.yml        # Automated dependency and Action updates
│   ├── pull_request_template.md
│   └── SECURITY.md           # Private vulnerability reporting policy
├── config/                   # Shared tooling settings
│   └── typescript/           # Shared TypeScript base configuration
├── docs/                     # Handbook (incl. agent-setup.md), reference, distribution, and policies
├── extension/                # Browser extension (@claude-vault/extension)
│   ├── e2e/                  # Playwright & Selenium end-to-end tests
│   ├── manifest/             # base.json + shared webkit.json + per-target overrides
│   ├── public/icons/         # Obsidian Monolith v4 SVGs and tuned PNGs (16–128 + theme_icons)
│   ├── scripts/              # build.mjs (minify: false) and generate-icons.mjs
│   ├── src/                  # content/, lib/, page/, popup/ (unified theme.css + modular components)
│   ├── store-assets/         # 300×300 and 512×512 store PNG icons
│   └── test/                 # Vitest suites (bridge, manifests, pdf, contrast, layout, storage)
├── shared/                   # Shared TypeScript engine (@claude-vault/shared)
│   ├── src/                  # api/, bulk/, contract/, exporters/, limits/, md/, page/, parsers/, vault/
│   └── test/                 # Vitest suites and sanitized golden fixtures/
├── standalone/               # Bookmarklet and console tools (@claude-vault/standalone)
│   ├── scripts/              # build.mjs
│   └── src/                  # main.ts
├── scripts/                  # Project utilities (check-versions, sanitize-fixture, replay-fixture)
├── .editorconfig             # Editor formatting settings
├── .gitattributes            # Git file attributes
├── .gitignore                # Files excluded from Git (incl. dist/ and releases/)
├── .nvmrc                    # Node.js version (single source of truth for CI)
├── .oxlintrc.json            # Linter configuration
├── AGENTS.md                 # Persistent instructions for coding agents
├── CHANGELOG.md              # Release history (Keep a Changelog)
├── LICENSE                   # Apache 2.0 license
├── package.json              # Root workspace commands, devDependencies, and OSS metadata
├── pnpm-lock.yaml            # Locked dependency versions
├── pnpm-workspace.yaml       # Workspace package discovery
├── README.md                 # Project overview and entry points
├── structure.md              # This repository map
└── turbo.json                # Turborepo task pipeline configuration
```

Each workspace package (`@claude-vault/shared`, `@claude-vault/extension`, `@claude-vault/standalone`) keeps its own `package.json` and `tsconfig.json` beside its source. Local `releases/vX.Y.Z/` archives are generated per version (`chromium-edge.zip`, `firefox.zip`, `safari.zip`, `orion.zip`) and excluded from Git; the permanent version record lives in `docs/distribution/browser-packages.md` and `CHANGELOG.md`.
