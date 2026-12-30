// @vitest-environment jsdom
// Articulated by Ayan Bhatia

import { describe, expect, it, vi } from 'vitest';
import {
  ApiError, clearOrgCache, conversationFromApi, conversationIdFromUrl, fetchConversation, foldArtifacts, getOrderedMessages,
  isInterrupted, languageForArtifact, languageForPath, loadConversation, orgIdFromCookie, parseRetryAfterMs, renderMarkdown,
  type ApiConversation, type ApiMessage,
} from '../src';
import { fixture, fixturePath, parseHtml, readText } from './helpers';
import { existsSync, writeFileSync } from 'node:fs';

const data = JSON.parse(fixture('api-conversation.json')) as ApiConversation;
const URL_OK = 'https://claude.ai/chat/123e4567-e89b-12d3-a456-426614174000';
const NOW = new Date('2026-12-07T10:00:00Z');
const ORG = '0aaaaaaa-1111-2222-3333-444444444444';

describe('getOrderedMessages', () => {
  it('follows the active branch from the leaf and drops abandoned branches', () => {
    expect(getOrderedMessages(data).map((m) => m.uuid)).toEqual(['m1', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9']);
  });
  it('falls back to index order when the leaf is missing, and survives cycles', () => {
    const noLeaf = { ...data, current_leaf_message_uuid: 'nope' };
    expect(getOrderedMessages(noLeaf)[0].uuid).toBe('m1');
    const cyc: ApiConversation = { current_leaf_message_uuid: 'a', chat_messages: [
      { uuid: 'a', parent_message_uuid: 'b', sender: 'human' }, { uuid: 'b', parent_message_uuid: 'a', sender: 'assistant' }] };
    expect(getOrderedMessages(cyc).map((m) => m.uuid)).toEqual(['b', 'a']);
  });
});

describe('foldArtifacts', () => {
  it('folds create + update + rewrite and keeps `$` patterns literal', () => {
    const upTo = getOrderedMessages(data).slice(0, 4); // up to the update in m5
    const { artifacts } = foldArtifacts(upTo);
    expect(artifacts.get('todo')!.content).toBe('<!doctype html>\n<p>v2 costs $& and $1</p>\n');
    const full = foldArtifacts(getOrderedMessages(data)).artifacts.get('todo')!;
    expect(full.content).toBe('<!doctype html>\n<p>v3</p>\n');
    expect(full.title).toBe('Todo App');
    expect(full.lastEdit).toEqual({ msg: 7, block: 0 });
  });
  it('warns about updates it cannot apply', () => {
    const msgs: ApiMessage[] = [
      { uuid: 'x', sender: 'assistant', content: [{ type: 'tool_use', name: 'artifacts', input: { id: 'ghost', command: 'update', old_str: 'a', new_str: 'b' } }] },
      { uuid: 'y', sender: 'assistant', content: [
        { type: 'tool_use', name: 'artifacts', input: { id: 'k', command: 'create', title: 'K', content: 'hello' } },
        { type: 'tool_use', name: 'artifacts', input: { id: 'k', command: 'update', old_str: 'zzz', new_str: 'b' } }] },
    ];
    const { warnings, artifacts } = foldArtifacts(msgs);
    expect(warnings).toHaveLength(2);
    expect(artifacts.get('k')!.content).toBe('hello');
  });
});

describe('conversationFromApi', () => {
  const { conversation: c, diagnostics: d } = conversationFromApi(data, { url: URL_OK, now: NOW });

  it('reads metadata', () => {
    expect(c).toMatchObject({ title: 'Todo app: build & ship', model: 'claude-sonnet-4-5', id: data.uuid, createdAt: data.created_at });
    expect(c.source).toEqual({ kind: 'api', parserId: 'api-v1', parserVersion: '1.0.0' });
    expect(d.source).toBe('api');
  });

  it('skips abandoned branches and tool-only turns (no blank headers)', () => {
    expect(c.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant', 'user', 'user', 'assistant']);
    expect(JSON.stringify(c)).not.toMatch(/ABANDONED|secret thoughts|SEARCH RESULT NOISE/);
  });

  it('renders attachments above the message, keeping Markdown exact', () => {
    const m = c.messages[0].markdown;
    expect(m.indexOf('**Attachment: spec.txt · text/plain · 30 B**')).toBeLessThan(m.indexOf('Build me a **todo app**.'));
    expect(m).toContain('**Attachment: spec.txt · text/plain · 30 B**\n\n```\nRequirements:\n- add\n- delete\n```');
    expect(m).toContain('- add\n- delete');
    expect(m).toContain('*[Attachment: logo.png · image/png]*');
    expect(m).toContain('*[Image: mock.png]*');
    expect(m).toContain('Use `localStorage`?');
  });

  it('wraps nested code fences in a longer fence', () => {
    const m = c.messages[1].markdown;
    expect(m).toContain('**Artifact: Notes**\n\n````markdown\nUse this:\n\n```js\nconsole.log(1)\n```\n````');
  });

  it('emits each artifact once, in its final form, at its last edit', () => {
    const all = c.messages.map((m) => m.markdown).join('\n');
    expect(all.match(/\*\*Artifact: Todo App\*\*/g)).toHaveLength(1);
    expect(c.messages[1].markdown).not.toContain('Todo App');
    expect(c.messages[6].markdown).toContain('**Artifact: Todo App**\n\n```html\n<!doctype html>\n<p>v3</p>\n```');
    expect(all).not.toContain('v1');
    expect(c.messages[6].artifacts[0]).toMatchObject({ title: 'Todo App', kind: 'artifact', language: 'html' });
  });

  it('renders files and widgets, skips other tools, and notes interruptions', () => {
    const m = c.messages[3].markdown;
    expect(m).toBe('Added.\n\n**File: /mnt/user-data/outputs/server.py**\n\n```python\nprint("hi")\n```\n\n**Widget: flow**\n\n```svg\n<svg viewBox="0 0 10 10"></svg>\n```');
    expect(c.messages[6].markdown.endsWith('Rewritten.\n\n*[Response interrupted]*')).toBe(true);
  });

  it('falls back to files when files_v2 is an empty array', () => {
    const msgData: ApiConversation = {
      uuid: 'empty-v2',
      name: 'Files fallback',
      chat_messages: [{ uuid: 'u1', sender: 'human', text: 'check', files_v2: [], files: [{ file_name: 'notes.pdf', file_type: 'application/pdf' }] }],
    };
    const rendered = conversationFromApi(msgData, { url: URL_OK, now: NOW }).conversation;
    expect(rendered.messages[0].markdown).toContain('*[File: notes.pdf · application/pdf]*');
  });

  it('captures same-origin asset URLs and rejects cross-origin/insecure ones', () => {
    const msgData: ApiConversation = {
      uuid: 'asset-test',
      name: 'Assets',
      chat_messages: [{
        uuid: 'u1',
        sender: 'human',
        text: 'look',
        files_v2: [
          { file_uuid: 'f1', file_name: 'ok.png', file_kind: 'image', mime_type: 'image/png', url: '/api/files/f1/preview' },
          { file_uuid: 'f2', file_name: 'evil.png', file_kind: 'image', mime_type: 'image/png', url: 'https://evil.example/x.png' },
        ],
      }],
    };
    const rendered = conversationFromApi(msgData, { url: URL_OK, now: NOW }).conversation;
    expect(rendered.messages[0].attachments).toHaveLength(2);
    expect(rendered.messages[0].attachments![0].sourceUrl).toBe('https://claude.ai/api/files/f1/preview');
    expect(rendered.messages[0].attachments![1].sourceUrl).toBeUndefined();
  });

  it('includes thinking only when asked', () => {
    const t = conversationFromApi(data, { url: URL_OK, now: NOW, includeThinking: true }).conversation;
    expect(t.messages[1].markdown).toContain('> **Thinking**\n>\n> secret thoughts');
  });

  it('matches the golden Markdown file (UPDATE_GOLDEN=1 regenerates)', () => {
    const out = renderMarkdown(c);
    const golden = fixturePath('api-conversation.expected.md');
    if (process.env.UPDATE_GOLDEN || !existsSync(golden)) writeFileSync(golden, out);
    expect(out).toBe(readText(golden));
    expect(out).toContain('created_at: "2026-12-01T09:00:00.000000Z"');
    expect(out).toContain('## Human — 2026-12-01 10:00 UTC\n\n**Attachment: spec.txt · text/plain · 30 B**');
  });
});

describe('helpers', () => {
  it('maps languages', () => {
    expect(languageForArtifact('application/vnd.ant.react')).toBe('jsx');
    expect(languageForArtifact('application/vnd.ant.mermaid')).toBe('mermaid');
    expect(languageForArtifact('application/vnd.ant.code', 'rust')).toBe('rust');
    expect(languageForArtifact('image/svg+xml')).toBe('svg');
    expect(languageForPath('/a/b/main.PY')).toBe('python');
    expect(languageForPath('Makefile')).toBe('');
  });
  it('only treats explicit flags as interruptions', () => {
    expect(isInterrupted({ uuid: 'a', sender: 'assistant', stop_reason: 'stop_sequence' })).toBe(false);
    expect(isInterrupted({ uuid: 'a', sender: 'assistant', interrupted: true })).toBe(true);
  });
  it('parses ids from urls and cookies', () => {
    expect(conversationIdFromUrl(URL_OK + '?x=1')).toBe(data.uuid);
    expect(conversationIdFromUrl('https://claude.ai/recents')).toBeNull();
    expect(orgIdFromCookie(`a=b; lastActiveOrg=${ORG}; c=d`)).toBe(ORG);
    expect(orgIdFromCookie('lastActiveOrg=not-a-uuid')).toBeNull();
  });
});

const jsonRes = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('fetchConversation / loadConversation', () => {
  it('uses the cookie org and the documented endpoint', async () => {
    const f = vi.fn(() => jsonRes(data));
    await fetchConversation({ fetch: f as unknown as typeof fetch, cookie: `lastActiveOrg=${ORG}`, origin: 'https://claude.ai' }, data.uuid!);
    expect(f).toHaveBeenCalledOnce();
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://claude.ai/api/organizations/${ORG}/chat_conversations/${data.uuid}?tree=true&rendering_mode=messages&render_all_tools=true`);
    expect(init).toMatchObject({ method: 'GET', credentials: 'include' });
  });

  it('falls back to /api/organizations when the cookie is missing and caches per origin', async () => {
    clearOrgCache();
    const f = vi.fn((u: string) => (u.endsWith('/api/organizations') ? jsonRes([{ uuid: 'o-api', capabilities: ['api'] }, { uuid: ORG, capabilities: ['chat'] }]) : jsonRes(data)));
    await fetchConversation({ fetch: f as unknown as typeof fetch, cookie: '', origin: 'https://claude.ai' }, data.uuid!);
    await fetchConversation({ fetch: f as unknown as typeof fetch, cookie: '', origin: 'https://claude.ai' }, data.uuid!);
    const orgCalls = f.mock.calls.filter((c) => c[0].endsWith('/api/organizations'));
    expect(orgCalls).toHaveLength(1);
    expect(f.mock.calls[1][0]).toContain(`/organizations/${ORG}/`);
    expect(parseRetryAfterMs('7')).toBe(7000);
    clearOrgCache();
  });

  it('raises clear errors', async () => {
    const deps = (f: unknown) => ({ fetch: f as typeof fetch, cookie: `lastActiveOrg=${ORG}`, origin: 'https://claude.ai' });
    await expect(fetchConversation(deps(() => jsonRes({}, 403)), 'x')).rejects.toThrow('Could not fetch conversation data (HTTP 403).');
    await expect(fetchConversation(deps(() => jsonRes({ nope: 1 })), 'x')).rejects.toThrow(ApiError);
  });

  it('refuses non-chat pages with a friendly message', async () => {
    const env = { document: parseHtml('<html></html>'), location: { href: 'https://claude.ai/recents', origin: 'https://claude.ai' }, fetch: vi.fn() as unknown as typeof fetch };
    await expect(loadConversation(env)).rejects.toThrow('Open a Claude conversation before exporting.');
  });

  it('falls back to the page when the API fails, and says so', async () => {
    const env = {
      document: parseHtml(fixture('chat-v1.html')),
      location: { href: URL_OK, origin: 'https://claude.ai' },
      fetch: (() => jsonRes({}, 500)) as unknown as typeof fetch,
    };
    const r = await loadConversation({ ...env, document: Object.assign(env.document, { cookie: '' }) }, { now: NOW });
    // cookie is empty and /api/organizations also 500s -> fallback
    expect(r.diagnostics.source).toBe('dom-fallback');
    expect(r.diagnostics.completeness).toBe('fallback');
    expect(r.diagnostics.completenessReasons.length).toBeGreaterThan(0);
    expect(r.diagnostics.apiError).toMatch(/HTTP 500/);
    expect(r.diagnostics.warnings[0]).toMatch(/Used the page instead/);
    expect(r.conversation.messages).toHaveLength(4);
  });

  it('marks completeness as partial when artifact updates fail or contract issues arise', () => {
    const partialData: ApiConversation = {
      uuid: 'partial-id',
      name: 'Partial',
      chat_messages: [
        { uuid: 'a1', sender: 'assistant', content: [{ type: 'tool_use', name: 'artifacts', input: { id: 'missing', command: 'update', old_str: 'x', new_str: 'y' } }, { type: 'text', text: 'hi' }] },
      ],
    };
    const r = conversationFromApi(partialData, { url: URL_OK, now: NOW });
    expect(r.diagnostics.completeness).toBe('partial');
    expect(r.diagnostics.completenessReasons.join(' ')).toMatch(/artifact update/i);
  });

  it('returns the API result when it works', async () => {
    const env = {
      document: Object.assign(parseHtml('<html></html>'), {}),
      location: { href: URL_OK, origin: 'https://claude.ai' },
      fetch: (() => jsonRes(data)) as unknown as typeof fetch,
    };
    Object.defineProperty(env.document, 'cookie', { value: `lastActiveOrg=${ORG}` });
    const r = await loadConversation(env, { now: NOW });
    expect(r.diagnostics.source).toBe('api');
    expect(r.diagnostics.completeness).toBe('complete');
    expect(r.diagnostics.completenessReasons).toEqual([]);
    expect(r.conversation.messages).toHaveLength(7);
  });
});
