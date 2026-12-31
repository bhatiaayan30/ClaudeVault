// Articulated by Ayan Bhatia

import { describe, expect, it } from 'vitest';
import { BRIDGE_SOURCE, parseBridgeEvent } from '../src/lib/bridge';

const msg = (payload: unknown, over: Record<string, unknown> = {}) => ({ source: BRIDGE_SOURCE, v: 1, payload, ...over });
const reading = { window: '5h', status: 'ok', utilization: 0.5, resetsAt: 1_800_000_000_000 };

describe('parseBridgeEvent (the page can post anything, so everything is re-validated)', () => {
  it('accepts well-formed signals and send events', () => {
    expect(parseBridgeEvent(msg({ type: 'sent' }))).toEqual({ type: 'sent' });
    const ok = parseBridgeEvent(msg({ type: 'signal', signal: { source: 'sse', readings: [reading] } }));
    expect(ok).toEqual({ type: 'signal', signal: { source: 'sse', readings: [reading] } });
  });
  it('validates a simultaneous send and limit observation as one event', () => {
    const signal = { source: 'connect', readings: [reading] };
    expect(parseBridgeEvent(msg({ type: 'sent', signal }))).toEqual({ type: 'sent', signal });
    for (const item of [null, { ...reading, utilization: '0.5' }]) {
      expect(parseBridgeEvent(msg({ type: 'sent', signal: { ...signal, readings: [item] } }))).toBeNull();
    }
  });
  it('drops unknown extra fields instead of storing them', () => {
    const r = parseBridgeEvent(msg({ type: 'signal', signal: { source: 'sse', readings: [{ ...reading, evil: '<script>', text: 'secret chat' }] } }));
    expect(JSON.stringify(r)).not.toMatch(/evil|secret|script/);
  });
  it.each([
    ['wrong source tag', msg({ type: 'sent' }, { source: 'other' })],
    ['wrong version', msg({ type: 'sent' }, { v: 2 })],
    ['no payload', { source: BRIDGE_SOURCE, v: 1 }],
    ['not an object', 'hello'],
    ['null', null],
    ['unknown type', msg({ type: 'eval', code: 'alert(1)' })],
    ['unknown source', msg({ type: 'signal', signal: { source: 'evil', readings: [reading] } })],
    ['unknown window', msg({ type: 'signal', signal: { source: 'sse', readings: [{ ...reading, window: '30d' }] } })],
    ['unknown status', msg({ type: 'signal', signal: { source: 'sse', readings: [{ ...reading, status: 'pwned' }] } })],
    ['string utilization', msg({ type: 'signal', signal: { source: 'sse', readings: [{ ...reading, utilization: '0.5' }] } })],
    ['NaN reset', msg({ type: 'signal', signal: { source: 'sse', readings: [{ ...reading, resetsAt: Number.NaN }] } })],
    ['too many readings', msg({ type: 'signal', signal: { source: 'sse', readings: Array(5).fill(reading) } })],
    ['readings not an array', msg({ type: 'signal', signal: { source: 'sse', readings: 'x' } })],
  ])('rejects %s', (_name, input) => {
    expect(parseBridgeEvent(input)).toBeNull();
  });
});
