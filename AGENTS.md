# ClaudeVault Project Instructions

These rules are automatically loaded for every session in this repository. Follow them without exception unless the user explicitly overrides them.

## Repository layout & file conventions

- **Sync everything after each task:** Whenever changing code, UI, icons, configs, or releases, review and update `structure.md` (for file/directory changes), `CHANGELOG.md` / `README.md` / affected docs (for user-visible or workflow changes), `docs/distribution/browser-packages.md` (for archive size/hash changes), and rebuild all four `extension` browser targets + `releases/vX.Y.Z/` archives (`standalone` too when `shared/` or `standalone/` changes). Keep generated output (`releases/`, `extension/dist/release/`), dependencies (`node_modules/`), and local caches (`.turbo/`, `.pnpm-store/`) out of `structure.md`.
- **Root config auto-discovery:** Keep `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.oxlintrc.json`, `turbo.json`, `.editorconfig`, `.gitattributes`, `.gitignore`, `.nvmrc`, `LICENSE`, `README.md`, `CHANGELOG.md`, `AGENTS.md`, and `structure.md` at the repository root.
- **Shared TypeScript config:** Keep `config/typescript/base.json` in `config/typescript/`. Each workspace package (`shared/`, `extension/`, `standalone/`) keeps its own `package.json` and `tsconfig.json` beside its source.
- **Workspace scope:** Use `@claude-vault/*` (`@claude-vault/shared`, `@claude-vault/extension`, `@claude-vault/standalone`). Do not reintroduce the legacy `@cce/*` scope.
- **Open-source metadata & community files:** Keep `description`, `license` (`Apache-2.0`), `repository`, `homepage`, and `bugs` accurate in root `package.json`. Keep GitHub workflows and community health files in `.github/` (`SECURITY.md`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `ISSUE_TEMPLATE/`, `pull_request_template.md`, `dependabot.yml`, `workflows/`), and maintain `CHANGELOG.md` in Keep a Changelog format.
- **No built release archives in Git:** Keep `releases/` and `extension/dist/release/` excluded via `.gitignore`. Publish versioned `.zip`/`.xpi` files and `SHA256SUMS.txt` via GitHub Releases on `v*` tags. For `releases/v2.0.0/` onward (built by `extension/scripts/build.mjs`), emit `claude-vault-<v>-chromium-edge.zip` (not `chromium.zip`) alongside `firefox.zip`, `safari.zip`, and `orion.zip`.
- **Version consistency:** Keep `version` identical across `package.json`, `shared/package.json`, `extension/package.json`, and `standalone/package.json`. Verify with `pnpm version:check` (and `-- --tag vX.Y.Z` for releases).

## Architecture & coding rules

- **Cross-browser manifests:** Keep common settings in `extension/manifest/base.json`, shared Safari/Orion WebKit MV3 rules in `extension/manifest/webkit.json`, and minimal target overrides in `chromium.json`, `firefox.json`, `safari.json`, and `orion.json`. Always test merged manifests in `extension/test/manifests.test.ts`.
- **Auditable builds:** Keep `minify: false` in `extension/scripts/build.mjs` so shipped extension bundles stay human-readable for privacy audits.
- **Export dispatch:** Add new binary exporters to `ASYNC_BINARY_RENDERERS` in `extension/src/lib/export.ts` driven by `strategy: 'async-binary'` in `shared/src/exporters/registry.ts` (avoid hardcoded `if (format === ...)` branches).
- **Modular code:** Keep `shared/src/vault/` split across `types.ts`, `utils.ts`, `idb.ts`, `search.ts`, and `import.ts` (re-exported through `idb.ts` and `index.ts`). Keep popup and Vault UI split into focused hooks/components (`useOfflineVault.ts`, `VaultCard.tsx`, `vaultExport.ts`, `VaultJobsBanner.tsx`, `ImportPreview.tsx`, `LiveTab.tsx`) rather than growing monolithic components.
- **Public API stability:** Leave `shared/src/entitlements.ts` exports intact (re-exported from `shared/src/index.ts`) unless intentionally making a breaking change approved by the user.
- **Working-directory-independent tests:** Resolve test fixtures, manifests, and asset paths via `import.meta.url` (never `process.cwd()`).

## Privacy & security invariants

- **Zero external network calls:** Do not add remote servers, analytics, or telemetry. Extension network requests must stay restricted to `https://claude.ai/*`.
- **Least-privilege permissions:** Do not widen manifest `permissions` or `host_permissions` without explicit approval; keep `extension/test/manifests.test.ts` locking exact allowed permissions per target.
- **Untrusted inputs & archives:** Maintain actual decompressed `byteLength` checks in `shared/src/vault/import.ts` (in addition to ZIP header checks), strict bridge validation in `extension/src/lib/bridge.ts`, and sandboxed previews (`<iframe sandbox="">`).
- **No private data in Git:** Never commit raw `claude.ai` conversations, cookies, or unsanitized captures. Scrub captures with `pnpm fixture:sanitize`.

## Verification & environment notes

- Before wrapping up code or config changes, run:
  - `pnpm version:check`
  - `pnpm lint`
  - `pnpm typecheck`
  - `pnpm test`
  - `pnpm fixture:replay`
  - `pnpm build` (when runtime code, manifests, or build scripts change)
  - `pnpm release:check` after a full build, or `pnpm release:check -- --all` when the complete archive is present
  - Full builds generate `releases/README.md` and `releases/comparisons/` with separate comparison checksums. Use `pnpm release:index` to regenerate them from a verified build. Review the comparison PDFs when release notes or sizes change.
- If `turbo` cannot access the global config inside a sandbox, run `node_modules/.bin/tsc.cmd`, `node_modules/.bin/vitest.cmd run --root <pkg>`, `node standalone/scripts/build.mjs`, and `node extension/scripts/build.mjs` directly.
- On Windows PowerShell where `.ps1` wrappers are blocked, invoke `npx.cmd` instead of `npx`.
- Keep `.nvmrc` as the single source of truth for the Node.js version used in CI (`.github/workflows/ci.yml` and `release.yml`).

## Versioning & release management (delegated to agent)

The user has delegated SemVer versioning and `releases/` organization to the agent:

- **Decide versions proactively** when preparing a release and briefly explain the choice — do not leave the user guessing:
  - **Current untagged baseline:** Keep `4.0.0` until `v4.0.0` is tagged or published. For each subsequent release, use the root package version as the baseline. Preserve all older local snapshots.
  - **PATCH:** Bug fixes, CSS/icon polish, docs, CI, security hardening, and internal refactors with no breaking changes.
  - **MINOR:** New features, new export formats, new browser targets, or meaningful UI/workflow additions.
  - **MAJOR:** Breaking changes.
  - Preview new versions with `pnpm version:bump patch --dry-run` (or `minor`, `major`, `X.Y.Z`). Follow [the release guide](docs/distribution/browser-packages.md#updating-future-versions) to apply the increment locally and check the results.
- **Monotonic history (never decrease published versions):** Never lower or overwrite a version that has already been tagged or published on GitHub. To roll back a bad release, revert the code and ship the next higher patch version. Only adjust an *untagged local* version if consolidating duplicates before publishing.
- **Release documents for every version from v4.0.0 onward.** Include `structure.md` and `claude-vault-X.Y.Z-release-notes.pdf` beside the four ZIPs. Use a dated version section in `CHANGELOG.md` with concise improvements and fixes. Run a full build, verify that the root and versioned source trees match, review the rendered PDF and check all six entries in `SHA256SUMS.txt`. Include both documents in tagged releases. The source tree excludes generated artifacts and local files. Keep all older release snapshots intact.
- **Atomic version updates & permanent per-version record:** Keep every version in its own separate folder (`releases/vX.Y.Z/`) — never overwrite or delete older version folders. Whenever changing or releasing a version, update all four `package.json` files together (`package.json`, `shared/package.json`, `extension/package.json`, `standalone/package.json`), move `[Unreleased]` entries into `## [X.Y.Z]` in `CHANGELOG.md`, append the new row (folder, status, archive sizes, SHA-256 checksums) to the Version History table in `docs/distribution/browser-packages.md`, update `releases/README.md` if present, run `pnpm version:check` (and `-- --tag vX.Y.Z` for releases), and build `releases/vX.Y.Z/` (`chromium-edge.zip`, `firefox.zip`, `safari.zip`, `orion.zip`).

## Git, releases & safety workflow

- **Ask before destructive or public actions:** Always ask for explicit user confirmation before running `git commit`, `git tag`, `git push`, or publishing GitHub Releases. When proposing a commit, show the commit message, files/layout to be staged, and target branch first.
- **Ask when ambiguous:** If a request has conflicting constraints or could alter repository history or released artifacts, ask concise clarifying questions before making changes.
- **Protect current working code:** Never downgrade or overwrite the current workspace to rebuild an older release (e.g. `v1.0.0` or `v2.0.0`). Extract historical commits into a separate temporary folder outside the repo instead.
- **Do not touch existing local release folders** (such as `releases/v1.0.0/`, `releases/v2.0.0/`, `releases/v3.0.0/`, or `releases/v4.0.0/` once built) unless explicitly requested.
