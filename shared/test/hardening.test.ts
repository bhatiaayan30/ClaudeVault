// @vitest-environment jsdom
// Articulated by Ayan Bhatia

import { describe, expect, it, vi } from 'vitest';
import { MESSAGE_SELECTOR, applySignal, computeSnapshot, detectLimitBanner, emptyStore, fence, SOFT_BANNER_MS, touchesMessage, selfTestApi } from '../src';
import { ApiError } from '../src';
import { planParts, runBulk, buildPackage } from '../src/bulk';
import { fixture, parseHtml } from './helpers';
import type { Conversation } from '../src';

const NOW = 1_800_000_000_000;
const dom = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return d; };

describe('banner false positives', () => {
  const phrase = "You've reached your usage limit. Your limit will reset at 3:00 PM.";
  it('ignores limit talk inside, around or typed into conversation content', () => {
    const root = dom(`<div class="font-claude-response"><p id="a">${phrase}</p></div>
      <div data-testid="user-message"><p id="b">${phrase}</p></div>
      <div id="wrap"><div class="font-claude-message"><p>${phrase}</p></div></div>
      <pre><code id="c">${phrase}</code></pre><textarea id="d">${phrase}</textarea><div contenteditable="true" id="e">${phrase}</div>
      <div id="banner" role="alert">${phrase}</div>`);
    for (const id of ['a', 'b', 'wrap', 'c', 'd', 'e']) expect(touchesMessage(root.querySelector(`#${id}`)!), id).toBe(true);
    expect(touchesMessage(root.querySelector('#banner')!)).toBe(false);
    expect(MESSAGE_SELECTOR).toContain('.font-claude-response');
    expect(detectLimitBanner(phrase)?.status).toBe('exceeded'); // the text itself still parses; it is the location that is rejected
  });
  it('a banner without a reset time fades after 30 minutes unless Claude confirms it', () => {
    const banner = { source: 'dom-banner' as const, readings: [{ window: '5h' as const, status: 'exceeded' as const, utilization: 1 }] };
    const store = applySignal(emptyStore(), banner, NOW);
    expect(computeSnapshot(store, NOW + SOFT_BANNER_MS - 1000).windows['5h']).toMatchObject({ state: 'live', percent: 100 });
    expect(computeSnapshot(store, NOW + SOFT_BANNER_MS + 1000).windows['5h']).toMatchObject({ state: 'idle', percent: null });
    // a reading from Claude's own data without a reset time keeps the full window
    const real = applySignal(emptyStore(), { source: 'sse', readings: banner.readings }, NOW);
    expect(computeSnapshot(real, NOW + SOFT_BANNER_MS + 1000).windows['5h'].state).toBe('live');
  });
});

describe('bulk circuit breaker', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ id: `i${i}`, title: `T${i}` }));
  const sleep = vi.fn(async (_ms: number) => undefined);
  it('stops after several failures in a row instead of grinding through everything', async () => {
    const f = vi.fn(async () => { throw new Error('Could not establish connection. Receiving end does not exist.'); });
    const r = await runBulk(items, f, { retries: 0, maxConsecutiveFailures: 3, delayMs: 0, sleep });
    expect(f).toHaveBeenCalledTimes(3);
    expect(r.failed).toHaveLength(3);
    expect(r.stopped).toMatch(/Stopped after 3 failures in a row/);
    expect(r.stopped).toMatch(/7 conversations were not attempted/);
    expect(r.stopped).toMatch(/claude\.ai tab/);
  });
  it('a success resets the streak, so scattered failures never trip it', async () => {
    const r = await runBulk(items, async (i) => { if (Number(i.id.slice(1)) % 2) throw new ApiError('gone', 404); return i.id; }, { maxConsecutiveFailures: 2, delayMs: 0, sleep });
    expect(r.stopped).toBeUndefined();
    expect(r.ok).toHaveLength(5);
    expect(r.failed).toHaveLength(5);
  });
});

function big(id: string, chars: number): Conversation {
  const markdown = 'x'.repeat(chars);
  return { schemaVersion: 1, id, title: `Big ${id}`, url: '', exportedAt: '2026-12-07T00:00:00Z', tokenEstimate: chars / 4, source: { kind: 'api', parserId: 'a', parserVersion: '1' },
    messages: [{ index: 0, role: 'user', markdown, codeBlocks: [], artifacts: [], links: [], tokenEstimate: chars / 4 }] };
}
describe('splitting big exports', () => {
  const mb = 1024 * 1024;
  it('keeps each part under the limit, preserves order, and isolates an oversized conversation', () => {
    const convs = ['a', 'b', 'c', 'd', 'e'].map((id, i) => big(id, [30, 30, 30, 15, 120][i] * mb / 1.15));
    const parts = planParts(convs, 'md', 100 * mb);
    expect(parts.map((p) => p.map((c) => c.id))).toEqual([['a', 'b', 'c'], ['d'], ['e']]);
    expect(planParts([], 'md')).toEqual([]);
    expect(planParts(convs.slice(0, 2), 'md', 100 * mb)).toHaveLength(1);
    expect(planParts(convs.slice(0, 3), 'html', 100 * mb).length).toBeGreaterThan(planParts(convs.slice(0, 3), 'md', 100 * mb).length);
  });
  it('names parts so they sort and say how many there are', async () => {
    expect((await buildPackage([big('a', 10)], 'md', { now: new Date('2026-12-07T00:00:00Z'), part: { index: 2, total: 3 } })).folder).toBe('claude-export-md-2026-12-07-part-2-of-3');
    expect((await buildPackage([big('a', 10)], 'md', { now: new Date('2026-12-07T00:00:00Z'), part: { index: 1, total: 1 } })).folder).toBe('claude-export-md-2026-12-07');
  });
});

describe('fence on pathological input', () => {
  it('does not throw on a code block with hundreds of thousands of backtick runs', () => {
    const code = 'a`'.repeat(300_000) + '````';
    expect(() => fence(code, 'js')).not.toThrow();
    expect(fence(code).startsWith('``````\n')).toBe(true); // the longest run is 5, so the fence is 6
  });
});

describe('self-test: several organizations', () => {
  const ORG = '0aaaaaaa-1111-2222-3333-444444444444';
  const json = (b: unknown) => Promise.resolve(new Response(JSON.stringify(b)));
  const run = (cookie: string, orgs: unknown[]) => {
    const document = parseHtml(fixture('chat-v1.html'));
    Object.defineProperty(document, 'cookie', { value: cookie });
    const f = ((u: string) => (u.endsWith('/api/organizations') ? json(orgs) : u.includes('chat_conversations/') ? json(JSON.parse(fixture('api-conversation.json'))) : u.includes('chat_conversations') ? json([]) : json({}))) as unknown as typeof fetch;
    return selfTestApi({ document, location: { href: 'https://claude.ai/chat/123e4567-e89b-12d3-a456-426614174000', origin: 'https://claude.ai' }, fetch: f });
  };
  it('warns when the cookie is missing and more than one organization exists', async () => {
    const two = [{ uuid: ORG, capabilities: ['chat'] }, { uuid: '1bbbbbbb-1111-2222-3333-444444444444', capabilities: ['chat'] }];
    expect((await run('', two)).checks.find((c) => c.id === 'org')).toMatchObject({ status: 'warn' });
    expect((await run('', [two[0]])).checks.find((c) => c.id === 'org')).toMatchObject({ status: 'pass' });
    expect((await run(`lastActiveOrg=${ORG}`, two)).checks.find((c) => c.id === 'org')).toMatchObject({ status: 'pass' });
  });
});
