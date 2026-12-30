// Articulated by Ayan Bhatia

import { beforeEach, describe, expect, it, vi } from 'vitest';

const backing: Record<string, unknown> = {};
vi.mock('webextension-polyfill', () => ({
  default: {
    storage: {
      local: {
        get: async (key: string) => (key in backing ? { [key]: backing[key] } : {}),
        set: async (obj: Record<string, unknown>) => Object.assign(backing, obj),
      },
    },
  },
}));

import { DEFAULT_SETTINGS, KEY_LIMITS, KEY_SETTINGS } from '../src/lib/protocol';
import { loadSettings, loadStore } from '../src/lib/storage';

describe('loadStore defensive guards', () => {
  beforeEach(() => {
    for (const k of Object.keys(backing)) delete backing[k];
  });

  it('returns an empty store when latest is null or an array', async () => {
    backing[KEY_LIMITS] = { v: 1, sent: [], latest: null };
    expect(await loadStore()).toEqual({ v: 1, sent: [], latest: {} });
    backing[KEY_LIMITS] = { v: 1, sent: [], latest: [] };
    expect(await loadStore()).toEqual({ v: 1, sent: [], latest: {} });
  });

  it('preserves valid stored limit data', async () => {
    const valid = { v: 1 as const, sent: [1000], latest: { '5h': { window: '5h' as const, status: 'ok' as const, utilization: 0.4, observedAt: 1000, source: 'usage-endpoint' as const } } };
    backing[KEY_LIMITS] = valid;
    expect(await loadStore()).toEqual(valid);
  });

  it('sanitizes filenameTemplate and contextMaxTokens in loadSettings', async () => {
    backing[KEY_SETTINGS] = { filenameTemplate: '   ', contextMaxTokens: 10 };
    const s = await loadSettings();
    expect(s.filenameTemplate).toBe(DEFAULT_SETTINGS.filenameTemplate);
    expect(s.contextMaxTokens).toBeNull();
    backing[KEY_SETTINGS] = { filenameTemplate: '{date}_{id}', contextMaxTokens: 16_000.9 };
    const s2 = await loadSettings();
    expect(s2.filenameTemplate).toBe('{date}_{id}');
    expect(s2.contextMaxTokens).toBe(16_000);
  });
});
