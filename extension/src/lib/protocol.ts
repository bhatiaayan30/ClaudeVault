// Articulated by Ayan Bhatia

import { DEFAULT_FILENAME_TEMPLATE, type ExportFormat, type LimitStore } from '@claude-vault/shared';

export type CceRequest =
  | { type: 'CCE_LOAD' }
  | { type: 'CCE_SKELETON' }
  | { type: 'CCE_FETCH_USAGE' }
  | { type: 'CCE_LIST' }
  | { type: 'CCE_FETCH_CONV'; id: string }
  | { type: 'CCE_FETCH_ASSET'; url: string };
export type CceResponse<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

export interface Settings {
  /** Watch claude.ai's own limit data to drive the usage gauge. */
  limitTracking: boolean;
  /** Show the locally estimated cache window for each chat. */
  cacheTimer: boolean;
  cacheWindowMinutes: 5 | 60;
  /** Small "Export MD" button on claude.ai pages. */
  floatingButton: boolean;
  /** Add handoff instructions to "Copy for context". */
  handoff: boolean;
  /** Optional token budget for Context exports (null = full conversation). */
  contextMaxTokens: number | null;
  /** Filename template tokens: {date} {time} {title} {model} {id} {messages}. */
  filenameTemplate: string;
  /** Opt-in: fetch same-origin claude.ai images/files during export (10 MB/file, 50 MB/ZIP cap). */
  includeAttachments: boolean;
  includeThinking: boolean;
  defaultFormat: ExportFormat;
  theme: 'system' | 'light' | 'dark';
}

export const DEFAULT_SETTINGS: Settings = {
  limitTracking: true, cacheTimer: true, cacheWindowMinutes: 5, floatingButton: true, handoff: true, contextMaxTokens: null,
  filenameTemplate: DEFAULT_FILENAME_TEMPLATE, includeAttachments: false, includeThinking: false,
  defaultFormat: 'md', theme: 'system',
};
export const KEY_SETTINGS = 'cce.settings.v1';
export const KEY_LIMITS = 'cce.limits.v1';
export type { LimitStore };
