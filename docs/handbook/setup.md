# Local setup (Windows, PowerShell)

## 1. Install the tools (once)

| Tool | Get it |
| --- | --- |
| Git for Windows (includes Git Credential Manager for GitHub sign-in) | https://git-scm.com/download/win |
| Node.js 22 LTS | https://nodejs.org (or `winget install OpenJS.NodeJS.LTS`) |
| pnpm 10 | In a new PowerShell: `corepack enable` (run as Administrator if it complains), or `npm install -g pnpm@10` |
| GitHub CLI (optional, simplest push) | `winget install GitHub.cli` |

Close and reopen PowerShell after installing, then check: `git --version`, `node -v` (22 or newer), `pnpm -v`.

## 2. Put the project on your machine

Unzip the repository to a folder **outside OneDrive**, for example `C:\dev\claude-vault`
(OneDrive syncing `node_modules` and `.pnpm-store` is slow and causes lock churn). If keeping the repo inside OneDrive, keep pnpm's store outside it:

```powershell
pnpm config set store-dir C:\.pnpm-store
```

Then:

```powershell
cd C:\dev\claude-vault
pnpm install
pnpm test              # Shared and extension unit tests
pnpm build             # extension\dist\{chromium,firefox,safari,orion,release}, releases\v4.0.0\*.zip, standalone\dist
pnpm release:build # rebuild all four ZIPs, structure.md, release-notes PDF and checksums
pnpm release:check # verify the current packages and available snapshots
pnpm release:index # refresh the local index and comparison PDFs after a full build
```

## 3. Try it in your browser

- **Chrome / Edge / Brave:** open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click
  **Load unpacked**, choose `C:\dev\claude-vault\extension\dist\chromium` for Chrome, Brave or Edge. Pin the icon, open a claude.ai chat, click it. Flat-root ZIPs live in `releases\v4.0.0\`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, **Load Temporary Add-on**, choose
  `extension\dist\firefox\manifest.json` (or `releases\v4.0.0\claude-vault-4.0.0-firefox.zip`).
- **Safari / Orion:** see [Installation guide](installation.md) for Xcode conversion (Safari) or **Install from File...** (Orion).
- **No extension:** open `standalone\dist\bookmarklet.html` and drag a button to the bookmarks bar.

After you change code: `pnpm release:build` (or `pnpm build`), then click the reload icon on the extension's card and reload the claude.ai tab.

Optional browser test of the built bundles: `pnpm --filter @claude-vault/extension exec playwright install chromium`, then `pnpm test:e2e`.

## 4. Release builds

Run `pnpm release:build` to generate versioned browser ZIPs locally in `releases/` and store artifacts and checksums in `extension/dist/release/` (both ignored by Git; tagged releases publish to GitHub Releases). The version comes from the root `package.json`. The [browser packages guide](../distribution/browser-packages.md) describes each target.

## Troubleshooting

- `pnpm` not found: reopen PowerShell; or `npm install -g pnpm@10`.
- "running scripts is disabled on this system": `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- `corepack enable` permission error: use `npm install -g pnpm@10` instead.
- "LF will be replaced by CRLF" warnings: the repo's `.gitattributes` forces LF, so you should not see them. If you do, run
  `git add --renormalize .`.
- Extension does nothing on claude.ai: reload the tab once after installing or reloading the extension.
