# Bulk export, the vault, and the Obsidian / Notion / RAG exports

Open it from the popup (**Open Vault ↗**, directly below the conversation/export card — or **Notion ZIP ↗** below the export controls to jump straight to bulk export with **Notion import** pre-selected via `vault.html?section=live&format=notion`). It is a full page rather than the popup because
a popup closes the moment you click elsewhere, which would interrupt a long export. On a live `claude.ai` chat, the popup's **Local vault** card also includes a one-click **Save chat** / **Update** / **Saved** button to save the current thread directly into IndexedDB.

## Bulk export (the "Claude.ai" tab)

1. Keep a claude.ai tab open and signed in. Press **Load conversations**: the full list appears (title, model, last updated).
2. Filter by title, model or date; tick conversations, or use **Select all shown** / **Select new & changed**.
3. Pick a format and press **Export selected as ZIP**. Everything lands in one folder inside the ZIP, with an `INDEX.md` and a
   `manifest.json`. Identical input gives a byte-identical ZIP.

It is polite by design: conversations are fetched **one at a time** with a pause between requests (0.3 to 2 s, default 0.6 s). Rate
limits (429) and server errors are retried with growing waits; a conversation that fails for good (for example it was deleted) is
reported with its reason while the rest still export. **Cancel** stops between operations.

### Recover an interrupted export

- With **Also save to the vault** enabled, **Resume** fetches pending conversations and packages them with earlier saved records. **Retry failed** retries individual failures. **Export completed** packages only saved results.
- With saving disabled, **Restart all** fetches the original selection again. The extension keeps job metadata for recovery and discards temporary chat bodies when the job stops.
- Bulk capture skips incomplete results. Open a chat to retry the API or choose **Save copy** in the popup to preserve a partial capture separately.
- A storage failure stops the job. Resolve the storage issue and restart or resume from the last committed checkpoint.

## Safety nets

- **Circuit breaker:** if five conversations fail in a row (the claude.ai tab was closed, you were signed out, or you are being rate
  limited), the run stops with an explanation instead of retrying everything for minutes. Earlier successful items are included in the partial export.
- **Big exports are split:** a ZIP is built in memory, so exports above a size limit (25 / 100 / 250 MB, estimated per format; default
  100 MB) become several ZIPs named `...-part-1-of-3.zip`. The browser may ask to allow multiple downloads. Obsidian backlinks and the
  Notion CSV only reference notes in the same part.
- **Closing the tab mid-run** asks for confirmation.
- **Vault storage** is requested as *persistent* so the browser does not evict it under disk pressure; the page shows whether that was granted.
- **Preview** renders in a fully sandboxed frame (no scripts, no access to the extension) even though its content came from a conversation.

## The vault

Tick **Also save to the vault** (on by default) or press **Save selected to vault**. Conversations are stored in this browser's
IndexedDB, **on this device only**. The vault tab then gives you:

- **Offline search** across every saved message (no claude.ai tab needed), with highlighted snippets.
- **Export from the vault** in any format, again with no claude.ai tab.
- **Sync only what changed:** *Select new & changed* flags conversations that are not saved or have been updated since. (It compares
  the list's own `updated_at` at save time, so format differences between the list and the conversation cannot cause false "changed".)
- **Delete**, **Delete selected** and **Clear vault** (asks twice and erases unfinished jobs too). **Preview** opens a styled, script-free HTML view.

Saving to the vault is a deliberate choice and is the one place this tool keeps conversation text. See [Privacy policy](../policies/privacy.md).

### Restore a backup

Choose **Import JSON / ZIP**. The preview separates invalid entries, duplicates and records skipped by your conflict policy. For duplicate IDs, the newest known update or creation time wins. Ties keep the first copy. The selected policy then compares each winner with the Vault.

Imports commit in batches of 25. If a batch fails, the displayed counts refresh and the import button retries only the remaining records. Keep the Vault tab open for this retry.

### Search syntax

| You type | It means |
| --- | --- |
| `rust borrow` | both words appear somewhere in the conversation (title or any message) |
| `"borrow checker"` | the exact phrase |
| `model:opus` | model name contains "opus" |
| `from:me` / `from:claude` | only look at your messages / Claude's |
| `after:2026-01-31` `before:2026-12-31` | last-updated date range, inclusive |
| `in:title` | match titles only |
| `has:code` / `has:artifact` | conversations containing code blocks / artifacts |

Title matches rank above body matches; ties go to the most recently updated. All matching is local and case-insensitive.

## Obsidian vault (ZIP)

Unzip into your vault. You get `Claude Archive/` with one note per conversation and a `Claude Index.md` map-of-content grouped by month.

- **Properties (frontmatter):** `title`, `aliases`, `created`, `updated` (dates), `created_at`, `source`, `conversation_id`, `model`, `messages`, `tokens`,
  and `tags` (`claude` plus keyword topics).
- **Backlinks:** each note ends with a **Related** section linking (`[[note|Title]]`) to the conversations that share at least two
  topics, so Obsidian's backlinks and graph view connect your chats automatically.
- **Topics** are deterministic keyword extraction (title words weighted up, code and URLs ignored, rare words favoured). No AI, no network.
- Headings inside messages are nested under the role headings so the outline stays readable.

## Notion import (ZIP)

In Notion: **Settings > Import > Markdown & CSV**, choose the ZIP. The CSV becomes a database (Name, Created, Updated, Model, Messages,
Tokens, Tags, Source) and each conversation is a page; page file names equal the CSV `Name` values (duplicates get `-2`, `-3`) so
Notion can match them. Pages carry no frontmatter because Notion would show it as text.

> **Not verified against Notion itself.** The format is the standard Markdown + CSV bundle and is tested structurally, but I could not
> import it into a real Notion workspace. If Notion attaches the pages differently than expected, the content is still all there as
> plain pages.

## RAG chunks (`chunks.jsonl`)

One JSON object per line, ready for any embedding pipeline:

`id`, `conversation_id`, `title`, `role`, `message_index`, `chunk_index`, `chunk_count`, `created_at`, `model`, `source`, `tokens`, `has_code`,
`text`, and `embed_text` (the text prefixed with `Conversation: <title>` and `Speaker: Human|Claude`, which usually embeds better).

Chunking is structure-aware: paragraphs are packed to about 350 tokens (never above 500), fenced code blocks are kept whole and, if
oversized, split into valid fenced pieces, and short tail paragraphs overlap into the next chunk. IDs are stable
(`<conversation>:<message>:<chunk>`), so re-exports diff cleanly. The `manifest.json` records the chunking settings.
Token counts are estimates (about 4 characters per token).

## Single conversations

The popup provides the **12-format picker** (Markdown, PDF, DOCX, HTML, TXT, RTF, JSON, CSV, Context, Obsidian, RAG, LaTeX) paired with **Download `<Format>`**, **Preview**, and **Copy**. **Notion import** remains bulk-only in Vault (accessible in one click via **Notion ZIP ↗**).

When opened on a non-`claude.ai` tab with saved conversations in the Local vault, the popup shows **Latest saved in vault** (**Offline**) with a selector for the 15 most recent chats and enables the same picker, **Download**, **Copy**, and offline **Preview** (`viewer.html?vaultId=<id>`).
