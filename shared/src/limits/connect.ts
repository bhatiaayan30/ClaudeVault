// Articulated by Ayan Bhatia

import type { LimitSignal, WindowReading } from './types';

/**
 * Reader for claude.ai's newer transport: Connect-protocol frames carrying protobuf, on
 * `.../ConversationService/StreamTimeline` (content-type application/connect+proto).
 *
 * Frame = 1 flag byte + 4-byte big-endian length + payload. Flag 0x01 = compressed (the reply),
 * 0x02 = end-of-stream. Limits arrive in a small uncompressed frame. The API is `v1alpha` and field
 * numbers may change, so we never rely on them: a "window" is any message holding the 2-byte string
 * "5h" or "7d", and inside it we take the first double in 0..1.5 (utilization) and the first varint that
 * looks like a near-term unix time (reset). A missing double next to a valid reset means 0% (proto3
 * omits zero values). This mirrors the approach documented by the Claude Monitor project.
 */
const MAX_FRAME = 4 * 1024 * 1024;
const MAX_PLAIN = 256 * 1024;
const MAX_STREAM = 8 * 1024 * 1024;
const MAX_DEPTH = 6;
const RESET_AHEAD_S = 8 * 86_400;

interface Field {
  num: number;
  wire: number;
  start: number;
  end: number;
  value: number;
}

function varint(b: Uint8Array, pos: number, end: number): [number, number] | null {
  let result = 0;
  let mul = 1;
  for (let i = 0; i < 10; i++) {
    if (pos >= end) return null;
    const byte = b[pos++];
    result += (byte & 0x7f) * mul;
    if (!(byte & 0x80)) return [result, pos];
    mul *= 128;
  }
  return null;
}

/** Split bytes into protobuf fields without a schema. Returns null if the bytes are not valid protobuf. */
export function readFields(b: Uint8Array, start: number, end: number): Field[] | null {
  const out: Field[] = [];
  let pos = start;
  while (pos < end) {
    const tag = varint(b, pos, end);
    if (!tag) return null;
    pos = tag[1];
    const num = Math.floor(tag[0] / 8);
    const wire = tag[0] % 8;
    if (num === 0) return null;
    if (wire === 0) {
      const v = varint(b, pos, end);
      if (!v) return null;
      out.push({ num, wire, start: pos, end: v[1], value: v[0] });
      pos = v[1];
    } else if (wire === 1) {
      if (pos + 8 > end) return null;
      out.push({ num, wire, start: pos, end: pos + 8, value: 0 });
      pos += 8;
    } else if (wire === 2) {
      const len = varint(b, pos, end);
      if (!len) return null;
      const s = len[1];
      if (s + len[0] > end) return null;
      out.push({ num, wire, start: s, end: s + len[0], value: len[0] });
      pos = s + len[0];
    } else if (wire === 5) {
      if (pos + 4 > end) return null;
      out.push({ num, wire, start: pos, end: pos + 4, value: 0 });
      pos += 4;
    } else {
      return null;
    }
  }
  return out;
}

interface Hit {
  utilization: number | null;
  resetsAt: number | null;
}

function collect(b: Uint8Array, fields: Field[], depth: number, hit: Hit, nowS: number): void {
  for (const f of fields) {
    if (f.wire === 1 && hit.utilization === null) {
      const v = new DataView(b.buffer, b.byteOffset + f.start, 8).getFloat64(0, true);
      if (Number.isFinite(v) && v >= 0 && v <= 1.5) hit.utilization = v;
    } else if (f.wire === 0 && hit.resetsAt === null) {
      if (f.value > nowS - 3600 && f.value < nowS + RESET_AHEAD_S) hit.resetsAt = f.value;
    } else if (f.wire === 2 && depth < MAX_DEPTH) {
      const sub = readFields(b, f.start, f.end);
      if (sub) collect(b, sub, depth + 1, hit, nowS);
    }
  }
}

function labelOf(b: Uint8Array, f: Field): '5h' | '7d' | null {
  if (f.wire !== 2 || f.end - f.start !== 2) return null;
  if (b[f.start] === 0x35 && b[f.start + 1] === 0x68) return '5h';
  if (b[f.start] === 0x37 && b[f.start + 1] === 0x64) return '7d';
  return null;
}

function visit(b: Uint8Array, fields: Field[], depth: number, nowS: number, out: Map<'5h' | '7d', Hit>): void {
  const label = fields.map((f) => ({ f, id: labelOf(b, f) })).find((x) => x.id);
  if (label?.id && !out.has(label.id)) {
    const hit: Hit = { utilization: null, resetsAt: null };
    collect(b, fields, 0, hit, nowS);
    out.set(label.id, hit);
  }
  if (depth >= MAX_DEPTH) return;
  for (const f of fields) {
    if (f.wire !== 2 || f === label?.f) continue;
    const sub = readFields(b, f.start, f.end);
    if (sub) visit(b, sub, depth + 1, nowS, out);
  }
}

function mayContainWindow(b: Uint8Array): boolean {
  for (let i = 0; i + 2 < b.length; i++) {
    if (b[i] === 0x02 && ((b[i + 1] === 0x35 && b[i + 2] === 0x68) || (b[i + 1] === 0x37 && b[i + 2] === 0x64))) return true;
  }
  return false;
}

/** Parse one plain (uncompressed) Connect payload into window readings. `nowMs` anchors the plausibility check. */
export function parseLimitsFrame(payload: Uint8Array, nowMs: number): WindowReading[] {
  if (!mayContainWindow(payload)) return [];
  const top = readFields(payload, 0, payload.length);
  if (!top) return [];
  const found = new Map<'5h' | '7d', Hit>();
  visit(payload, top, 0, Math.floor(nowMs / 1000), found);
  const out: WindowReading[] = [];
  for (const [window, hit] of found) {
    if (hit.utilization === null && hit.resetsAt === null) continue;
    const utilization = hit.utilization ?? 0;
    out.push({
      window,
      utilization: Math.min(utilization, 1),
      resetsAt: hit.resetsAt === null ? undefined : hit.resetsAt * 1000,
      status: utilization >= 1 ? 'exceeded' : 'ok',
    });
  }
  return out;
}

function fnv1a(b: Uint8Array): string {
  let h = 0x811c9dc5;
  for (const x of b) {
    h ^= x;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

export interface ConnectResult {
  signal: LimitSignal;
  /** True when this exact frame has not been seen before (replayed timelines repeat frames). */
  fresh: boolean;
  /** True when compressed reply frames were seen earlier on this stream. */
  sawReply: boolean;
}

/** Incremental scanner: feed it response chunks as they arrive. Compressed frames are skipped by length, never decoded. */
export class ConnectLimitScanner {
  private head = new Uint8Array(5);
  private headLen = 0;
  private skip = 0;
  private frame: Uint8Array | null = null;
  private fill = 0;
  private total = 0;
  private dead = false;
  private sawReply = false;
  private readonly seen = new Set<string>();

  /** A reply can arrive without a usage frame, particularly on the Free plan. */
  get hasReply(): boolean { return this.sawReply; }

  push(chunk: Uint8Array, nowMs: number): ConnectResult[] {
    this.total += chunk.length;
    if (this.dead || this.total > MAX_STREAM) return [];
    const out: ConnectResult[] = [];
    let i = 0;
    while (i < chunk.length) {
      if (this.skip > 0) {
        const n = Math.min(this.skip, chunk.length - i);
        this.skip -= n;
        i += n;
        continue;
      }
      if (this.frame) {
        const n = Math.min(this.frame.length - this.fill, chunk.length - i);
        this.frame.set(chunk.subarray(i, i + n), this.fill);
        this.fill += n;
        i += n;
        if (this.fill === this.frame.length) {
          const r = this.finish(this.frame, nowMs);
          if (r) out.push(r);
          this.frame = null;
        }
        continue;
      }
      const n = Math.min(5 - this.headLen, chunk.length - i);
      this.head.set(chunk.subarray(i, i + n), this.headLen);
      this.headLen += n;
      i += n;
      if (this.headLen < 5) continue;
      this.headLen = 0;
      const flags = this.head[0];
      const len = this.head[1] * 0x1000000 + (this.head[2] << 16) + (this.head[3] << 8) + this.head[4];
      if (len > MAX_FRAME) {
        this.dead = true;
        return out;
      }
      if (flags & 0x02) this.skip = len;
      else if (flags & 0x01) {
        this.sawReply = true;
        this.skip = len;
      } else if (flags !== 0 || len === 0 || len > MAX_PLAIN) this.skip = len;
      else {
        this.frame = new Uint8Array(len);
        this.fill = 0;
      }
    }
    return out;
  }

  private finish(frame: Uint8Array, nowMs: number): ConnectResult | null {
    const readings = parseLimitsFrame(frame, nowMs);
    if (!readings.length) return null;
    const hash = fnv1a(frame);
    const fresh = !this.seen.has(hash);
    this.seen.add(hash);
    return { signal: { source: 'connect', readings }, fresh, sawReply: this.sawReply };
  }
}
