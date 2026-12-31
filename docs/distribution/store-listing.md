# Store Submission & Cross-Browser Matrix

## Release Artifacts (`extension/dist/release/`)

| File | Purpose | Layout |
| --- | --- | --- |
| `claude-vault-<v>-chromium-unpacked.zip` | Manual loading for Chrome, Brave, Edge, Opera, Vivaldi, Arc | Single wrapper folder (`claude-vault-chromium/`) |
| `claude-vault-<v>-chromium-store.zip` | Chrome Web Store and Microsoft Edge Add-ons upload | `manifest.json` at ZIP root |
| `claude-vault-<v>-firefox-unpacked.zip` | Manual temporary load (`about:debugging` -> `manifest.json`) | Single wrapper folder (`claude-vault-firefox/`) |
| `claude-vault-<v>-firefox.xpi` | Firefox Add-ons (AMO) upload or temporary add-on | `manifest.json` at ZIP root |
| `claude-vault-<v>-safari-unpacked.zip` | Safari Web Extension source bundle for `xcrun safari-web-extension-converter` | Single wrapper folder (`claude-vault-safari/`) |
| `claude-vault-<v>-orion.zip` | Direct **Install from File...** package for Kagi Orion | `manifest.json` at ZIP root |
| `SHA256SUMS.txt` | Integrity verification | SHA-256 checksums for all 6 release archives |

Current version: `4.0.0`. Store-only assets (`extension/store-assets/icon-300.png` and `icon-512.png`) are excluded from runtime ZIPs.

## Browser Support Matrix

| Browser | Build Target | Side Panel / Sidebar | Notes |
| --- | --- | --- | --- |
| Google Chrome (114+) | `chromium` | `side_panel` | Uses `chromium-store.zip` for CWS |
| Microsoft Edge (114+) | `chromium` | `side_panel` | Uses the same `chromium-store.zip` plus `icon-300.png` for Edge Add-ons |
| Mozilla Firefox (142+) | `firefox` | `sidebar_action` + `theme_icons` | Uses UUID `gecko.id` `{722059ce-e9bf-44f4-a6f1-141684fb180f}`; requires AMO signing for permanent install |
| Brave / Opera / Vivaldi / Arc | `chromium` | `side_panel` (where supported) | Same-origin `claude.ai` requests are unaffected by Brave Shields |
| Apple Safari (WebKit) | `safari` | — | No `world: "MAIN"` or panel keys; uses `injector.js` + `web_accessible_resources`; requires macOS + Xcode `safari-web-extension-converter` (unverified locally on Windows) |
| Kagi Orion (WebKit) | `orion` | — | No `world: "MAIN"` or panel keys; `manifest.json` at ZIP root for **Install from File...**; WebKit bridge has partial MV3 coverage (unverified locally on Windows) |

## Store Checklist

### Chrome Web Store
- Upload `claude-vault-<v>-chromium-store.zip`.
- Store icon: `extension/public/icons/icon-128.png` (and `extension/store-assets/icon-512.png` for promo graphics).
- Permission justifications:
  - `https://claude.ai/*`: read the user's own conversation and usage endpoints upon request; run the page-world usage limit watcher.
  - `scripting`: inject the content script into already-open `claude.ai` tabs predating install.
  - `storage`: persist local settings and numeric usage readings (no conversation text).
  - `sidePanel`: optional docked panel showing live usage gauge and export controls beside `claude.ai`.
- Single-purpose description: Export Claude.ai conversations locally across 12 single-chat formats (plus offline Local vault export and Notion bulk ZIP) and display Claude's own usage limits first in the popup/side panel.

### Microsoft Edge Add-ons Store
- Upload `claude-vault-<v>-chromium-store.zip`.
- Logo: `extension/store-assets/icon-300.png` (300×300 PNG).
- Mirror the permission justifications and privacy policy URL pointing to `docs/policies/privacy.md`.

### Firefox Add-ons (AMO)
1. `browser_specific_settings.gecko.id` in `extension/manifest/firefox.json` is set to permanent UUID `{722059ce-e9bf-44f4-a6f1-141684fb180f}` (keep it unchanged across updates).
2. Run `npx --yes web-ext@10.10.0 lint --source-dir extension/dist/firefox --warnings-as-errors`.
3. Upload `claude-vault-<v>-firefox.xpi` as **listed** or **self-distributed (unlisted)** — or configure `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` GitHub Actions secrets so `release.yml` signs automatically.
4. `data_collection_permissions.required` is already set to `["none"]`.
