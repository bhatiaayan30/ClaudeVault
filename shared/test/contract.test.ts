// @vitest-environment jsdom
// Articulated by Ayan Bhatia

import { describe, expect, it } from 'vitest';
import { loadConversation, selfTestApi, shapeOf, summarizeChecks, validateConversation, validateUsage, type ApiConversation } from '../src';
import { fixture, parseHtml } from './helpers';

const healthy = JSON.parse(fixture('api-conversation.json')) as ApiConversation;
const ORG = '0aaaaaaa-1111-2222-3333-444444444444';
const URL_OK = 'https://claude.ai/chat/123e4567-e89b-12d3-a456-426614174000';
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const levels = (d: unknown) => validateConversation(d).issues.map((i) => i.level);

describe('shapeOf: a fingerprint that never leaks content', () => {
  const text = JSON.stringify(shapeOf(healthy));
  it('keeps structure and enum-like values', () => {
    for (const keep of ['chat_messages', 'current_leaf_message_uuid', 'tool_use', 'artifacts', 'visualize:show_widget', 'create_file', '=human', '=assistant', 'string:uuid', 'string:iso-date', 'old_str', '$array']) {
      expect(text).toContain(keep);
    }
  });
  it('contains no titles, message text, file names, ids or secrets', () => {
    for (const secret of ['Todo app', 'Build me', 'localStorage', 'secret thoughts', 'Requirements', 'spec.txt', 'logo.png', 'mock.png', 'server.py', '123e4567', 'SEARCH RESULT', 'v3', 'todo apps']) {
      expect(text, secret).not.toContain(secret);
    }
  });
  it('masks uuid-shaped keys, caps variants and depth, and is deterministic', () => {
    const s = shapeOf({ [ORG]: { a: 1 }, deep: { a: { b: { c: { d: { e: { f: { g: { h: 1 } } } } } } } } });
    expect(JSON.stringify(s)).not.toContain(ORG);
    expect(JSON.stringify(s)).toContain('<uuid>');
    expect(JSON.stringify(s)).toContain('…');
    expect(JSON.stringify(shapeOf(healthy))).toBe(text);
  });
  it('only keeps a "name" when it is a tool name', () => {
    expect(JSON.stringify(shapeOf({ name: 'My secret chat', block: { type: 'tool_use', name: 'web_search' } }))).toBe('{"block":{"name":"=web_search","type":"=tool_use"},"name":"string"}');
  });
});

describe('validateConversation', () => {
  it('passes the healthy fixture and reports useful stats', () => {
    const { issues, stats } = validateConversation(healthy);
    expect(issues).toEqual([]);
    expect(stats).toMatchObject({ messages: 10, onBranch: 8, senders: ['assistant', 'human'] });
    expect(stats.tools).toEqual(['artifacts', 'bash_tool', 'create_file', 'visualize:show_widget', 'web_search']);
  });
  it('fails loudly when chat_messages is renamed, and lists what it found instead', () => {
    const d = clone(healthy) as Record<string, unknown>;
    d.messages = d.chat_messages; delete d.chat_messages;
    const { issues } = validateConversation(d);
    expect(issues[0].level).toBe('fail');
    expect(issues[0].message).toContain('"chat_messages" is missing');
    expect(issues[0].message).toContain('messages');
    expect(levels('nope')).toEqual(['fail']);
  });
  it('warns about each kind of drift', () => {
    const noLeaf = clone(healthy) as Record<string, unknown>; delete noLeaf.current_leaf_message_uuid;
    expect(validateConversation(noLeaf).issues[0].message).toContain('No "current_leaf_message_uuid"');
    const badLeaf = { ...clone(healthy), current_leaf_message_uuid: 'zzz' };
    expect(validateConversation(badLeaf).issues[0].message).toContain('does not match');
    const sender = clone(healthy); sender.chat_messages![0].sender = 'user';
    expect(validateConversation(sender).issues.map((i) => i.message).join(' ')).toContain('Unexpected "sender" values: user');
    const block = clone(healthy); block.chat_messages![1].content!.push({ type: 'mystery_block' });
    expect(validateConversation(block).issues[0].message).toContain('mystery_block');
    const noUuid = clone(healthy); delete (noUuid.chat_messages![2] as Partial<{ uuid: string }>).uuid;
    expect(validateConversation(noUuid).issues[0].message).toContain('no "uuid"');
    const orphan = clone(healthy); orphan.chat_messages![3].parent_message_uuid = 'ghost';
    expect(validateConversation(orphan).issues.some((i) => i.message.includes('parent'))).toBe(true);
  });

  it('accepts a virtual root while still reporting missing parents later in the tree', () => {
    const d = clone(healthy);
    d.chat_messages![0].parent_message_uuid = '00000000-0000-4000-8000-000000000000';
    expect(validateConversation(d).issues).toEqual([]);
    d.chat_messages![0].parent_message_uuid = 'unlisted-root';
    expect(validateConversation(d).issues).toEqual([]); // first human message has index 0
    d.chat_messages![1].parent_message_uuid = 'missing-intermediate';
    expect(validateConversation(d).issues.some((i) => i.message.includes('parent'))).toBe(true);
  });
});

describe('validateUsage', () => {
  it('tells values, empty and unexpected apart', () => {
    expect(validateUsage({ five_hour: { utilization: 3, resets_at: 'x' }, seven_day: null }).state).toBe('values');
    expect(validateUsage({ five_hour: { utilization: null, resets_at: null }, seven_day: { utilization: null } }).state).toBe('empty');
    expect(validateUsage({ five_hour: null, seven_day: null }).state).toBe('empty');
    const u = validateUsage({ limits: [], plan: 'x' });
    expect(u.state).toBe('unexpected');
    expect(u.detail).toContain('limits, plan');
    expect(validateUsage(null).state).toBe('unexpected');
  });
});

const json = (b: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(b), { status }));
function envWith(routes: { conversation?: () => Promise<Response>; usage?: () => Promise<Response>; orgs?: () => Promise<Response>; list?: () => Promise<Response> }, cookie = `lastActiveOrg=${ORG}`, href = URL_OK) {
  const document = parseHtml(fixture('chat-v1.html'));
  Object.defineProperty(document, 'cookie', { value: cookie });
  const f = ((u: string) => {
    if (u.includes('/chat_conversations?') || u.endsWith('/chat_conversations')) return (routes.list ?? (() => json([{ uuid: 'a', name: 'A', updated_at: '2026-12-01T00:00:00Z' }])))();
    if (u.endsWith('/usage')) return (routes.usage ?? (() => json({ five_hour: { utilization: 12, resets_at: '2026-12-08T00:00:00Z' }, seven_day: null })))();
    if (u.endsWith('/api/organizations')) return (routes.orgs ?? (() => json([{ uuid: ORG, capabilities: ['chat'] }])))();
    return (routes.conversation ?? (() => json(healthy)))();
  }) as unknown as typeof fetch;
  return { document, location: { href, origin: 'https://claude.ai' }, fetch: f };
}
const byId = (r: Awaited<ReturnType<typeof selfTestApi>>) => Object.fromEntries(r.checks.map((c) => [c.id, c.status]));

describe('selfTestApi (the live "Doctor")', () => {
  it('all green on a healthy session', async () => {
    const r = await selfTestApi(envWith({}));
    expect(byId(r)).toEqual({ page: 'pass', org: 'pass', conversation: 'pass', render: 'pass', usage: 'pass', list: 'pass', dom: 'pass' });
    expect(summarizeChecks(r.checks)).toEqual({ pass: 7, warn: 0, fail: 0, skip: 0 });
    expect(Object.keys(r.shapes)).toEqual(['conversation', 'usage', 'list']);
    expect(JSON.stringify(r)).not.toMatch(/Build me|Todo app|123e4567/);
  });
  it('explains an API that moved', async () => {
    const r = await selfTestApi(envWith({ conversation: () => json({}, 404) }));
    expect(byId(r)).toMatchObject({ conversation: 'fail', render: 'skip', usage: 'pass' });
    expect(r.checks.find((c) => c.id === 'conversation')!.detail).toContain('HTTP 404');
  });
  it('flags a renamed field as a fail with a reason', async () => {
    const drifted = clone(healthy) as Record<string, unknown>; drifted.messages = drifted.chat_messages; delete drifted.chat_messages;
    const r = await selfTestApi(envWith({ conversation: () => json(drifted) }));
    expect(byId(r)).toMatchObject({ conversation: 'fail', render: 'skip' });
  });
  it('reports unavailable usage windows as skipped', async () => {
    const r = await selfTestApi(envWith({ usage: () => json({ five_hour: { utilization: null, resets_at: null }, seven_day: null }) }));
    expect(byId(r).usage).toBe('skip');
    expect(r.checks.find((c) => c.id === 'usage')!.detail).toContain('no usage percentages');
  });
  it('falls back to /api/organizations and reports when no org can be found', async () => {
    expect(r2(await selfTestApi(envWith({}, '')))).toBe('pass');
    expect(r2(await selfTestApi(envWith({ orgs: () => json([]) }, '')))).toBe('fail');
    function r2(r: Awaited<ReturnType<typeof selfTestApi>>) { return byId(r).org; }
  });
  it('reports a list that is empty, undated or broken', async () => {
    expect(byId(await selfTestApi(envWith({ list: () => json([]) }))).list).toBe('warn');
    expect(byId(await selfTestApi(envWith({ list: () => json([{ uuid: 'a', name: 'A' }]) }))).list).toBe('warn');
    expect(byId(await selfTestApi(envWith({ list: () => json({}, 500) }))).list).toBe('fail');
    expect(JSON.stringify((await selfTestApi(envWith({}))).shapes.list)).not.toMatch(/"A"/);
  });
  it('still runs the account checks off a chat page', async () => {
    const r = await selfTestApi(envWith({}, `lastActiveOrg=${ORG}`, 'https://claude.ai/recents'));
    expect(byId(r)).toMatchObject({ page: 'warn', org: 'pass', conversation: 'skip', render: 'skip', usage: 'pass' });
  });
});

describe('drift warnings on every export', () => {
  it('attaches contract issues to the diagnostics of a normal export', async () => {
    const noLeaf = clone(healthy) as Record<string, unknown>; delete noLeaf.current_leaf_message_uuid;
    const doc = parseHtml('<html></html>');
    Object.defineProperty(doc, 'cookie', { value: `lastActiveOrg=${ORG}` });
    const r = await loadConversation({ document: doc, location: { href: URL_OK, origin: 'https://claude.ai' }, fetch: (() => json(noLeaf)) as unknown as typeof fetch });
    expect(r.diagnostics.source).toBe('api');
    expect(r.diagnostics.warnings.join(' ')).toContain("Claude's data format may have changed: No \"current_leaf_message_uuid\"");
  });
});
