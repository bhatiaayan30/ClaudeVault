# ClaudeVault Agent & Repository Setup Guide

This guide documents the project rules, repository conventions, and setup checklist so you can understand — or recreate from scratch — the exact ClaudeVault setup in any future workspace or coding-agent session.

> **Single source of truth for project memory:** [AGENTS.md](../../AGENTS.md) at the repository root is automatically loaded by Antigravity (and compatible coding agents) at the start of every new chat in this project. You do not need to re-explain those rules each time.

---

## 1. How project memory works

- Place [AGENTS.md](../../AGENTS.md) at the root of the repository and commit it to Git.
- Whenever you open `ClaudeVault` in a new chat, the agent reads `AGENTS.md` automatically and follows its instructions:
  - Keeping [structure.md](../../structure.md) up to date after every task
  - Keeping root configs auto-discoverable and `releases/` out of Git
  - Using `@claude-vault/*`, `import.meta.url` test paths, merged WebKit manifests, and modular code layout
  - Enforcing zero-telemetry privacy, locked manifest permissions, and `version:check`
  - Asking before any `git commit`, `git tag`, `git push`, or GitHub Release write

---

## 2. Recreating the repository structure from scratch

If you ever start a fresh copy of ClaudeVault, apply this layout:

```text
ClaudeVault/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.yml
│   │   ├── config.yml
│   │   └── feature_request.yml
│   ├── workflows/
│   │   ├── ci.yml                  # Uses .nvmrc, pnpm cache, version:check, lint, typecheck, test, replay, build, e2e
│   │   └── release.yml             # Tag-triggered v* release, tag/version check, SHA256SUMS verify, build provenance
│   ├── CODE_OF_CONDUCT.md
│   ├── CONTRIBUTING.md
│   ├── dependabot.yml
│   ├── pull_request_template.md
│   └── SECURITY.md
├── config/
│   └── typescript/base.json        # Shared TypeScript compiler settings
├── docs/
│   ├── README.md
│   ├── distribution/               # browser-packages.md, store-listing.md
│   ├── handbook/                   # project-guide.md, installation.md, setup.md, testing.md, agent-setup.md
│   ├── policies/                   # privacy.md
│   └── reference/                  # api-contract.md, bulk-and-vault.md, parsers.md
├── extension/
│   ├── manifest/                   # base.json + webkit.json + chromium/firefox/safari/orion overrides
│   ├── scripts/                    # build.mjs (minify: false), generate-icons.mjs
│   ├── src/                        # content/, lib/, page/, popup/ (split into focused hooks & components)
│   └── test/                       # Vitest suites (including merged-manifest permission lock)
├── scripts/
│   ├── check-versions.mjs          # Checks all 4 package.json versions (and optional --tag vX.Y.Z)
│   ├── replay-fixture.mjs
│   └── sanitize-fixture.mjs
├── shared/
│   ├── src/vault/                  # types.ts, utils.ts, idb.ts, search.ts, import.ts, index.ts
│   └── test/
├── standalone/
├── .editorconfig
├── .gitattributes
├── .gitignore                      # Ignores **/dist/* and releases/
├── .nvmrc                          # Single source of truth for Node version
├── .oxlintrc.json                  # Kept at root for editor & CLI auto-discovery
├── AGENTS.md                       # Persistent project memory rules
├── CHANGELOG.md                    # Keep a Changelog format
├── LICENSE                         # Apache-2.0
├── package.json                    # Root scripts + description, license, repository, homepage, bugs
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── README.md
├── structure.md                    # Maintained after every task (excludes generated output & caches)
└── turbo.json                      # Kept at root for CLI auto-discovery
```

---

## 3. Essential configuration checklist

1. **Workspace scope:** Name the packages `@claude-vault/shared`, `@claude-vault/extension`, and `@claude-vault/standalone` (do not use legacy `@cce/*`).
2. **Root `package.json` metadata:** Set `description`, `license` (`"Apache-2.0"`), `repository`, `homepage`, and `bugs` to `https://github.com/bhatiaayan30/ClaudeVault`.
3. **`.gitignore`:** Ignore `**/dist/*` and `releases/` so built `.zip`/`.xpi` archives never bloat Git history.
4. **Cross-browser manifests:**
   - Put shared keys in `extension/manifest/base.json`.
   - Put Safari/Orion MV3 rules (`injector.js` + `web_accessible_resources`, no `world: "MAIN"`) in `extension/manifest/webkit.json`.
   - Keep `safari.json` and `orion.json` minimal (`{}` unless diverging).
   - Keep exact least-privilege permissions locked in `extension/test/manifests.test.ts`.
5. **Architecture boundaries:**
   - Drive lazy binary exporters from `ASYNC_BINARY_RENDERERS` in `extension/src/lib/export.ts` based on `strategy: 'async-binary'`.
   - Resolve test fixtures/assets via `import.meta.url` instead of `process.cwd()`.
   - Verify actual decompressed `byteLength` inside `shared/src/vault/import.ts`.
   - Keep `shared/src/entitlements.ts` exports intact unless intentionally making a breaking change.

---

## 4. Standard setup & verification commands

Requires Node.js (version in `.nvmrc`) and pnpm 10 (`packageManager` in root `package.json`).

```bash
corepack enable
pnpm install --frozen-lockfile

pnpm version:check   # All 4 package.json versions match (add -- --tag vX.Y.Z for releases)
pnpm lint            # oxlint --deny-warnings (auto-discovers root .oxlintrc.json)
pnpm typecheck       # strict tsc across shared, extension, standalone
pnpm test            # Shared and extension unit tests
pnpm fixture:replay  # Golden-diff & Contract Guard fixture checks
pnpm build           # Standalone + 4 browser targets (chromium, firefox, safari, orion)
pnpm release:check   # Verify local release records, documents and packages
```

**Windows tips:**
- If PowerShell blocks `.ps1` wrappers, use `npx.cmd` instead of `npx`.
- Inside OneDrive, keep pnpm's store outside OneDrive (`pnpm config set store-dir C:\.pnpm-store`) if you hit sync locks.
- If a sandbox blocks Turborepo's global config, run `node_modules/.bin/tsc.cmd -p <pkg>/tsconfig.json`, `node_modules/.bin/vitest.cmd run --root <pkg>`, `node standalone/scripts/build.mjs`, and `node extension/scripts/build.mjs` directly.

---

## 5. Safe release & Git checklist

- **Versioning (SemVer)** — Keep the current version from the root `package.json` until it is tagged or published. Use patch versions for fixes and polish, minor versions for new features, formats or targets, and major versions for breaking changes. Preserve earlier snapshots and never lower or overwrite a tagged or published version.

1. Write improvements and fixes under `[Unreleased]` in [CHANGELOG.md](../../CHANGELOG.md) when preparing a new release. Preview the planned increment with `pnpm version:bump patch --dry-run`.
2. Follow the [release guide](../distribution/browser-packages.md#updating-future-versions) to run the chosen increment and verify it with `pnpm version:check`. Use `pnpm release:build` for a refresh of the current untagged version.
3. Run the full verification commands above. Inspect the versioned PDF and source tree beside the four ZIPs, then verify all six checksums.
4. Review `git status` — confirm no private chats, credentials, or `.zip`/`.xpi` archives are staged.
5. Push changes to GitHub only after explicit confirmation.
6. Push a `vX.Y.Z` tag so [.github/workflows/release.yml](../../.github/workflows/release.yml) verifies, checks `SHA256SUMS.txt`, attaches provenance attestations, and publishes artifacts to GitHub Releases.
7. If you need to rebuild an **older** version, extract that commit into a separate temporary folder outside the repo. Never downgrade your active workspace.

---

## 6. Re-applying project instructions in a brand-new clone

If you ever create a fresh repo without `AGENTS.md`:

1. Copy [AGENTS.md](../../AGENTS.md) into the new repo root and this file into `docs/handbook/agent-setup.md`.
2. Commit both files so every contributor and coding-agent session shares the exact same rules.
3. Open a new chat in that folder — the agent will pick up `AGENTS.md` automatically.
