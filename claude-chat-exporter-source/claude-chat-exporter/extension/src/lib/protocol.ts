// Articulated by Ayan Bhatia

import type { LimitStore } from '@cce/shared';

export type CceRequest = { type: 'CCE_LOAD' } | { type: 'CCE_SKELETON' } | { type: 'CCE_FETCH_USAGE' } | { type: 'CCE_SELFTEST' } | { type: 'CCE_LIST' } | { type: 'CCE_FETCH_CONV'; id: string };
export type CceResponse<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

export interface Settings {
  /** Watch claude.ai's own limit data to drive the usage gauge. */
  limitTracking: boolean;
  /** Small "Export MD" button on claude.ai pages. */
  floatingButton: boolean;
  /** Add handoff instructions to "Copy for context". */
  handoff: boolean;
  includeThinking: boolean;
}

export const DEFAULT_SETTINGS: Settings = { limitTracking: true, floatingButton: true, handoff: true, includeThinking: false };
export const KEY_SETTINGS = 'cce.settings.v1';
export const KEY_LIMITS = 'cce.limits.v1';
export type { LimitStore };
