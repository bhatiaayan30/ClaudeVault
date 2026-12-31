# Installing without a web store

Everything here is a direct download from the project's Releases page: install from a local folder (Chromium
browsers) or a file (Firefox). Nothing is uploaded anywhere. Each release also has `SHA256SUMS.txt`:

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing     # macOS: shasum -a 256 -c SHA256SUMS.txt
```

## Browser ZIPs (`releases/v4.0.0/` — v4.0.0)

The [browser packages](../distribution/browser-packages.md) in `releases/v4.0.0/` are generated locally when running `pnpm release:build` or `pnpm build` (not tracked in Git; published downloads live on [GitHub Releases](https://github.com/bhatiaayan30/ClaudeVault/releases)). Each archive places `manifest.json` directly at the ZIP root.

| Browser family | Archive | Quick install |
| --- | --- | --- |
| Chromium (Chrome, Brave, Edge, Opera, Vivaldi, Arc) | `releases/v4.0.0/claude-vault-4.0.0-chromium-edge.zip` | Unzip and select the folder with **Load unpacked** on the browser's extensions page. |
| Firefox (Gecko: Firefox, LibreWolf, Waterfox, Zen, Tor) | `releases/v4.0.0/claude-vault-4.0.0-firefox.zip` | Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** and select the `.zip` |
| Safari (WebKit, macOS/iOS) | `releases/v4.0.0/claude-vault-4.0.0-safari.zip` | Unzip and convert with Xcode (`xcrun safari-web-extension-converter <folder>`) on macOS |
| Orion (Kagi WebKit, macOS/iOS) | `releases/v4.0.0/claude-vault-4.0.0-orion.zip` | **Tools > Extensions > Install from File...** and select the `.zip` directly (no unzipping needed) |

*(Folder-wrapped sideload archives for manual unpacking and `firefox.xpi` / `SHA256SUMS.txt` are also generated under `extension/dist/release/`.)*

## Chrome, Microsoft Edge, Brave, Opera, Vivaldi, Arc (any Chromium browser)

1. Download `claude-vault-<version>-chromium-unpacked.zip` and unzip it. You get a folder `claude-vault-chromium`.
2. **Move that folder somewhere permanent** (for example `Documents/extensions/`). The browser loads the extension from
   this folder, so deleting or moving it removes the extension.
3. Open the extensions page: `chrome://extensions`, `edge://extensions`, `brave://extensions`, `opera://extensions`, or `vivaldi://extensions`.
4. Turn on **Developer mode** (toggle in the corner of the page).
5. Click **Load unpacked** and select `claude-vault-chromium` (the folder containing `manifest.json`).
6. Pin the icon from the puzzle-piece menu, open a chat on claude.ai and click it. On Chrome 114+ and Edge 114+, you can also open **Claude Vault** in the browser **Side Panel**.

*(For Chrome Web Store or Edge Add-ons uploads, use `chromium-store.zip`, which places `manifest.json` at the ZIP root. See [docs/store-listing.md](../distribution/store-listing.md).)*

Things to know:

- Chrome may show a "Disable developer mode extensions" prompt at startup. Choose **Keep**. This is Chrome's standard
  warning for any extension loaded outside the Web Store.
- There are no automatic updates. To update, replace the folder's contents with the new release and click the reload icon
  on the extension's card.
- Tabs open before you installed still work: the popup loads its reader on demand. The usage gauge starts collecting
  after you reload claude.ai once.

## Firefox

Firefox only permanently installs add-ons that Mozilla has signed, so there are two paths.

**Try it (temporary, resets when Firefox closes)**

1. Download `claude-vault-<version>-firefox.xpi` (or unzip `claude-vault-<version>-firefox-unpacked.zip`).
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select the `.xpi` file (or `claude-vault-firefox/manifest.json` from the unzipped folder).

**Keep it (permanent)**

- *Signed build:* the release `.xpi` is unsigned. It already carries a permanent UUID Gecko ID (`{722059ce-e9bf-44f4-a6f1-141684fb180f}`) in `extension/manifest/firefox.json` — upload it as **self-distributed (unlisted)** on addons.mozilla.org, or run `web-ext sign --channel=unlisted`. Mozilla returns a signed `.xpi` that installs normally.
- *Developer Edition, Nightly or ESR:* set `xpinstall.signatures.required` to `false` in `about:config`, then install the unsigned `.xpi`.

This package requires **Firefox 142 or newer**. Its manifest declares that Claude Vault collects no data.

## No install: bookmarklet or console script

Open these files from the GitHub release or from `standalone/dist/` after running `pnpm build`:

- **Bookmarklet:** open `bookmarklet.html`, drag **Claude Export (.md)** or **Claude Copy for AI** to the bookmarks bar, open a
  chat on claude.ai and click it.
- **Console:** open a chat, open DevTools (F12), paste the contents of `claude-vault.js` and press Enter. If the
  browser blocks pasting, type `allow pasting` first.

These two only export Markdown or copy the context prompt; the other formats and the usage gauge need the extension.

## Bulk export and the vault

In the popup, **Usage limits** appear first at the top, followed by the conversation & export controls (the 12-format picker, **Download**, **Preview**, **Copy**, and **Notion ZIP ↗**), and then **Local vault** directly beneath them:

- Press **Save chat** (or **Update**) on a live chat to store it directly in the local IndexedDB vault. Partial captures offer **Save copy** to preserve earlier versions.
- On a non-`claude.ai` tab, if chats are saved in the vault, the popup shows **Latest saved in vault** (**Offline**) so you can export or preview recent saved chats from any tab.
- Press **Open Vault ↗** to open the full page that lists your conversations, exports many at once to a ZIP (Markdown, Obsidian vault, Notion import, RAG chunks, JSON, HTML, DOCX, TXT, RTF, CSV, LaTeX or context prompts), and keeps an optional searchable archive on your device. Keep a claude.ai tab open while running live bulk exports. See [docs/bulk-and-vault.md](../reference/bulk-and-vault.md).

## Safari (WebKit)

Safari cannot load a raw `.zip` directly. On macOS with Xcode installed:

1. Unzip `claude-vault-<version>-safari-unpacked.zip` to get `claude-vault-safari/`.
2. Run:
   ```bash
   xcrun safari-web-extension-converter claude-vault-safari
   ```
3. Build and run the generated Xcode project. For local unsigned testing, enable **Develop > Allow Unsigned Extensions** in Safari and turn the extension on under **Safari > Settings > Extensions** (distribution requires an Apple Developer account).

Because Safari does not support manifest `world: "MAIN"`, the Safari build omits Chromium/Firefox panel keys and loads `interceptor.js` via a small isolated-world `injector.js` declared alongside `web_accessible_resources` (scoped to `https://claude.ai/*`). If `claude.ai`'s page CSP blocks the injected script tag, live stream interception is unavailable, while exports, Vault, bulk ZIP, and `/usage` polling continue normally.

## Orion (Kagi WebKit)

1. Download `claude-vault-<version>-orion.zip` (keep it zipped — `manifest.json` is at the archive root).
2. In Orion (macOS): open **Tools > Extensions > Install from File...** (or `Cmd + Shift + L` > Extensions) and pick the `.zip` file. On iOS/iPadOS, use the Extensions menu's **Install from File** option.

Like Safari, the Orion build omits `side_panel`, `sidebar_action`, and manifest `world: "MAIN"`, using `injector.js` instead. Orion implements its own WebKit WebExtension bridge with partial MV3 coverage, so verify extension APIs on your Orion version.

## What the extension can access

| Permission | Why |
| --- | --- |
| `https://claude.ai/*` | Read your conversation and usage data when you ask; run a small page-side watcher that reads limit information |
| `scripting` | Load the reader into a claude.ai tab that was already open |
| `storage` | Your settings and the usage numbers (no conversation text) |

No data leaves your device. See [Privacy policy](../policies/privacy.md). Turn off both **Usage tracking** and **Cache timer** in Settings to stop both kinds of observation.

## Troubleshooting

- **"Open a Claude conversation":** you are not on a claude.ai chat. Open a conversation on claude.ai — or, if you have saved chats in the **Local vault**, export the **Latest saved in vault** right from the popup.
- **Diagnostics says "Page (API failed)":** the export still worked but only from what the page shows. Click **Copy diagnostics**
  and open an issue; Claude may have changed its API.
- **Gauge says "No data yet":** press **Refresh** with a claude.ai tab open, or send a message. Free accounts may not
  receive percentages from Claude; you will then see an estimated reset time instead.
- **Missing or wrong messages:** reload the chat, press **Reload chat**, and compare the message count. If it persists, use
  **Copy diagnostics** and **Copy structure** (the structure contains no message text).
- **PDF:** select **PDF** and choose **Download PDF**. **Preview** shows a preview in a new tab.
- **Firefox: nothing happens on claude.ai:** open `about:addons`, select the extension, and under **Permissions** allow access to claude.ai. (In testing, Firefox 162 granted this automatically for a temporary add-on, but permanently installed add-ons can differ.)
- **Anything looks off:** open **Diagnostics** in the popup and use **Copy diagnostics** or **Copy structure**.
- **Firefox says the add-on "appears to be corrupt":** you installed the unsigned `.xpi` permanently. Use the temporary path or a signed build.

## Build from source

```bash
corepack enable            # or: npm i -g pnpm@10
pnpm install
pnpm build                 # extension/dist/{chromium,firefox,safari,orion,release}, standalone/dist
```
