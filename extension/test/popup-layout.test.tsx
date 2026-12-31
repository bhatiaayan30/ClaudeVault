// @vitest-environment jsdom
// Articulated by Ayan Bhatia

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { EXPORTERS, type Conversation, type Diagnostics, type ParseResult } from '@claude-vault/shared';
import type { VaultMeta } from '@claude-vault/shared/vault';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  view: { kind: 'wrong-site' } as
    | { kind: 'loading' | 'wrong-site' }
    | { kind: 'error'; message: string }
    | { kind: 'ready'; tabId: number; result: ParseResult },
  vaultMetas: [] as VaultMeta[],
  vaultDocs: new Map<string, Conversation>(),
  tabsCreated: [] as string[],
  downloads: [] as Array<{ name: string; mime: string }>,
  renderCalls: [] as Array<{ fmt: string; title: string }>,
  saveCalls: [] as Array<{ id: string; syncMarker?: string }>,
  saved: false,
}));

vi.mock('webextension-polyfill', () => ({
  default: {
    runtime: {
      getManifest: () => ({ version: '9.1.2' }),
      getURL: (p: string) => `chrome-extension://test/${p}`,
    },
    tabs: {
      create: async ({ url }: { url: string }) => {
        state.tabsCreated.push(url);
      },
    },
    storage: {
      onChanged: {
        addListener: () => undefined,
        removeListener: () => undefined,
      },
      session: {
        set: async () => undefined,
      },
    },
  },
}));

vi.mock('@claude-vault/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@claude-vault/shared')>();
  return {
    ...actual,
    saveTextFile: (_doc: Document, _data: string | Uint8Array, name: string, mime: string) => {
      state.downloads.push({ name, mime });
    },
  };
});

vi.mock('../src/lib/export', () => ({
  renderExport: async (fmt: string, conv: Conversation) => {
    state.renderCalls.push({ fmt, title: conv.title });
    const def = EXPORTERS.find((e) => e.id === fmt)!;
    return { data: `mock-${fmt}`, name: `mock${def.suffix ? `_${def.suffix}` : ''}.${def.extension}`, mime: def.mime, copyable: def.copyable };
  },
}));

vi.mock('../src/lib/storage', () => ({
  loadSettings: async () => ({
    limitTracking: true,
    cacheTimer: true,
    cacheWindowMinutes: 5,
    floatingButton: true,
    handoff: true,
    contextMaxTokens: null,
    filenameTemplate: '{date}_{title}',
    includeAttachments: false,
    includeThinking: false,
    defaultFormat: 'md',
    theme: 'system',
  }),
  saveSettings: async () => undefined,
  loadStore: async () => ({ v: 1, sent: [], latest: {} }),
}));

vi.mock('../src/popup/useConversationView', () => ({
  useConversationView: () => ({
    view: state.view,
    tabId: state.view.kind === 'ready' ? state.view.tabId : null,
    refreshing: false,
    refreshUsage: async () => undefined,
    reload: () => undefined,
  }),
}));

const stableRefreshVault = async () => undefined;
const stableGetFromVault = async (id: string) => state.vaultDocs.get(id) ?? null;
const stableSaveToVault = async (conv: Conversation, syncMarker?: string) => {
  state.saveCalls.push({ id: conv.id ?? 'local', syncMarker });
  const meta: VaultMeta = {
    id: conv.id ?? 'local',
    title: conv.title,
    model: conv.model,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
    savedAt: '2026-12-27T00:00:00Z',
    syncMarker,
    messageCount: conv.messages.length,
    tokenEstimate: conv.tokenEstimate,
  };
  state.vaultMetas = [meta, ...state.vaultMetas.filter((m) => m.id !== meta.id)];
  state.vaultDocs.set(meta.id, conv);
  return meta;
};

vi.mock('../src/popup/useVaultSummary', () => ({
  useVaultSummary: () => ({
    metas: state.vaultMetas,
    loaded: true,
    refreshVault: stableRefreshVault,
    getFromVault: stableGetFromVault,
    saveToVault: stableSaveToVault,
  }),
}));

import { App } from '../src/popup/App';

function sampleConversation(id = 'conv-1', title = 'Architecture review'): Conversation {
  return {
    schemaVersion: 1,
    id,
    title,
    url: `https://claude.ai/chat/${id}`,
    model: 'claude-sonnet-4-5',
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-02T10:00:00Z',
    exportedAt: '2026-12-27T00:00:00Z',
    source: 'api',
    parserId: 'api-v1',
    parserVersion: '1.0.0',
    tokenEstimate: 1200,
    messages: [
      { id: 'm1', role: 'user', markdown: 'Hello', codeBlocks: [], links: [], artifacts: [] },
      { id: 'm2', role: 'assistant', markdown: 'Hi there!', codeBlocks: [], links: [], artifacts: [] },
    ],
  };
}

const sampleDiagnostics: Diagnostics = {
  url: 'https://claude.ai/chat/<id>',
  source: 'api',
  parserId: 'api-v1',
  parserVersion: '1.0.0',
  messageCount: 2,
  userCount: 1,
  assistantCount: 1,
  tokenEstimate: 1200,
  warnings: [],
  completeness: 'complete',
  completenessReasons: [],
};

let host: HTMLDivElement;
let root: Root;

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function renderApp() {
  await act(async () => {
    root.render(<App />);
  });
  await flush();
}

beforeEach(() => {
  vi.stubGlobal('__VAULT_ABOUT__', {
    license: 'Apache-2.0',
    releases: [
      { version: '9.1.2', date: '2027-01-03', sections: [{ category: 'Fixed', items: [{ title: 'Preview', body: 'Show the latest copy.' }] }] },
      { version: '9.1.1', context: 'Older snapshot', sections: [{ category: 'Added', items: [{ title: 'Added', body: 'Save a copy.' }] }] },
    ],
  });
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  state.view = { kind: 'wrong-site' };
  state.vaultMetas = [];
  state.vaultDocs = new Map();
  state.tabsCreated = [];
  state.downloads = [];
  state.renderCalls = [];
  state.saveCalls = [];
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  host.remove();
  vi.unstubAllGlobals();
});

const sectionOrder = () => {
  const main = host.querySelector('main.app')!;
  return [...main.children].map((el) => {
    if (el.matches('header.brand')) return 'header';
    if (el.matches('section.gauge')) return 'gauge';
    if (el.matches('section.vault-link')) return 'vault';
    if (el.matches('section.export')) return 'export';
    if (el.matches('section.chat')) return 'chat';
    if (el.matches('details.settings')) return 'settings';
    if (el.matches('details.about')) return 'about';
    if (el.matches('details.disclosure')) return 'diagnostics';
    if (el.matches('footer.app-footer')) return 'footer';
    if (el.matches('section.card')) return 'card';
    return el.className || el.tagName.toLowerCase();
  });
};

describe('popup layout and format selection', () => {
  it('places Usage limits first on non-claude.ai tabs with empty vault and hides Diagnostics', async () => {
    await renderApp();
    expect(sectionOrder()).toEqual(['header', 'gauge', 'card', 'vault', 'settings', 'about', 'footer', 'toast']);
    expect(host.textContent).toContain('Open a Claude conversation');
    expect(host.textContent).not.toContain('Diagnostics');
    expect(host.querySelectorAll('button.quick-format')).toHaveLength(0);
  });

  it('orders sections cleanly on a live chat and downloads the selected format', async () => {
    const conv = sampleConversation();
    state.view = { kind: 'ready', tabId: 7, result: { conversation: conv, diagnostics: sampleDiagnostics } };
    await renderApp();

    expect(sectionOrder()).toEqual(['header', 'gauge', 'chat', 'export', 'vault', 'diagnostics', 'settings', 'about', 'footer', 'toast']);

    expect(host.querySelectorAll('button.quick-format')).toHaveLength(0);
    expect(host.querySelectorAll('button[role="radio"]')).toHaveLength(EXPORTERS.filter((def) => def.implemented).length);

    // Ensure one-click labels never collide with the primary "Download <Format>" button name.
    const primaryMatches = [...host.querySelectorAll('button')].filter((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').includes('Download Markdown'));
    expect(primaryMatches).toHaveLength(1);

    const pdf = [...host.querySelectorAll<HTMLButtonElement>('button[role="radio"]')].find((b) => b.textContent === 'PDF')!;
    await act(async () => {
      pdf.click();
    });
    const download = host.querySelector<HTMLButtonElement>('button.primary')!;
    expect(download.textContent).toContain('Download PDF');
    await act(async () => { download.click(); });
    await flush();
    expect(state.renderCalls).toEqual([{ fmt: 'pdf', title: conv.title }]);
    expect(state.downloads).toEqual([{ name: 'mock.pdf', mime: 'application/pdf' }]);
    expect(host.querySelector('button[role="radio"][aria-checked="true"]')?.textContent).toBe('PDF');

    // Notion shortcut opens Vault bulk tab pre-selected to Notion.
    const notionBtn = [...host.querySelectorAll<HTMLButtonElement>('button.text-action')].find((b) => b.textContent?.includes('Notion ZIP'))!;
    await act(async () => {
      notionBtn.click();
    });
    expect(state.tabsCreated).toEqual(['chrome-extension://test/vault.html?section=live&format=notion']);
  });

  it('shows the installed release and switches changelog entries offline without changing the installed version', async () => {
    await renderApp();
    const about = host.querySelector<HTMLDetailsElement>('details.about')!;
    expect(about.open).toBe(false);
    about.querySelector('summary')!.click();
    expect(about.open).toBe(true);
    expect(about.querySelector('time')?.textContent).toBe('3 January 2027');
    expect(about.querySelector('a')?.getAttribute('href')).toBe('license.txt');
    expect(about.textContent).toContain('Apache-2.0');
    expect(about.textContent).toContain('Show the latest copy.');
    const history = about.querySelector('select')!;
    await act(async () => {
      history.value = '1';
      history.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(about.textContent).toContain('Save a copy.');
    expect(about.textContent).not.toContain('Show the latest copy.');
    expect(about.querySelector('summary')?.textContent).toContain('v9.1.2');
    expect(state.tabsCreated).toHaveLength(0);
  });

  it('supports saving the live chat directly into the Local vault from the popup', async () => {
    const conv = sampleConversation('conv-save', 'Saved from popup');
    state.view = { kind: 'ready', tabId: 3, result: { conversation: conv, diagnostics: sampleDiagnostics } };
    await renderApp();

    const saveBtn = host.querySelector<HTMLButtonElement>('button[aria-label="Save chat to Local vault"]')!;
    expect(saveBtn.textContent).toBe('Save chat');
    await act(async () => {
      saveBtn.click();
    });
    await flush();
    expect(state.saveCalls).toEqual([{ id: 'conv-save', syncMarker: conv.updatedAt }]);
    expect(host.textContent).toContain('1 saved chat');
    expect(host.querySelector('.toast')?.classList.contains('visible')).toBe(true);
    expect(host.querySelector('.toast')?.textContent).toContain('Saved to Local vault');
  });

  it('offers offline export of the latest saved vault chat when not on claude.ai', async () => {
    const latest = sampleConversation('v-2', 'Latest vault thread');
    const older = sampleConversation('v-1', 'Older vault thread');
    state.vaultDocs.set(latest.id!, latest);
    state.vaultDocs.set(older.id!, older);
    state.vaultMetas = [
      { id: 'v-2', title: latest.title, model: latest.model, createdAt: latest.createdAt, updatedAt: latest.updatedAt, savedAt: '2026-12-26T00:00:00Z', messageCount: 2, tokenEstimate: 1200 },
      { id: 'v-1', title: older.title, model: older.model, createdAt: older.createdAt, updatedAt: older.updatedAt, savedAt: '2026-12-25T00:00:00Z', messageCount: 2, tokenEstimate: 1200 },
    ];
    await renderApp();

    expect(sectionOrder()).toEqual(['header', 'gauge', 'card', 'chat', 'export', 'vault', 'settings', 'about', 'footer', 'toast']);
    expect(host.textContent).toContain('Latest saved in vault');
    expect(host.textContent).toContain('Latest vault thread');
    expect(host.textContent).toContain('Offline');

    const latex = [...host.querySelectorAll<HTMLButtonElement>('button[role="radio"]')].find((b) => b.textContent === 'LaTeX')!;
    await act(async () => {
      latex.click();
    });
    await act(async () => { host.querySelector<HTMLButtonElement>('button.primary')!.click(); });
    await flush();
    expect(state.renderCalls).toEqual([{ fmt: 'tex', title: 'Latest vault thread' }]);
    expect(state.downloads).toEqual([{ name: 'mock.tex', mime: 'application/x-tex;charset=utf-8' }]);

    // Preview opens the offline viewer URL pointing to vaultId.
    const previewBtn = [...host.querySelectorAll<HTMLButtonElement>('button.secondary')].find((b) => b.textContent?.includes('Preview'))!;
    await act(async () => {
      previewBtn.click();
    });
    expect(state.tabsCreated).toEqual(['chrome-extension://test/viewer.html?format=tex&vaultId=v-2']);
  });
});
