# Setup and first push (Windows, PowerShell)

## 1. Install the tools (once)

| Tool | Get it |
| --- | --- |
| Git for Windows (includes Git Credential Manager for GitHub sign-in) | https://git-scm.com/download/win |
| Node.js 22 LTS | https://nodejs.org (or `winget install OpenJS.NodeJS.LTS`) |
| pnpm 10 | In a new PowerShell: `corepack enable` (run as Administrator if it complains), or `npm install -g pnpm@10` |
| GitHub CLI (optional, simplest push) | `winget install GitHub.cli` |

Close and reopen PowerShell after installing, then check: `git --version`, `node -v` (22 or newer), `pnpm -v`.

## 2. Put the project on your machine

Unzip `claude-chat-exporter-source.zip` to a folder **outside OneDrive**, for example `C:\dev\claude-chat-exporter`
(OneDrive syncing `node_modules` is slow). Then:

```powershell
cd C:\dev\claude-chat-exporter
pnpm install
pnpm test        # 199 unit tests
pnpm build       # extension\dist\chromium, extension\dist\firefox, extension\dist\release, standalone\dist
```

## 3. Try it in your browser

- **Chrome / Edge / Brave:** open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click
  **Load unpacked**, choose `C:\dev\claude-chat-exporter\extension\dist\chromium`. Pin the icon, open a claude.ai chat, click it.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, **Load Temporary Add-on**, choose
  `extension\dist\firefox\manifest.json`.
- **No extension:** open `standalone\dist\bookmarklet.html` and drag a button to the bookmarks bar.

After you change code: `pnpm build`, then click the reload icon on the extension's card and reload the claude.ai tab.

Optional browser test of the built bundles: `pnpm --filter @cce/extension exec playwright install chromium`, then `pnpm test:e2e`.

## 4. Before the first commit

- Add a `LICENSE` file (your choice; the reference project is MIT).
- If you will publish a Firefox build, change `browser_specific_settings.gecko.id` in `extension/manifest/firefox.json`.

## 5. Create the repository and push

```powershell
git config --global user.name "Your Name"
git config --global user.email "you@example.com"

cd C:\dev\claude-chat-exporter
git init -b main
git add .
git status          # check: no node_modules or dist listed; .github and pnpm-lock.yaml are
git commit -m "Initial commit"
```

Then either:

**A. GitHub CLI (one step)**
```powershell
gh auth login
gh repo create claude-chat-exporter --private --source . --push
```

**B. Website**
1. On github.com click **New repository**, name it, leave "Add README/.gitignore/license" **unchecked**, create it.
2. ```powershell
   git remote add origin https://github.com/<your-username>/claude-chat-exporter.git
   git push -u origin main
   ```
   A browser window opens the first time to sign you in.

## 6. Publish downloadable builds (optional)

```powershell
git tag v0.1.0
git push origin v0.1.0
```

The `Release` workflow builds and attaches the Chromium zip, Firefox xpi, bookmarklet page, console script and checksums to a
GitHub Release. (It has not been run on GitHub yet; if it fails, upload the files from `extension\dist\release` and
`standalone\dist` through **Releases > Draft a new release** instead.)

## Troubleshooting

- `pnpm` not found: reopen PowerShell; or `npm install -g pnpm@10`.
- "running scripts is disabled on this system": `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- `corepack enable` permission error: use `npm install -g pnpm@10` instead.
- "LF will be replaced by CRLF" warnings: the repo's `.gitattributes` forces LF, so you should not see them. If you do, run
  `git add --renormalize .`.
- Extension does nothing on claude.ai: reload the tab once after installing or reloading the extension.
