# Installing without a web store

Everything here is a direct download from the project's Releases page: install from a local folder (Chromium
browsers) or a file (Firefox). Nothing is uploaded anywhere. Each release also has `SHA256SUMS.txt`:

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing     # macOS: shasum -a 256 -c SHA256SUMS.txt
```

## Chrome, Edge, Brave, Opera (any Chromium browser)

1. Download `claude-chat-exporter-<version>-chromium.zip` and unzip it. You get a folder `claude-chat-exporter-chromium`.
2. **Move that folder somewhere permanent** (for example `Documents/extensions/`). The browser loads the extension from
   this folder, so deleting or moving it removes the extension.
3. Open the extensions page: `chrome://extensions`, `edge://extensions`, `brave://extensions` or `opera://extensions`.
4. Turn on **Developer mode** (toggle in the corner of the page).
5. Click **Load unpacked** and select the `claude-chat-exporter-chromium` folder (the one containing `manifest.json`).
6. Pin the icon from the puzzle-piece menu, open a chat on claude.ai and click it.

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

1. Download `claude-chat-exporter-<version>-firefox.xpi`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select the `.xpi` file (or the `manifest.json` inside an unzipped copy).

**Keep it (permanent)**

- *Signed build:* the release `.xpi` is unsigned. Upload it as **self-distributed (unlisted)** on addons.mozilla.org, or run
  `web-ext sign --channel=unlisted`. Before signing, change `browser_specific_settings.gecko.id` in
  `extension/manifest/firefox.json` to an ID you own, then rebuild. Mozilla returns a signed `.xpi` that installs normally.
- *Developer Edition, Nightly or ESR:* set `xpinstall.signatures.required` to `false` in `about:config`, then install the unsigned `.xpi`.

Firefox 128 or newer is required (the page-side limit watcher uses `world: "MAIN"` content scripts).

## No install: bookmarklet or console script

From the release files (or `standalone/dist/` after a build):

- **Bookmarklet:** open `bookmarklet.html`, drag **Claude Export (.md)** or **Claude Copy for AI** to the bookmarks bar, open a
  chat on claude.ai and click it.
- **Console:** open a chat, open DevTools (F12), paste the contents of `claude-chat-exporter.js` and press Enter. If the
  browser blocks pasting, type `allow pasting` first.

These two only export Markdown or copy the context prompt; the other formats and the usage gauge need the extension.

## Bulk export and the vault

In the popup press **Vault: bulk export, search & Obsidian / Notion / RAG**. It opens a full page that lists your conversations, exports
many at once to a ZIP (Markdown, Obsidian vault, Notion import, RAG chunks, JSON, HTML, DOCX, TXT, CSV or context prompts), and keeps an
optional searchable archive on your device. Keep a claude.ai tab open while exporting. See [docs/bulk-and-vault.md](docs/bulk-and-vault.md).

## Safari

Not supported yet. Safari needs an Xcode project and an Apple developer account.

## What the extension can access

| Permission | Why |
| --- | --- |
| `https://claude.ai/*` | Read your conversation and usage data when you ask; run a small page-side watcher that reads limit information |
| `scripting` | Load the reader into a claude.ai tab that was already open |
| `storage` | Your settings and the usage numbers (no conversation text) |

No data leaves your device. See [PRIVACY.md](PRIVACY.md). You can turn usage tracking off in the popup's Settings.

## Troubleshooting

- **"Open a Claude conversation before exporting":** you are on a claude.ai page that is not a chat. Open a conversation.
- **Diagnostics says "Page (API failed)":** the export still worked but only from what the page shows. Click **Copy diagnostics**
  and open an issue; Claude may have changed its API.
- **Gauge says "No data yet":** press **Refresh** with a claude.ai tab open, or send a message. Free accounts may not
  receive percentages from Claude; you will then see an estimated reset time instead.
- **Missing or wrong messages:** reload the chat, press **Reload chat**, and compare the message count. If it persists, use
  **Copy diagnostics** and **Copy page structure** (the structure contains no message text).
- **PDF:** the popup opens a print view; choose "Save as PDF" as the destination.
- **Firefox: nothing happens on claude.ai:** open `about:addons`, select the extension, and under **Permissions** allow access to claude.ai. (In testing, Firefox 162 granted this automatically for a temporary add-on, but permanently installed add-ons can differ.)
- **Anything looks off:** open the popup, **Self-test**, **Run self-test**. It tells you which expectation failed and why; **Copy report** contains no message text.
- **Firefox says the add-on "appears to be corrupt":** you installed the unsigned `.xpi` permanently. Use the temporary path or a signed build.

## Build from source

```bash
corepack enable            # or: npm i -g pnpm@10
pnpm install
pnpm build                 # extension/dist/{chromium,firefox,release}, standalone/dist
```
