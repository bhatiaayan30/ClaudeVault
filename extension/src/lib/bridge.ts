// Articulated by Ayan Bhatia

import type { LimitSignal, LimitSource, LimitStatus, LimitWindowId } from '@claude-vault/shared';

/** Messages from the page-world interceptor to the content script (window.postMessage). */
export const BRIDGE_SOURCE = 'cce-interceptor';
export type InterceptorMessage = { type: 'signal'; signal: LimitSignal } | { type: 'sent'; signal?: LimitSignal };

const SOURCES: LimitSource[] = ['sse', 'connect', 'usage-endpoint', 'http-429', 'http-headers', 'dom-banner'];
const STATUSES: LimitStatus[] = ['ok', 'warning', 'exceeded'];
const WINDOWS: LimitWindowId[] = ['5h', '7d'];
const num = (v: unknown): boolean => v === undefined || (typeof v === 'number' && Number.isFinite(v));

/** The page can post anything to itself, so the receiver re-validates every field before storing it. */
export function parseBridgeEvent(data: unknown): InterceptorMessage | null {
  const d = data as { source?: unknown; v?: unknown; payload?: { type?: unknown; signal?: { source?: unknown; readings?: unknown } } } | null;
  if (!d || d.source !== BRIDGE_SOURCE || d.v !== 1 || !d.payload) return null;
  const { type } = d.payload;
  if (type === 'sent' && d.payload.signal === undefined) return { type };
  if ((type !== 'signal' && type !== 'sent') || !d.payload.signal) return null;
  const { source, readings } = d.payload.signal;
  if (!SOURCES.includes(source as LimitSource) || !Array.isArray(readings) || readings.length > 4) return null;
  const clean = [];
  for (const r of readings as Array<Record<string, unknown>>) {
    if (!r || !WINDOWS.includes(r.window as LimitWindowId) || !STATUSES.includes(r.status as LimitStatus) || !num(r.utilization) || !num(r.resetsAt)) return null;
    clean.push({ window: r.window as LimitWindowId, status: r.status as LimitStatus, utilization: r.utilization as number | undefined, resetsAt: r.resetsAt as number | undefined });
  }
  return { type, signal: { source: source as LimitSource, readings: clean } };
}
