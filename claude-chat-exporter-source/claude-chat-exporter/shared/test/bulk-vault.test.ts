// Articulated by Ayan Bhatia

import 'fake-indexeddb/auto';
import { strFromU8, unzipSync } from 'fflate';
import YAML from 'yaml';
import { describe, expect, it, vi } from 'vitest';
import {
  ApiError, chunkConversation, chunkMarkdown, fetchConversationList, notionFileName, parseConversationList,
  renderNotionCsv, renderNotionPage, renderObsidianIndex, renderObsidianNote, renderRagJsonl, toTag, topicsFor, type Conversation,
} from '../src';
import { buildPackage, runBulk, sleepAbortable, zipPackage } from '../src/bulk';
import { needsSync, openVault, parseQuery, sameInstant, searchDocs, toDoc, vaultId } from '../src/vault';

const NOW = new Date('2026-12-07T10:00:00Z');
const ORG = '0aaaaaaa-1111-2222-3333-444444444444';

function mk(id: string, title: string, texts: string[], extra: Partial<Conversation> = {}): Conversation {
  const messages = texts.map((markdown, i) => ({
    index: i, role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant', markdown,
    codeBlocks: /```/.test(markdown) ? [{ language: '', code: '' }] : [], artifacts: [], links: [], tokenEstimate: Math.ceil(markdown.length / 4), createdAt: '2026-12-01T10:00:00Z',
  }));
  return { schemaVersion: 1, id, title, url: `https://claude.ai/chat/${id}`, model: 'claude-sonnet-4-5', createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-02T09:00:00Z', exportedAt: NOW.toISOString(), messages, tokenEstimate: messages.reduce((n, m) => n + m.tokenEstimate, 0), source: { kind: 'api', parserId: 'api-v1', parserVersion: '1' }, ...extra };
}
const rust = mk('c1', 'Rust ownership and borrowing', ['Explain Rust ownership, borrowing and lifetimes.', 'Ownership means each value has one owner. Borrowing lets you reference a value without taking ownership. Lifetimes track how long references live.', 'Show a borrow checker example', 'Here:\n\n```rust\nfn main() { let s = String::from("hi"); let r = &s; println!("{r}"); }\n```']);
const rust2 = mk('c2', 'Rust lifetimes deep dive', ['What are lifetimes in Rust?', 'Lifetimes describe how long borrowing references remain valid; the borrow checker enforces ownership rules.'], { createdAt: '2026-11-15T09:00:00Z', updatedAt: '2026-11-16T09:00:00Z' });
const cook = mk('c3', 'Sourdough starter tips', ['How do I feed a sourdough starter?', 'Feed equal weights of flour and water daily; discard half first. Keep it warm for a lively starter.'], { model: 'claude-opus-4-1', createdAt: '2026-10-03T09:00:00Z', updatedAt: '2026-10-04T09:00:00Z' });

const json = (b: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(b), { status }));
const deps = (f: unknown) => ({ fetch: f as typeof fetch, cookie: `lastActiveOrg=${ORG}`, origin: 'https://claude.ai' });

describe('conversation list', () => {
  it('parses arrays and wrapped arrays, skipping junk', () => {
    const items = [{ uuid: 'a', name: ' Hi ', model: 'm', created_at: 'c', updated_at: 'u', is_starred: true }, { name: 'no id' }, 7, { uuid: 'b' }];
    expect(parseConversationList(items)).toEqual([{ id: 'a', title: 'Hi', model: 'm', createdAt: 'c', updatedAt: 'u', starred: true }, { id: 'b', title: 'Untitled conversation', model: undefined, createdAt: undefined, updatedAt: undefined, starred: false }]);
    expect(parseConversationList({ data: items }).length).toBe(2);
    expect(parseConversationList('nope')).toEqual([]);
  });
  it('pages while the API honours limit/offset and sorts newest first', async () => {
    const all = Array.from({ length: 5 }, (_, i) => ({ uuid: `u${i}`, name: `T${i}`, updated_at: `2026-12-0${i + 1}T00:00:00Z` }));
    const f = vi.fn((url: string) => { const o = Number(/offset=(\d+)/.exec(url)![1]); const l = Number(/limit=(\d+)/.exec(url)![1]); return json(all.slice(o, o + l)); });
    const list = await fetchConversationList(deps(f), { pageSize: 2 });
    expect(list.map((c) => c.id)).toEqual(['u4', 'u3', 'u2', 'u1', 'u0']);
    expect(f).toHaveBeenCalledTimes(3);
  });
  it('stops when the API ignores paging parameters (same page every time)', async () => {
    const all = Array.from({ length: 4 }, (_, i) => ({ uuid: `u${i}`, name: `T${i}` }));
    const f = vi.fn(() => json(all));
    expect((await fetchConversationList(deps(f), { pageSize: 2 })).length).toBe(4);
    expect(f.mock.calls.length).toBeLessThanOrEqual(2);
  });
  it('falls back to the plain endpoint if paging parameters are rejected', async () => {
    const f = vi.fn((url: string) => (url.includes('limit=') ? json({}, 400) : json([{ uuid: 'a', name: 'A' }])));
    expect((await fetchConversationList(deps(f))).map((c) => c.id)).toEqual(['a']);
  });
  it('surfaces real failures', async () => {
    await expect(fetchConversationList(deps(() => json({}, 403)))).rejects.toThrow('HTTP 403');
  });
});

describe('runBulk: polite, resilient, cancellable', () => {
  const items = ['a', 'b', 'c'].map((id) => ({ id, title: id.toUpperCase() }));
  const instant = vi.fn(async () => undefined);
  it('runs one at a time with a pause between items (not before the first or after the last)', async () => {
    const sleep = vi.fn(async (_ms: number) => undefined);
    const order: string[] = [];
    const r = await runBulk(items, async (i) => (order.push(i.id), i.id), { delayMs: 500, sleep });
    expect(order).toEqual(['a', 'b', 'c']);
    expect(r.ok.map((x) => x.value)).toEqual(['a', 'b', 'c']);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([500, 500]);
  });
  it('retries 429 and 5xx with growing waits, then succeeds', async () => {
    const sleep = vi.fn(async (_ms: number) => undefined);
    let tries = 0;
    const r = await runBulk([items[0]], async () => { if (++tries < 3) throw new ApiError('slow down', 429); return 'ok'; }, { delayMs: 0, retryBaseMs: 100, sleep });
    expect(r.ok).toHaveLength(1);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([100, 200]);
  });
  it('does not retry hard failures and reports each failure with its reason', async () => {
    const f = vi.fn(async (i: { id: string }) => { if (i.id === 'b') throw new ApiError('Could not fetch conversation data (HTTP 404).', 404); return i.id; });
    const r = await runBulk(items, f, { delayMs: 0, sleep: instant });
    expect(r.ok.map((x) => x.id)).toEqual(['a', 'c']);
    expect(r.failed).toEqual([{ id: 'b', title: 'B', error: 'Could not fetch conversation data (HTTP 404).' }]);
    expect(f.mock.calls.filter((c) => c[0].id === 'b')).toHaveLength(1);
  });
  it('gives up after the retry budget', async () => {
    const f = vi.fn(async () => { throw new ApiError('busy', 503); });
    const r = await runBulk([items[0]], f, { retries: 2, delayMs: 0, retryBaseMs: 1, sleep: instant });
    expect(f).toHaveBeenCalledTimes(3);
    expect(r.failed).toHaveLength(1);
  });
  it('cancels between items and says so', async () => {
    const ac = new AbortController();
    const r = await runBulk(items, async (i) => { if (i.id === 'a') ac.abort(); return i.id; }, { delayMs: 0, sleep: instant, signal: ac.signal });
    expect(r.cancelled).toBe(true);
    expect(r.ok.map((x) => x.id)).toEqual(['a']);
  });
  it('reports progress', async () => {
    const seen: string[] = [];
    await runBulk(items, async () => 1, { delayMs: 0, sleep: instant, onProgress: (p) => seen.push(`${p.done}/${p.total}`) });
    expect(seen[0]).toBe('0/3');
    expect(seen.at(-1)).toBe('3/3');
  });
  it('sleepAbortable wakes up on abort', async () => {
    vi.useFakeTimers();
    const ac = new AbortController();
    const p = sleepAbortable(60_000, ac.signal);
    ac.abort();
    await expect(p).resolves.toBeUndefined();
    vi.useRealTimers();
  });
});

describe('topics', () => {
  it('prefers distinctive words, ignores stop words and code', () => {
    const t = topicsFor([rust, rust2, cook], 5);
    expect(t[0]).toEqual(expect.arrayContaining(['ownership', 'borrowing']));
    expect(t[2]).toEqual(expect.arrayContaining(['sourdough', 'starter']));
    expect(t.flat()).not.toContain('the');
    expect(t.flat()).not.toContain('println');
    expect(topicsFor([rust, rust2, cook], 5)).toEqual(t);
  });
  it('makes tags Obsidian and Notion accept', () => {
    expect(toTag('Café Münster')).toBe('café-münster');
    expect(toTag('c++ / rust!')).toBe('c-rust');
  });
});

describe('Obsidian', () => {
  const note = renderObsidianNote(rust, { topics: ['ownership', 'Borrow Checker'], related: [{ name: '2026-11-15_rust-lifetimes-deep-dive', title: 'Rust lifetimes: deep | dive', shared: ['rust', 'lifetimes'] }] });
  it('has valid YAML properties with tags, aliases, dates and counts', () => {
    const fm = YAML.parse(/^---\n([\s\S]*?)\n---\n/.exec(note)![1]) as Record<string, unknown>;
    expect(fm).toMatchObject({ title: 'Rust ownership and borrowing', aliases: ['Rust ownership and borrowing'], messages: 4, model: 'claude-sonnet-4-5', conversation_id: 'c1', source: 'https://claude.ai/chat/c1' });
    expect(fm.tags).toEqual(['claude', 'ownership', 'borrow-checker']);
    expect(String(fm.created)).toMatch(/2026-12-01/);
  });
  it('has the callout, role headings, Related backlinks with safe aliases, and nested headings', () => {
    expect(note).toContain('> [!info] Claude conversation');
    expect(note).toContain('## Human — 2026-12-01 10:00 UTC');
    expect(note).toContain('- [[2026-11-15_rust-lifetimes-deep-dive|Rust lifetimes: deep   dive]] (shared: rust, lifetimes)');
    const h = renderObsidianNote(mk('x', 'T', ['# Big heading\ntext']));
    expect(h).toContain('### Big heading');
  });
  it('index groups by month, newest first', () => {
    const idx = renderObsidianIndex([{ name: 'n1', conv: rust, topics: ['a'] }, { name: 'n3', conv: cook, topics: [] }], NOW.toISOString());
    expect(idx.indexOf('## 2026-12')).toBeLessThan(idx.indexOf('## 2026-10'));
    expect(idx).toContain('[[n1|Rust ownership and borrowing]] · 4 messages · a');
  });
});

describe('Notion', () => {
  it('pages have no frontmatter; the CSV carries the properties and neutralises formulas', () => {
    expect(renderNotionPage(rust).startsWith('# Rust ownership and borrowing\n')).toBe(true);
    expect(renderNotionPage(rust)).not.toContain('---\ntitle');
    const csv = renderNotionCsv([{ name: '=cmd|calc', conv: mk('z', 'x, "y"', ['a'], { model: undefined }), tags: ['claude', 'a'] }]).split('\n');
    expect(csv[0]).toBe('Name,Created,Updated,Model,Messages,Tokens,Tags,Source');
    expect(csv[1].startsWith("'=cmd|calc,")).toBe(true);
    expect(csv[1]).toContain('"claude, a"');
  });
  it('keeps unicode titles as file names and removes path characters', () => {
    expect(notionFileName('日本語: a/b?')).toBe('日本語- a-b');
    expect(notionFileName('')).toBe('Untitled');
  });
});

describe('RAG chunking', () => {
  const long = Array.from({ length: 30 }, (_, i) => `Paragraph ${i} ${'word '.repeat(40)}`.trim()).join('\n\n');
  it('keeps short messages as one chunk', () => {
    expect(chunkMarkdown('Just a short answer.')).toEqual([{ text: 'Just a short answer.', hasCode: false }]);
    expect(chunkMarkdown('   \n\n ')).toEqual([]);
  });
  it('packs paragraphs near the target, never above the max, with overlap between chunks', () => {
    const chunks = chunkMarkdown(long, { targetTokens: 200, maxTokens: 300, overlapTokens: 60 });
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) expect(Math.ceil(c.text.length / 4)).toBeLessThanOrEqual(300);
    const lastOfFirst = chunks[0].text.split('\n\n').at(-1)!;
    expect(chunks[1].text.startsWith(lastOfFirst)).toBe(true);
    expect(chunkMarkdown(long, { targetTokens: 200, maxTokens: 300, overlapTokens: 0 })[1].text.startsWith(lastOfFirst)).toBe(false);
  });
  it('keeps code whole when it fits, and splits oversized code into valid fenced pieces', () => {
    const small = chunkMarkdown('Intro\n\n```js\nconst a = 1;\n```\n\nOutro');
    expect(small).toHaveLength(1);
    expect(small[0].hasCode).toBe(true);
    const big = '```python\n' + Array.from({ length: 200 }, (_, i) => `print(${i})`).join('\n') + '\n```';
    const pieces = chunkMarkdown(big, { targetTokens: 100, maxTokens: 150 });
    expect(pieces.length).toBeGreaterThan(2);
    for (const p of pieces) {
      expect(p.text.startsWith('```python\n')).toBe(true);
      expect(p.text.endsWith('\n```')).toBe(true);
      expect(Math.ceil(p.text.length / 4)).toBeLessThanOrEqual(150);
    }
    expect(pieces.map((p) => p.text.split('\n').filter((l) => l.startsWith('print(')).length).reduce((a, b) => a + b, 0)).toBe(200);
  });
  it('splits a giant unbroken paragraph', () => {
    const giant = 'x'.repeat(10_000);
    const c = chunkMarkdown(giant, { targetTokens: 100, maxTokens: 150 });
    expect(c.length).toBeGreaterThan(10);
    for (const p of c) expect(Math.ceil(p.text.length / 4)).toBeLessThanOrEqual(150);
  });
  it('produces stable ids and embed text with context, as parseable JSONL', () => {
    const chunks = chunkConversation(rust);
    expect(chunks[0]).toMatchObject({ id: 'c1:0:0', conversation_id: 'c1', role: 'user', message_index: 0, chunk_index: 0, chunk_count: 1, model: 'claude-sonnet-4-5' });
    expect(chunks[0].embed_text).toBe('Conversation: Rust ownership and borrowing\nSpeaker: Human\n\nExplain Rust ownership, borrowing and lifetimes.');
    expect(chunks.find((c) => c.has_code)).toBeTruthy();
    const lines = renderRagJsonl([rust, cook], { contextPrefix: false }).trimEnd().split('\n');
    expect(lines.every((l) => JSON.parse(l).id)).toBe(true);
    expect(JSON.parse(lines[0]).embed_text).toBe(JSON.parse(lines[0]).text);
    expect(renderRagJsonl([rust, cook])).toBe(renderRagJsonl([rust, cook]));
  });
});

describe('buildPackage + zipPackage', () => {
  const convs = [rust, rust2, cook];
  const unzip = (b: Uint8Array) => Object.fromEntries(Object.entries(unzipSync(b)).map(([k, v]) => [k, strFromU8(v)]));
  it('Markdown: one file per conversation, deterministic names, index and manifest', async () => {
    const pkg = await buildPackage(convs, 'md', { now: NOW });
    const files = unzip(zipPackage(pkg));
    const root = 'claude-export-md-2026-12-07/';
    expect(Object.keys(files)).toEqual([`${root}2026-12-01_rust-ownership-and-borrowing_claude-sonnet-4-5.md`, `${root}2026-10-03_sourdough-starter-tips_claude-opus-4-1.md`, `${root}2026-11-15_rust-lifetimes-deep-dive_claude-sonnet-4-5.md`, `${root}INDEX.md`, `${root}manifest.json`].sort((a, b) => a.localeCompare(b)));
    expect(files[`${root}INDEX.md`]).toContain('## 2026-12');
    expect(JSON.parse(files[`${root}manifest.json`])).toMatchObject({ format: 'md', count: 3 });
  });
  it('de-duplicates identical file names', async () => {
    const pkg = await buildPackage([cook, { ...cook }], 'md', { now: NOW });
    expect(pkg.files.map((f) => f.path).filter((p) => p.endsWith('.md') && p !== 'INDEX.md')).toEqual(['2026-10-03_sourdough-starter-tips_claude-opus-4-1.md', '2026-10-03_sourdough-starter-tips_claude-opus-4-1-2.md']);
  });
  it('the ZIP is byte-identical for identical input', async () => {
    const a = zipPackage(await buildPackage(convs, 'obsidian', { now: NOW }));
    const b = zipPackage(await buildPackage(convs, 'obsidian', { now: NOW }));
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });
  it('Obsidian: notes, index, and backlinks between related conversations only', async () => {
    const files = unzip(zipPackage(await buildPackage(convs, 'obsidian', { now: NOW })));
    const root = 'claude-export-obsidian-2026-12-07/Claude Archive/';
    expect(Object.keys(files)).toContain(`${root}Claude Index.md`);
    const rustNote = files[`${root}2026-12-01_rust-ownership-and-borrowing.md`];
    expect(rustNote).toContain('## Related');
    expect(rustNote).toContain('[[2026-11-15_rust-lifetimes-deep-dive|');
    expect(rustNote).not.toContain('sourdough');
    expect(files[`${root}2026-10-03_sourdough-starter-tips.md`]).not.toContain('## Related');
  });
  it('Notion: CSV rows match page file names', async () => {
    const files = unzip(zipPackage(await buildPackage([rust, mk('d', 'Rust ownership and borrowing', ['hi'])], 'notion', { now: NOW })));
    const root = 'claude-export-notion-2026-12-07/';
    const csv = files[`${root}Claude Conversations.csv`].split('\n');
    const names = csv.slice(1, 3).map((l) => l.split(',')[0]);
    expect(names).toEqual(['Rust ownership and borrowing', 'Rust ownership and borrowing-2']);
    for (const n of names) expect(files[`${root}Claude Conversations/${n}.md`]).toBeTruthy();
    expect(files[`${root}README.txt`]).toContain('Markdown & CSV');
  });
  it('RAG: chunks.jsonl with a manifest describing the chunking', async () => {
    const files = unzip(zipPackage(await buildPackage(convs, 'rag', { now: NOW })));
    const root = 'claude-export-rag-2026-12-07/';
    expect(files[`${root}chunks.jsonl`].trimEnd().split('\n').length).toBeGreaterThanOrEqual(8);
    expect(JSON.parse(files[`${root}manifest.json`]).chunking).toEqual({ targetTokens: 350, maxTokens: 500, overlapTokens: 40, contextPrefix: true });
  });
  it('DOCX and the other formats build too', async () => {
    const docx = unzip(zipPackage(await buildPackage([rust], 'docx', { now: NOW })));
    expect(Object.keys(docx).some((k) => k.endsWith('.docx'))).toBe(true);
    for (const f of ['json', 'html', 'txt', 'csv', 'context'] as const) {
      expect((await buildPackage([rust, cook], f, { now: NOW })).files.length).toBe(4);
    }
  });
});

describe('vault (IndexedDB)', () => {
  it('saves, reads, lists newest first, replaces on re-save, deletes and clears', async () => {
    const v = await openVault(indexedDB, `t-${Math.random()}`);
    for (const c of [rust, rust2, cook]) await v.put(c, NOW);
    expect((await v.list()).map((m) => m.id)).toEqual(['c1', 'c2', 'c3']);
    const rec = await v.get('c1');
    expect(rec?.conversation.messages).toHaveLength(4);
    expect(rec).toMatchObject({ title: 'Rust ownership and borrowing', messageCount: 4, savedAt: NOW.toISOString() });
    await v.put({ ...rust, title: 'Renamed', updatedAt: '2026-12-09T00:00:00Z' }, NOW);
    expect((await v.list())).toHaveLength(3);
    expect((await v.get('c1'))?.title).toBe('Renamed');
    expect((await v.all()).length).toBe(3);
    await v.delete('c2');
    expect((await v.list()).map((m) => m.id)).toEqual(['c1', 'c3']);
    expect(await v.get('c2')).toBeUndefined();
    await v.clear();
    expect(await v.list()).toEqual([]);
    v.close();
  });
  it('persists across reopen', async () => {
    const name = `t-${Math.random()}`;
    const a = await openVault(indexedDB, name);
    await a.put(rust, NOW);
    a.close();
    expect((await (await openVault(indexedDB, name)).list()).map((m) => m.id)).toEqual(['c1']);
  });
  it('decides "changed since saved" by instant, not by string, and prefers the list marker', async () => {
    expect(sameInstant('2026-12-02T09:30:00Z', '2026-12-02T09:30:00.000000Z')).toBe(true);
    expect(sameInstant('2026-12-02T09:30:00Z', '2026-12-02T09:30:05Z')).toBe(false);
    expect(sameInstant(undefined, '2026-12-02T09:30:00Z')).toBe(false);
    const v = await openVault(indexedDB, `t-${Math.random()}`);
    const meta = await v.put({ ...rust, updatedAt: '2026-12-02T09:30:00.000000Z' }, NOW, '2026-12-02T09:31:00Z');
    expect(needsSync('2026-12-02T09:31:00Z', meta)).toBe(false); // list timestamp matches the marker
    expect(needsSync('2026-12-09T00:00:00Z', meta)).toBe(true); // changed since
    expect(needsSync('2026-12-02T09:30:00Z', { ...meta, syncMarker: undefined })).toBe(false); // falls back to the conversation's own
    expect(needsSync('2026-12-02T09:30:00Z', undefined)).toBe(true); // never saved
    v.close();
  });
  it('derives an id for page-read conversations', () => {
    expect(vaultId({ ...rust, id: undefined })).toBe('c1');
    expect(vaultId({ ...rust, id: undefined, url: '' })).toBe('local-rust-ownership-and-borrowing');
  });
});

describe('vault search', () => {
  const docs = [rust, rust2, cook].map((c) => toDoc(c.id!, c));
  const ids = (q: string) => searchDocs(docs, q).map((h) => h.id);
  it('parses the query language', () => {
    expect(parseQuery('rust "borrow checker" model:opus from:me after:2026-01-02 before:2026-02-03 in:title has:code has:artifact')).toEqual({
      terms: ['rust'], phrases: ['borrow checker'], model: 'opus', from: 'user', after: Date.parse('2026-01-02T00:00:00Z'), before: Date.parse('2026-02-03T23:59:59Z'), inTitle: true, hasCode: true, hasArtifact: true });
    expect(parseQuery('from:claude').from).toBe('assistant');
  });
  it('requires every word, anywhere in the conversation, and supports phrases', () => {
    expect(ids('rust')).toEqual(['c1', 'c2']);
    expect(ids('rust sourdough')).toEqual([]);
    expect(ids('"borrow checker"')).toEqual(expect.arrayContaining(['c1', 'c2']));
    expect(ids('"checker borrow"')).toEqual([]);
    expect(ids('LIFETIMES')).toEqual(expect.arrayContaining(['c1', 'c2']));
  });
  it('ranks title matches above body matches', () => {
    expect(ids('lifetimes')[0]).toBe('c2');
  });
  it('filters by model, date, speaker, code and title', () => {
    expect(ids('model:opus')).toEqual(['c3']);
    expect(ids('after:2026-11-20')).toEqual(['c1']);
    expect(ids('before:2026-10-31')).toEqual(['c3']);
    expect(ids('flour from:me')).toEqual([]);
    expect(ids('flour from:claude')).toEqual(['c3']);
    expect(ids('has:code')).toEqual(['c1']);
    expect(ids('sourdough in:title')).toEqual(['c3']);
    expect(ids('flour in:title')).toEqual([]);
    expect(ids('')).toEqual(['c1', 'c2', 'c3']);
  });
  it('returns highlighted snippets and title highlights, as plain data (no HTML)', () => {
    const [hit] = searchDocs(docs, 'starter');
    expect(hit.titleParts.some((p) => p.match && p.text.toLowerCase() === 'starter')).toBe(true);
    expect(hit.snippets[0].parts.some((p) => p.match)).toBe(true);
    expect(hit.snippets[0].parts.map((p) => p.text).join('').toLowerCase()).toContain('starter');
    expect(searchDocs([toDoc('x', mk('x', 'T', ['<script>alert(1)</script> flour']))], 'flour')[0].snippets[0].parts.map((p) => p.text).join('')).toContain('<script>');
  });
  it('respects limit and handles empty docs', () => {
    expect(searchDocs(docs, '', { limit: 2 })).toHaveLength(2);
    expect(searchDocs([], 'x')).toEqual([]);
  });
});

