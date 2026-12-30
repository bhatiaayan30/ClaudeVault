// Articulated by Ayan Bhatia

import type { LimitSignal, LimitSource, LimitStatus, LimitWindowId, WindowReading } from './types';

const HOUR = 3_600_000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Unix seconds, unix milliseconds or an ISO string -> epoch milliseconds. */
export function toEpochMs(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v > 1e12 ? v : v * 1000;
  if (typeof v === 'string' && v) {
    const n = Date.parse(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function toStatus(v: unknown): LimitStatus {
  const s = typeof v === 'string' ? v.toLowerCase() : '';
  if (s.includes('exceed') || s.includes('exhaust') || s.includes('limited') || s === 'rejected') return 'exceeded';
  if (s.includes('approach') || s.includes('warn')) return 'warning';
  return 'ok';
}

const frac = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(v, 1) : undefined;

/** A reset more than ~5h away can only belong to the weekly window. */
export function inferWindow(resetsAt: number | undefined, now: number): LimitWindowId {
  return resetsAt !== undefined && resetsAt - now > 5 * HOUR + 10 * 60_000 ? '7d' : '5h';
}

/**
 * Readings from a `message_limit` object (SSE event or limit error payload):
 *   { type, resetsAt?, windows: { "5h": { status, resets_at, utilization }, "7d": {...} } }
 * Without a `windows` map, falls back to the top-level status + reset time.
 */
export function readingsFromMessageLimit(ml: unknown, now: number): WindowReading[] {
  if (!isObj(ml)) return [];
  const out: WindowReading[] = [];
  if (isObj(ml.windows)) {
    for (const id of ['5h', '7d'] as const) {
      const w = ml.windows[id];
      if (!isObj(w)) continue;
      out.push({
        window: id,
        status: toStatus(w.status),
        utilization: frac(w.utilization),
        resetsAt: toEpochMs(w.resets_at ?? w.resetsAt),
      });
    }
  }
  if (!out.length) {
    const resetsAt = toEpochMs(ml.resetsAt ?? ml.resets_at);
    const status = toStatus(ml.type ?? ml.status);
    if (resetsAt !== undefined || status !== 'ok') {
      out.push({ window: inferWindow(resetsAt, now), status, resetsAt, utilization: status === 'exceeded' ? 1 : undefined });
    }
  }
  return out;
}

/** Incremental scanner for the classic `text/event-stream` completion response. */
export class SseLimitScanner {
  private buf = '';
  private total = 0;
  private readonly decoder = new TextDecoder();
  static readonly MAX_BYTES = 8 * 1024 * 1024;
  static readonly MAX_LINE = 1024 * 1024;

  push(chunk: Uint8Array, now: number): LimitSignal[] {
    this.total += chunk.length;
    if (this.total > SseLimitScanner.MAX_BYTES) return [];
    this.buf += this.decoder.decode(chunk, { stream: true });
    const lines = this.buf.split('\n');
    this.buf = lines.pop() ?? '';
    if (this.buf.length > SseLimitScanner.MAX_LINE) this.buf = '';
    const out: LimitSignal[] = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith('data:') || !line.includes('"message_limit"')) continue;
      try {
        const ev = JSON.parse(line.slice(5)) as { type?: string; message_limit?: unknown };
        if (ev.type !== 'message_limit') continue;
        const readings = readingsFromMessageLimit(ev.message_limit, now);
        if (readings.length) out.push({ source: 'sse', readings });
      } catch {
        /* not our line */
      }
    }
    return out;
  }
}

/**
 * `GET /api/organizations/{org}/usage`: { five_hour: { utilization: 0..100, resets_at: ISO }, seven_day: {...}, ... }.
 * Free accounts return nulls everywhere, which yields no signal.
 */
export function parseUsageEndpoint(json: unknown): LimitSignal | null {
  if (!isObj(json)) return null;
  const readings: WindowReading[] = [];
  for (const [key, window] of [['five_hour', '5h'], ['seven_day', '7d']] as const) {
    const w = json[key];
    if (!isObj(w)) continue;
    const pct = typeof w.utilization === 'number' && Number.isFinite(w.utilization) ? w.utilization : undefined;
    const resetsAt = toEpochMs(w.resets_at);
    if (pct === undefined && resetsAt === undefined) continue;
    const utilization = pct === undefined ? undefined : Math.min(Math.max(pct / 100, 0), 1);
    readings.push({ window, utilization, resetsAt, status: utilization !== undefined && utilization >= 1 ? 'exceeded' : 'ok' });
  }
  return readings.length ? { source: 'usage-endpoint', readings } : null;
}

/** Find a limit-looking object inside an error body, including JSON-in-a-string messages. */
function findLimitObject(v: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 4) return null;
  if (typeof v === 'string') {
    const t = v.trim();
    if (!t.startsWith('{')) return null;
    try {
      return findLimitObject(JSON.parse(t), depth + 1);
    } catch {
      return null;
    }
  }
  if (!isObj(v)) return null;
  if ('windows' in v || 'resetsAt' in v || 'resets_at' in v || v.type === 'exceeded_limit') return v;
  for (const child of Object.values(v)) {
    const hit = findLimitObject(child, depth + 1);
    if (hit) return hit;
  }
  return null;
}

/**
 * Body of an HTTP 429 from claude.ai. Only counted as a usage limit when the body actually carries
 * limit data; a bare burst-rate 429 is ignored so it cannot fake a "limit reached".
 */
export function parseLimitErrorBody(text: string, now: number): LimitSignal | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const obj = findLimitObject(parsed);
  if (!obj) return null;
  let readings = readingsFromMessageLimit(obj, now);
  if (!readings.length) return null;
  if (!readings.some((r) => r.status === 'exceeded')) {
    // A 429 with limit data means something is exhausted; pick the window that resets soonest.
    const soonest = [...readings].sort((a, b) => (a.resetsAt ?? Infinity) - (b.resetsAt ?? Infinity))[0];
    readings = readings.map((r) => (r === soonest ? { ...r, status: 'exceeded' as const, utilization: 1 } : r));
  }
  return { source: 'http-429' as LimitSource, readings };
}

/**
 * Rate-limit response headers, when a response carries them. Names follow Claude's API / Claude Code:
 *   anthropic-ratelimit-unified-{5h,7d}-{utilization (0..1), reset (unix s), status (allowed | allowed_warning | exhausted ...)}
 * claude.ai's own responses may not include them; absent headers simply produce no signal.
 */
export function parseLimitHeaders(get: (name: string) => string | null, _now?: number): LimitSignal | null {
  const readings: WindowReading[] = [];
  for (const window of ['5h', '7d'] as const) {
    const util = get(`anthropic-ratelimit-unified-${window}-utilization`);
    const reset = get(`anthropic-ratelimit-unified-${window}-reset`);
    const status = get(`anthropic-ratelimit-unified-${window}-status`);
    if (util === null && reset === null && status === null) continue;
    const u = util === null || util.trim() === '' ? NaN : Number(util);
    const r = reset === null ? undefined : toEpochMs(Number.isFinite(Number(reset)) ? Number(reset) : reset);
    const utilization = Number.isFinite(u) && u >= 0 ? Math.min(u > 1 ? u / 100 : u, 1) : undefined;
    const st = toStatus(status);
    readings.push({ window, utilization: st === 'exceeded' ? 1 : utilization, resetsAt: r, status: st });
  }
  return readings.length ? { source: 'http-headers', readings } : null;
}

/**
 * Fill in a missing reset time on an "exceeded" reading from a Retry-After header (seconds or an HTTP date).
 * A wait of more than ~5 hours can only be the weekly window.
 */
export function withRetryAfter(signal: LimitSignal, retryAfter: string | null, now: number): LimitSignal {
  if (!retryAfter) return signal;
  const secs = Number(retryAfter);
  const at = Number.isFinite(secs) ? now + secs * 1000 : Date.parse(retryAfter);
  if (!Number.isFinite(at) || at <= now || at - now > 8 * 86_400_000) return signal;
  return {
    ...signal,
    readings: signal.readings.map((r) =>
      r.status === 'exceeded' && r.resetsAt === undefined
        ? { ...r, resetsAt: at, window: at - now > 5 * HOUR + 10 * 60_000 ? '7d' : r.window }
        : r,
    ),
  };
}
