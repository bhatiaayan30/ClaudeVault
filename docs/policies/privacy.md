# Privacy and security

**The extension has no server and sends nothing anywhere.** It makes requests only to `https://claude.ai`, using your
existing logged-in session, to read your own conversation and usage data, the same data the site already loads.

## What it reads

- **Your conversation**, only when you click an export button (or the optional "Export MD" button on the page).
- **Limit information** from claude.ai's own network traffic while you use it (status codes, rate-limit headers, `message_limit` events,
  limit frames, usage responses, and the body of 429 errors) and from limit banners shown in the page. It never reads
  or keeps message text from these. You can switch this off under Settings; the page-side script then does nothing.

## The vault (only if you use it)

When you press **Save chat** / **Update** in the popup, **Save selected to vault**, or leave **Also save to the vault** ticked during a bulk export, the **full text of those
conversations** is stored in this browser's IndexedDB on your device. It never leaves the device, is only ever read by the extension's popup (offline latest-chat export and saved count) and Vault page, and
you can delete single conversations or **Clear vault** at any time (browser site-data clearing also removes it). Nothing is stored there unless you ask.
Anyone with access to your browser profile can read it, so treat it like your downloads folder.

## What it stores (`storage.local`, on your device)

- Your extension settings (default format, appearance, usage tracking, quick export button, context instructions, include thinking, include images & files, filename template, and context token budget).
- Optional attachment fetching (off by default): when enabled, fetches same-origin `https://claude.ai/*` images/files using your existing session, enforcing a 10 MB per-file and 50 MB per-export cap. Cross-origin URLs are always rejected.
- Usage numbers: per window a percentage, a reset time, a status and when it was observed, plus timestamps of messages
  you sent (kept for 8 days, at most 2000).
- No conversation text in settings or usage storage. Exports—including locally generated PDFs—go straight to your browser's download folder.

## Permissions

| Permission | Why |
| --- | --- |
| `https://claude.ai/*` | Read the conversation and usage data; run the page-side limit watcher |
| `scripting` | Load the reader into a claude.ai tab that was open before you installed |
| `storage` | Settings and usage numbers |

## Security notes

- Exported HTML contains no scripts and forbids network access; text from conversations is always escaped.
- Links with schemes other than http(s)/mailto are dropped. CSV cells that start with `=`, `+`, `-` or `@` are neutralised.
- The page-side script cannot be trusted by the extension (the page can post to itself), so every message is re-validated
  before storage; the worst a malicious page could do is show wrong numbers in your own gauge.
- Development tooling: Turborepo telemetry is disabled by `postinstall`. Nothing in the shipped extension is tracked.
