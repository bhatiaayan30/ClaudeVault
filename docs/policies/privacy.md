# Privacy and security

**Claude Vault has no backend, analytics or telemetry.** It makes requests only to `https://claude.ai`, using your
existing logged-in session, to read your own conversation and usage data, the same data the site already loads.

## What it reads

Opening the popup, using the side panel or reloading a chat reads the current Claude conversation automatically for preview and export. The page button reads the chat when you click it. Bulk operations read the list and selected conversations on request.

Usage tracking and Cache timer are both on by default. You can switch them off independently in Settings.

- **Usage tracking** enables account usage requests and observations of response headers, limit events, usage responses, 429 errors and page banners. Turning it off stops new account usage requests and updates. Existing readings can remain on the device.
- **Cache timer** works independently. When only this timer is enabled, successful send requests update a local timestamp without processing account percentages or response bodies. Turn both switches off to disable both kinds of observation.

## The vault

Saving, importing or leaving **Also save to the vault** checked stores full conversation text locally in IndexedDB. The popup, viewer and Vault can read that data. Partial copies have their own local IDs. Anyone with access to the browser profile may be able to read saved chats.

Unfinished bulk jobs keep selection IDs, titles, sync timestamps, progress, settings and failure summaries locally, even with Vault saving off. Unsaved chat bodies stay in memory during packaging. **Dismiss** removes the job. **Clear vault** removes conversations, search indexes and all job records. It leaves settings, usage history and downloaded files alone.

Opening a live preview can put a temporary copy in browser session storage. The viewer requests removal on read and accepts handoffs younger than 60 seconds. An unread handoff can remain until the browser session ends.

## What it stores (`storage.local`, on your device)

- Your extension settings (default format, appearance, usage tracking, quick export button, context instructions, include thinking, include images & files, filename template, and context token budget).
- Optional attachment fetching (off by default): when enabled, fetches same-origin `https://claude.ai/*` images/files using your existing session, enforcing a 10 MB per-file and 50 MB per-export cap. Cross-origin URLs are always rejected.
- Cache activity includes chat IDs and latest send times. Each new send prunes this list to at most 128 recent chats in a two-hour window.
- Usage numbers: per window a percentage, a reset time, a status and when it was observed, plus timestamps of messages
  you sent (kept for 8 days, at most 2000).
- No conversation text in settings or usage storage. Exports—including locally generated PDFs—go straight to your browser's download folder.

## Permissions

| Permission | Why |
| --- | --- |
| `https://claude.ai/*` | Read the conversation and usage data; run the page-side limit watcher |
| `scripting` | Load the reader into a claude.ai tab that was open before you installed |
| `storage` | Settings, usage readings, cache timestamps and temporary preview handoffs |
| `sidePanel` | Chrome and Edge side panel |

## Security notes

- Exported HTML contains no scripts and forbids network access; text from conversations is always escaped.
- Links with schemes other than http(s)/mailto are dropped. CSV cells that start with `=`, `+`, `-` or `@` are neutralised.
- The page-side script cannot be trusted by the extension (the page can post to itself), so every message is re-validated
  before storage; the worst a malicious page could do is show wrong numbers in your own gauge.
- Development tooling: Turborepo telemetry is disabled by `postinstall`. Nothing in the shipped extension is tracked.
