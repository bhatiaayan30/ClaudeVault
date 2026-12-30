# Parser spec (DOM fallback)

The primary path reads Claude's JSON API (see `api-contract.md`). This page documents the **fallback**: how the rendered
Claude.ai page becomes a `Conversation` when the API path fails. Diagnostics (visible in the popup below **Local vault** and above **Settings** whenever a live chat is loaded) show `Page (API failed)` when it is used, alongside a completeness alert inside the export card.

How a Claude.ai page becomes a `Conversation`. Code lives in `shared/src/parsers/` and
`shared/src/dom-to-markdown.ts`; it has no browser-extension dependencies, so the same code can run in the CLI later.

## Pipeline

1. **Find turns** (`collectTurns`): for each spec in `PARSERS` (priority order) select user and assistant
   message elements in document order. Nested matches are dropped so a wrapper never yields two messages.
2. **Pick a parser:** the first spec that finds any turn wins. All specs are still evaluated so diagnostics can
   report disagreement (for example, "another parser found more messages").
3. **Convert content:**
   - user messages: plain text exactly as typed (`elementToPlainText`);
   - assistant messages: HTML to Markdown (`elementToMarkdown`).
4. **Derive fields** from the Markdown: fenced code blocks, links, token estimate (about 4 characters per token).
5. **Diagnostics:** parser used, counts, per-parser turn counts, warnings.

## Parser versions

| id | version | matches | status |
| --- | --- | --- | --- |
| `dom-v1` | 1.0.0 | user: `[data-testid="user-message"]`; assistant: `.font-claude-response, .font-claude-message`; title: `[data-testid="chat-title-button"]`; model: `[data-testid="model-selector-dropdown"]` | primary |
| `dom-heuristic` | 1.0.0 | substring selectors on `font-user` / `font-claude` classes and `*-message` test ids | fallback only |

> **Unverified against the live site.** These selectors come from known Claude.ai markup and the synthetic fixture
> in `shared/test/fixtures/chat-v1.html`. Validate them on a real conversation and record the result here.

## HTML to Markdown rules

| Source | Output |
| --- | --- |
| `h1`-`h6`, `p`, `strong`, `em`, `del`, `code`, `a`, `blockquote`, `hr` | Standard Markdown; relative links resolved against `https://claude.ai`; `javascript:` links dropped |
| `ul` / `ol` (nested, `start`) | `-` / `1.` lists with correct indentation |
| `table` | GFM table, `\|` escaped, first row is the header |
| `pre > code` | Fenced block. Language from `language-*` class, `data-language`, or the small label element before the block. Fence is longer than any backtick run in the code |
| KaTeX (`.katex`, `.katex-display`) | Original LaTeX from the `application/x-tex` annotation: `$...$` and `$$...$$` |
| `.artifact-block-cell` | `> **Artifact:** <title>` plus an `artifacts[]` entry (content is not in the page DOM) |
| `button`, `svg`, `script`, `style`, `[hidden]`, `.sr-only` | Ignored |
| Plain text | Escapes `` ` `` `*` `$` `<` `\`, `_` at word edges, and line-leading `#`, `>`, `-`, `+`, `1.` so it cannot turn into markup |

The Markdown exporter then shifts headings inside messages down by 2 levels (outside code fences) so they nest
under the `## User` / `## Claude` role headings.

## Warnings the diagnostics can raise

No messages found; not a `/chat/<id>` URL; fallback parser used; another parser found more messages; response
still streaming; first message not from the user; same role twice in a row; empty messages; title or model not
found.

## Known gaps in the DOM layer

- Timestamps and conversation ids beyond the URL: not in the DOM (the API path has them).
- Artifact content, "thinking" blocks, attachments and uploaded files: not captured from the DOM.
- Branches from edited messages: only the branch currently visible is exported.
- Very long chats that load lazily: scroll to the top first, then export, and check the message count.

## Adding a parser version

1. Add a new `SelectorSpec` in `specs.ts` (new `id` or bumped `version`); do not edit the old one.
2. Add it to `PARSERS` in priority order.
3. Save a (sanitized) HTML sample under `shared/test/fixtures/` and add a test.
4. Update the table above.
