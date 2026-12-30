# API contract

Everything the exporter assumes about claude.ai lives in `shared/src/api/` (conversations) and `shared/src/limits/`
(usage). None of it is a documented API. When Claude changes something, these are the files to patch.

## Conversation (`shared/src/api/`)

`GET /api/organizations/{orgId}/chat_conversations/{conversationId}?tree=true&rendering_mode=messages&render_all_tools=true`
with the session cookie. `orgId` comes from the `lastActiveOrg` cookie, falling back to `GET /api/organizations`.

| Field | Used for | Where |
| --- | --- | --- |
| `name`, `model`, `created_at`, `updated_at` | Title, frontmatter | `conversation.ts` |
| `current_leaf_message_uuid`, `chat_messages[].uuid / parent_message_uuid / index` | Active branch (leaf to root); fallback sort by `index` | `tree.ts` |
| `chat_messages[].sender` (`human` / `assistant`), `created_at` | Roles, per-turn timestamps | `conversation.ts` |
| `content[]` blocks: `text`, `thinking`, `tool_use`, `tool_result` | Walked in order; text kept verbatim | `renderer.ts` |
| `tool_use` `artifacts` (`id, command create/rewrite/update, type, title, language, content, old_str, new_str`) | Folded to the final version, rendered once at the last edit | `artifacts.ts` |
| `tool_use` `create_file` (`path, file_text`), `visualize:show_widget` (`title, widget_code`) | Labelled fenced blocks | `renderer.ts` |
| `attachments[]` (`file_name, file_type, file_size, extracted_content`), `files_v2[]`/`files[]` | Rendered above the message | `renderer.ts` |
| *List:* `GET /api/organizations/{org}/chat_conversations` (paged with `limit`/`offset` when honoured): `uuid`, `name`, `model`, `created_at`, `updated_at`, `is_starred` | Bulk export, vault sync | `list.ts` |
| `interrupted`, `stop_reason` (`user_canceled`, `interrupted`), `truncated` | "Response interrupted/truncated" notes | `renderer.ts` (`isInterrupted`) |

`stop_reason: "stop_sequence"` is deliberately **not** treated as an interruption.

If the call fails or returns nothing, the DOM reader (`docs/reference/parsers.md`) is used and the popup says so.

## Usage limits (`shared/src/limits/`)

The popup renders **Usage limits** (`FuelGauge`) first right under the header on every tab — even when not on `claude.ai` — and shows **Diagnostics** only when a live conversation is loaded (above **Settings**).

| Source | Format | File |
| --- | --- | --- |
| Usage endpoint | `GET /api/organizations/{org}/usage` returns `five_hour` / `seven_day` as `{ utilization: 0..100, resets_at: ISO }`; all `null` on Free | `signals.ts` |
| Classic stream | SSE `message_limit` event with `windows: { "5h": { status, resets_at (unix s), utilization 0..1 }, "7d": {...} }` | `signals.ts` |
| Newer transport | `.../ConversationService/StreamTimeline`, content-type `application/connect+proto`: 5-byte frame headers, limits in a small uncompressed protobuf frame. Parsed schema-free: a window is any message containing the string `"5h"` or `"7d"`; utilization is the first double in 0..1.5, reset the first near-term unix varint; a missing double with a valid reset means 0% | `connect.ts` |
| Response headers | `anthropic-ratelimit-unified-{5h,7d}-{utilization (0..1), reset (unix s), status}` on any claude.ai API response that carries them; `Retry-After` fills a missing reset time on a 429. These names are documented for Claude's API / Claude Code; claude.ai's own responses may not send them, in which case nothing is recorded | `signals.ts` |
| HTTP 429 | Error JSON, sometimes with limit data as a JSON string inside `message`; ignored unless it carries limit data | `signals.ts` |
| Page banners | English phrases ("You've reached your usage limit... resets at 3:00 PM") | `banner.ts` |

Behaviours worth knowing (`state.ts`): reset times jitter by about a second, so a window is identified by its first
reset time and a change under 60 s is not a new window; a window is over when its reset time has passed; an older
reading never overwrites a newer one.

Sources: the usage-endpoint and Connect-frame details follow the public write-up
["Where Claude's usage limits went: from SSE to protobuf frames"](https://claude-monitor.com/claude-usage-limits-sse-to-protobuf)
(Claude Monitor); the header names come from Claude Code / API reports; the SSE shape and the 5-hour session semantics follow Claude's own behaviour as observed by that and similar
projects. The `/usage` endpoint, the frame layout and the banner wording are the likeliest things to change.

## Contract Guard (`shared/src/contract/`)

`validate.ts` encodes the conversation and usage expectations above (the self-test also checks that the conversation list, which bulk export needs, is readable and dated) and reports every difference (renamed `chat_messages`, missing
active-branch marker, unknown sender values, new content block types, empty usage on plans without limits...). It runs on every export
(as Diagnostics warnings). The internal self-test also checks the page-side watcher, storage and site
permission. `shape.ts` produces the structure-only fingerprint used by the internal report: keys and types, plus a short whitelist of
enum-like values (sender, block type, tool name, stop reason); never message text, titles, ids or file names (unit-tested).

## What is verified and what is not

- Verified here: every parser and renderer against fixtures, including a Connect frame that matches the real capture
  byte for byte, and the real extension in real Chromium and real Firefox against a local stand-in for claude.ai.
- **Not yet verified against live claude.ai:** the conversation JSON field names above, the DOM fallback selectors, the
  banner wording, and the `/usage` response on your plan. The popup's Diagnostics (source, warnings, "Copy diagnostics",
  "Copy page structure", which contains no message text) exist to make fixing a mismatch quick.
