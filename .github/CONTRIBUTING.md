# Contributing to Claude Vault

Thanks for helping improve Claude Vault. Please keep changes focused and include tests or documentation updates when behavior changes.

## Set up locally

Use Node.js 20 or newer and pnpm 10. From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

See the [setup guide](../docs/handbook/setup.md) for browser installation and the [testing guide](../docs/handbook/testing.md) for additional checks.

## Where to work

- `shared/` contains the shared TypeScript engine and its tests.
- `extension/` contains the browser extension, target manifests, and build scripts.
- `standalone/` contains the console script and bookmarklet entry points.
- `config/typescript/` contains shared TypeScript settings. `.oxlintrc.json` and `turbo.json` live at the repository root for tool auto-discovery, and each package keeps its own `package.json` and `tsconfig.json` beside its source.
- `docs/` contains the project handbook, reference material, distribution notes, and policies.

Built browser archives are generated locally under `releases/` and `extension/dist/release/` (both ignored by Git). Tagged releases (`v*`) publish archives to GitHub Releases automatically via `.github/workflows/release.yml`. Run `pnpm release:build` to rebuild the browser packages locally when a change affects distribution artifacts. Chrome, Brave, and Edge share the Chromium package.

Please follow our [Code of Conduct](CODE_OF_CONDUCT.md) and report security vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
