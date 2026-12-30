// Articulated by Ayan Bhatia

import { describe, expect, it } from 'vitest';
import {
  ConnectLimitScanner, SseLimitScanner, applySignal, computeSnapshot, detectLimitBanner, emptyStore,
  formatDuration, mergeReading, parseLimitErrorBody, parseLimitsFrame, parseResetTime, parseUsageEndpoint,
  recordSent, type StoredReading,
} from '../src';

const enc = new TextEncoder();
const MIN = 60_000;
const HOUR = 3_600_000;
const NOW = 1_791_966_000_000; // 2026-10-14 08:20:00 UTC, an hour before the sample reset below
const RESET_5H = 1_791_969_600;
const RESET_7D = 1_792_404_000;

/* tiny protobuf encoder, enough to build the frames claude.ai sends */
const varint = (n: number): number[] => { const o: number[] = []; while (n >= 128) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); return o; };
const tag = (num: number, wire: number) => varint(num * 8 + wire);
const ld = (num: number, b: number[]) => [...tag(num, 2), ...varint(b.length), ...b];
const vi = (num: number, v: number) => [...tag(num, 0), ...varint(v)];
const dbl = (num: number, v: number) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v, true); return [...tag(num, 1), ...b]; };
const str = (num: number, s: string) => ld(num, [...enc.encode(s)]);
const win = (label: string, reset: number, util?: number) =>
  ld(13, [...str(1, label), ...ld(2, [...vi(1, 1), ...ld(2, vi(1, reset)), ...(util ? dbl(3, util) : [])])]);
const limitsPayload = (...windows: number[][]) => Uint8Array.from(ld(1, [...ld(10, str(1, 'id')), ...vi(11, 1), ...ld(4, [...vi(1, 1), ...str(6, 'org_level_disabled'), ...str(9, 'five_hour'), ...windows.flat()])]));
const frame = (flags: number, payload: ArrayLike<number>) => {
  const n = payload.length;
  return Uint8Array.from([flags, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...Array.from(payload)]);
};
const hex = (b: number[]) => b.map((x) => x.toString(16).padStart(2, '0')).join(' ');

describe('Connect / protobuf limits frames', () => {
  it('encoder reproduces the real captured 5h window byte for byte', () => {
    expect(hex(win('5h', RESET_5H, 0.33))).toBe('6a 19 0a 02 35 68 12 13 08 01 12 06 08 c0 92 bd d6 06 19 1f 85 eb 51 b8 1e d5 3f');
  });

  it('reads both windows without relying on field numbers', () => {
    const r = parseLimitsFrame(limitsPayload(win('5h', RESET_5H, 0.33), win('7d', RESET_7D, 0.24)), NOW);
    expect(r).toEqual([
      { window: '5h', utilization: 0.33, resetsAt: RESET_5H * 1000, status: 'ok' },
      { window: '7d', utilization: 0.24, resetsAt: RESET_7D * 1000, status: 'ok' },
    ]);
  });

  it('treats a missing double next to a valid reset as 0% (proto3 omits zero)', () => {
    const [w] = parseLimitsFrame(limitsPayload(win('7d', RESET_7D)), NOW);
    expect(w).toMatchObject({ window: '7d', utilization: 0, resetsAt: RESET_7D * 1000, status: 'ok' });
  });

  it('flags a full window as exceeded and ignores unrelated frames', () => {
    expect(parseLimitsFrame(limitsPayload(win('5h', RESET_5H, 1)), NOW)[0].status).toBe('exceeded');
    expect(parseLimitsFrame(Uint8Array.from(str(1, 'hello world')), NOW)).toEqual([]);
    expect(parseLimitsFrame(Uint8Array.from([0xff, 0xff, 0xff]), NOW)).toEqual([]);
  });

  it('scans a stream byte by byte, skipping compressed and end frames, and dedupes replays', () => {
    const reply = frame(0x01, new Array(40).fill(7));
    const limits = frame(0, limitsPayload(win('5h', RESET_5H, 0.33), win('7d', RESET_7D, 0.24)));
    const end = frame(0x02, enc.encode('{}'));
    const stream = Uint8Array.from([...reply, ...limits, ...end, ...limits]);
    const scanner = new ConnectLimitScanner();
    const results = Array.from(stream).flatMap((b) => scanner.push(Uint8Array.of(b), NOW));
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ fresh: true, sawReply: true });
    expect(results[0].signal.source).toBe('connect');
    expect(results[0].signal.readings).toHaveLength(2);
    expect(results[1].fresh).toBe(false);
  });

  it('gives up on absurd frame sizes', () => {
    const scanner = new ConnectLimitScanner();
    expect(scanner.push(Uint8Array.of(0, 0x7f, 0xff, 0xff, 0xff), NOW)).toEqual([]);
    expect(scanner.push(frame(0, limitsPayload(win('5h', RESET_5H, 0.5))), NOW)).toEqual([]);
  });

  it('observes a reply even when no usage frame is supplied', () => {
    const scanner = new ConnectLimitScanner();
    expect(scanner.hasReply).toBe(false);
    expect(scanner.push(frame(0x01, [1, 2, 3]), NOW)).toEqual([]);
    expect(scanner.hasReply).toBe(true);
  });
});

describe('SSE message_limit events', () => {
  const sse = (obj: unknown) => `event: message_limit\ndata: ${JSON.stringify(obj)}\n\n`;
  const ev = { type: 'message_limit', message_limit: { type: 'within_limit', windows: {
    '5h': { status: 'within_limit', resets_at: RESET_5H, utilization: 0.33 },
    '7d': { status: 'exceeded_limit', resets_at: RESET_7D, utilization: 0.9 } } } };

  it('parses windows even when the line is split across chunks', () => {
    const text = `data: {"type":"content_block_delta"}\n\n${sse(ev)}data: {"type":"message_stop"}\n\n`;
    const bytes = enc.encode(text);
    const s = new SseLimitScanner();
    const out = [s.push(bytes.slice(0, 90), NOW), s.push(bytes.slice(90, 170), NOW), s.push(bytes.slice(170), NOW)].flat();
    expect(out).toHaveLength(1);
    expect(out[0].source).toBe('sse');
    expect(out[0].readings).toEqual([
      { window: '5h', status: 'ok', utilization: 0.33, resetsAt: RESET_5H * 1000 },
      { window: '7d', status: 'exceeded', utilization: 0.9, resetsAt: RESET_7D * 1000 },
    ]);
  });

  it('ignores ordinary stream events', () => {
    expect(new SseLimitScanner().push(enc.encode('data: {"type":"content_block_delta","delta":{"text":"hi"}}\n'), NOW)).toEqual([]);
  });
});

describe('usage endpoint and 429 bodies', () => {
  it('parses whole-number percentages and ISO resets', () => {
    const s = parseUsageEndpoint({ five_hour: { utilization: 33, resets_at: '2026-10-14T09:20:00Z' }, seven_day: { utilization: 100, resets_at: '2026-10-19T00:00:00Z' }, seven_day_opus: null });
    expect(s?.source).toBe('usage-endpoint');
    expect(s?.readings).toEqual([
      { window: '5h', utilization: 0.33, resetsAt: Date.parse('2026-10-14T09:20:00Z'), status: 'ok' },
      { window: '7d', utilization: 1, resetsAt: Date.parse('2026-10-19T00:00:00Z'), status: 'exceeded' },
    ]);
  });

  it('returns nothing for Free accounts (all null)', () => {
    expect(parseUsageEndpoint({ five_hour: { utilization: null, resets_at: null }, seven_day: null })).toBeNull();
    expect(parseUsageEndpoint('nope')).toBeNull();
  });

  it('extracts limits from JSON-in-a-string error messages', () => {
    const body = JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: JSON.stringify({ type: 'exceeded_limit', resetsAt: RESET_5H }) } });
    const s = parseLimitErrorBody(body, NOW);
    expect(s?.source).toBe('http-429');
    expect(s?.readings).toEqual([{ window: '5h', status: 'exceeded', utilization: 1, resetsAt: RESET_5H * 1000 }]);
  });

  it('assigns a far-off reset to the weekly window and marks exceeded', () => {
    const s = parseLimitErrorBody(JSON.stringify({ error: { resetsAt: RESET_7D } }), NOW);
    expect(s?.readings[0]).toMatchObject({ window: '7d', status: 'exceeded' });
  });

  it('does not treat a generic 429 as a usage limit', () => {
    expect(parseLimitErrorBody('{"error":{"message":"slow down"}}', NOW)).toBeNull();
    expect(parseLimitErrorBody('<html>429</html>', NOW)).toBeNull();
  });
});

describe('banner fallback', () => {
  const at = new Date(2026, 11, 7, 10, 0, 0);
  it('detects a reached limit with a clock reset time', () => {
    const r = detectLimitBanner("You've reached your usage limit. Your limit will reset at 3:00 PM.", at);
    expect(r).toMatchObject({ window: '5h', status: 'exceeded', utilization: 1, resetsAt: new Date(2026, 11, 7, 15, 0).getTime() });
  });
  it('rolls a past clock time to tomorrow', () => {
    expect(parseResetTime('resets at 9:00 AM', at)).toBe(new Date(2026, 11, 8, 9, 0).getTime());
  });
  it('detects weekly limits with a weekday', () => {
    const r = detectLimitBanner("You've hit your weekly limit. Resets Friday 9:00 AM", at); // 2026-12-07 is a Monday
    expect(r).toMatchObject({ window: '7d', status: 'exceeded', resetsAt: new Date(2026, 11, 11, 9, 0).getTime() });
  });
  it('parses relative reset times', () => {
    expect(parseResetTime('Your limit resets in 2 hours 15 minutes', at)).toBe(at.getTime() + 2 * HOUR + 15 * MIN);
  });
  it('detects warnings and ignores unrelated text', () => {
    expect(detectLimitBanner("You're approaching your usage limit", at)).toMatchObject({ status: 'warning', window: '5h' });
    expect(detectLimitBanner('Here is a recipe for pancakes', at)).toBeNull();
    expect(detectLimitBanner('x'.repeat(2000), at)).toBeNull();
  });
});

describe('limit state', () => {
  const reading = (over: Partial<StoredReading> = {}): StoredReading => ({ window: '5h', status: 'ok', utilization: 0.3, resetsAt: NOW + 2 * HOUR, observedAt: NOW, source: 'sse', ...over });

  it('keeps the first reset time when it jitters by about a second', () => {
    const m = mergeReading(reading(), reading({ resetsAt: NOW + 2 * HOUR + 900, observedAt: NOW + 5 * MIN, utilization: 0.4 }));
    expect(m.resetsAt).toBe(NOW + 2 * HOUR);
    expect(m.utilization).toBe(0.4);
  });
  it('ignores older or out-of-order readings', () => {
    expect(mergeReading(reading(), reading({ observedAt: NOW - 1000, utilization: 0.9 })).utilization).toBe(0.3);
    expect(mergeReading(reading({ utilization: 0.5 }), reading({ utilization: 0.4, observedAt: NOW + 30_000 })).utilization).toBe(0.5);
  });
  it('starts a new window when the reset moves a lot', () => {
    expect(mergeReading(reading(), reading({ resetsAt: NOW + 7 * HOUR, observedAt: NOW + 3 * HOUR, utilization: 0.05 })).utilization).toBe(0.05);
  });
  it('lets a banner without a time raise severity but keep the known reset', () => {
    const m = mergeReading(reading(), { window: '5h', status: 'exceeded', observedAt: NOW + MIN, source: 'dom-banner' });
    expect(m).toMatchObject({ status: 'exceeded', resetsAt: NOW + 2 * HOUR });
  });

  it('computes a live snapshot from server data', () => {
    const store = applySignal(emptyStore(), { source: 'sse', readings: [{ window: '5h', status: 'ok', utilization: 0.337, resetsAt: NOW + 72 * MIN }, { window: '7d', status: 'ok', utilization: 0.24, resetsAt: NOW + 2 * 86_400_000 }] }, NOW);
    const snap = computeSnapshot(store, NOW + 12 * MIN);
    expect(snap.windows['5h']).toMatchObject({ state: 'live', percent: 34, resetsInMs: 60 * MIN, source: 'sse', ageMs: 12 * MIN });
    expect(snap.windows['7d']).toMatchObject({ state: 'live', percent: 24 });
  });
  it('shows 100% for an exceeded window even if utilization is lower', () => {
    const store = applySignal(emptyStore(), { source: 'sse', readings: [{ window: '7d', status: 'exceeded', utilization: 0.9, resetsAt: NOW + HOUR }] }, NOW);
    expect(computeSnapshot(store, NOW).windows['7d'].percent).toBe(100);
  });
  it('does not claim 0% after a reset without a new reading', () => {
    const store = applySignal(emptyStore(), { source: 'sse', readings: [{ window: '5h', status: 'exceeded', utilization: 1, resetsAt: NOW + HOUR }] }, NOW);
    expect(computeSnapshot(store, NOW + HOUR + 1).windows['5h']).toMatchObject({ state: 'idle', percent: null, resetsAt: null });
  });

  it('shows local sends after an expired reading without inventing percentages or a weekly reset', () => {
    let store = applySignal(emptyStore(), { source: 'sse', readings: [{ window: '5h', status: 'ok', utilization: 0.5, resetsAt: NOW + HOUR }] }, NOW);
    store = recordSent(store, NOW + HOUR + 1000);
    const snap = computeSnapshot(store, NOW + HOUR + 2000);
    expect(snap.windows['5h']).toMatchObject({ state: 'estimate', percent: null, messages: 1 });
    expect(snap.windows['7d']).toMatchObject({ state: 'estimate', percent: null, messages: 1, resetsAt: null });
  });
  it('estimates the reset from local sends when the server has said nothing', () => {
    let store = emptyStore();
    // first session: -7h..-2h; the -1.5h message starts a new one, the -1h message joins it
    for (const t of [NOW - 7 * HOUR, NOW - 1.5 * HOUR, NOW - HOUR]) store = recordSent(store, t);
    const w = computeSnapshot(store, NOW).windows;
    expect(w['5h']).toMatchObject({ state: 'estimate', percent: null, messages: 2, resetsAt: NOW - 1.5 * HOUR + 5 * HOUR });
    expect(w['7d']).toMatchObject({ state: 'estimate', messages: 3 });
    expect(computeSnapshot(emptyStore(), NOW).windows['5h'].state).toBe('nodata');
  });
  it('prunes old sends', () => {
    const store = recordSent(recordSent(emptyStore(), NOW - 9 * 86_400_000), NOW);
    expect(store.sent).toEqual([NOW]);
  });
  it('formats durations', () => {
    expect(formatDuration(30_000)).toBe('less than a minute');
    expect(formatDuration(12 * MIN)).toBe('12m');
    expect(formatDuration(HOUR + 5 * MIN)).toBe('1h 05m');
    expect(formatDuration(2 * 86_400_000 + 4 * HOUR)).toBe('2d 4h');
  });
});

import { parseLimitHeaders, withRetryAfter } from '../src';

describe('rate-limit headers and Retry-After', () => {
  const hdr = (h: Record<string, string>) => (n: string) => h[n] ?? null;
  it('reads unified 5h/7d headers (utilization fraction, unix reset, status)', () => {
    const s = parseLimitHeaders(hdr({
      'anthropic-ratelimit-unified-5h-utilization': '0.0426', 'anthropic-ratelimit-unified-5h-reset': '1765944000', 'anthropic-ratelimit-unified-5h-status': 'allowed',
      'anthropic-ratelimit-unified-7d-utilization': '0.3068', 'anthropic-ratelimit-unified-7d-reset': '1766030400', 'anthropic-ratelimit-unified-7d-status': 'allowed_warning',
    }), NOW);
    expect(s?.source).toBe('http-headers');
    expect(s?.readings).toEqual([
      { window: '5h', utilization: 0.0426, resetsAt: 1_765_944_000_000, status: 'ok' },
      { window: '7d', utilization: 0.3068, resetsAt: 1_766_030_400_000, status: 'warning' },
    ]);
  });
  it('treats exhausted / rate_limited as exceeded and ignores other headers', () => {
    expect(parseLimitHeaders(hdr({ 'anthropic-ratelimit-unified-5h-status': 'exhausted', 'anthropic-ratelimit-unified-5h-utilization': '0.97' }), NOW)?.readings[0]).toMatchObject({ status: 'exceeded', utilization: 1 });
    expect(parseLimitHeaders(hdr({ 'anthropic-ratelimit-unified-7d-status': 'rate_limited' }), NOW)?.readings[0].status).toBe('exceeded');
    expect(parseLimitHeaders(hdr({ 'anthropic-ratelimit-requests-remaining': '9', 'content-type': 'text/html' }), NOW)).toBeNull();
  });
  it('uses Retry-After (seconds or date) to fill a missing reset, and only then', () => {
    const base = { source: 'http-429' as const, readings: [{ window: '5h' as const, status: 'exceeded' as const, utilization: 1 }] };
    expect(withRetryAfter(base, '900', NOW).readings[0]).toMatchObject({ window: '5h', resetsAt: NOW + 900_000 });
    expect(withRetryAfter(base, String(3 * 86_400), NOW).readings[0]).toMatchObject({ window: '7d', resetsAt: NOW + 3 * 86_400_000 });
    expect(withRetryAfter(base, new Date(NOW + 600_000).toUTCString(), NOW).readings[0].resetsAt).toBe(Math.floor((NOW + 600_000) / 1000) * 1000);
    const known = { ...base, readings: [{ ...base.readings[0], resetsAt: NOW + HOUR }] };
    expect(withRetryAfter(known, "900", NOW)).toEqual(known); // a known reset time is never overwritten
    expect(withRetryAfter(base, null, NOW)).toBe(base);
    expect(withRetryAfter(base, 'soon', NOW)).toBe(base);
  });
});
