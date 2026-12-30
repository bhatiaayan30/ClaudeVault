// Articulated by Ayan Bhatia

export type LimitWindowId = '5h' | '7d';
export type LimitStatus = 'ok' | 'warning' | 'exceeded';
export type LimitSource = 'sse' | 'connect' | 'usage-endpoint' | 'http-429' | 'http-headers' | 'dom-banner';

/** One reading of one window. Utilization is a fraction 0..1; resetsAt is epoch milliseconds. */
export interface WindowReading {
  window: LimitWindowId;
  utilization?: number;
  resetsAt?: number;
  status: LimitStatus;
}

/** What a parser extracts from one response, frame or banner. */
export interface LimitSignal {
  source: LimitSource;
  readings: WindowReading[];
}

export interface StoredReading extends WindowReading {
  observedAt: number;
  source: LimitSource;
}

/**
 * Everything the tracker persists. Timestamps and numbers only: no conversation text, ever.
 * `sent` is the local clock time of each message the user sent (used for estimates when the
 * server has not told us the real numbers).
 */
export interface LimitStore {
  v: 1;
  sent: number[];
  latest: Partial<Record<LimitWindowId, StoredReading>>;
  /** Last observed send time per chat, used only for the estimated cache timer. */
  cacheActivity?: Record<string, number>;
}

export type WindowState = 'live' | 'idle' | 'estimate' | 'nodata';

export interface WindowSnapshot {
  window: LimitWindowId;
  state: WindowState;
  status: LimitStatus;
  /** Whole percent used, or null when unknown. */
  percent: number | null;
  resetsAt: number | null;
  resetsInMs: number | null;
  source: LimitSource | 'local' | null;
  /** Milliseconds since the reading was taken (null for local estimates). */
  ageMs: number | null;
  /** Messages the user sent in this window (local count). */
  messages: number;
}

export interface LimitSnapshot {
  now: number;
  windows: Record<LimitWindowId, WindowSnapshot>;
}
