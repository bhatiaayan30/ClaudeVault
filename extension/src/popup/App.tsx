import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_FILENAME_TEMPLATE, EXPORTERS, conversationIdFromUrl, estimateTokens, renderContextPrompt, renderFilename, saveTextFile,
  type ExportFormat,
} from '@claude-vault/shared';
import { sameInstant, vaultId } from '@claude-vault/shared/vault';
import browser from 'webextension-polyfill';
import { renderExport } from '../lib/export';
import { requestFromTab } from '../lib/messaging';
import { DEFAULT_SETTINGS, type Settings } from '../lib/protocol';
import { loadSettings, saveSettings } from '../lib/storage';
import { FuelGauge } from './FuelGauge';
import { AboutPanel } from './AboutPanel';
import { CacheTimer } from './CacheTimer';
import { useLimitSnapshot } from './useLimits';
import { useTheme } from './useTheme';
import { useConversationView } from './useConversationView';
import { useVaultSummary } from './useVaultSummary';
import { useOfflineVault } from './useOfflineVault';
import { VaultCard, type VaultSaveState } from './VaultCard';
import {
  ContextOptions, DiagnosticsPanel, DownloadIcon, FormatPicker,
  OpenIcon, RefreshIcon, SettingsIcon, SettingsPanel,
} from './PopupControls';

const errMsg = (e: unknown) => e instanceof Error ? e.message : String(e);
const kTokens = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);

export function App() {
  const [format, setFormat] = useState<ExportFormat>('md');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [busyFormat, setBusyFormat] = useState<ExportFormat | 'active' | null>(null);
  const [savingVault, setSavingVault] = useState(false);
  const [showContextOpts, setShowContextOpts] = useState(false);
  const [toast, setToast] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const settingsRef = useRef<HTMLDetailsElement>(null);
  const { snapshot, store } = useLimitSnapshot();

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 4500);
  }, []);

  const { view, tabId, refreshing, refreshUsage, reload } = useConversationView(notify);
  const { metas: vaultMetas, loaded: vaultLoaded, getFromVault, saveToVault } = useVaultSummary();

  useEffect(() => {
    void loadSettings().then((value) => {
      setSettings(value);
      setFormat(value.defaultFormat);
    }).catch((error: unknown) => notify(errMsg(error)));
    return () => {
      window.clearTimeout(timer.current);
    };
  }, [notify]);

  useTheme(settings.theme);

  const ready = view.kind === 'ready' ? view : null;
  const chatId = ready ? conversationIdFromUrl(ready.result.conversation.url) : null;
  const isWrongSite = view.kind === 'wrong-site';
  const { selectedVaultMeta, selectedVaultId, setChosenVaultId, offlineConv, offlineError } =
    useOfflineVault(isWrongSite, vaultMetas, getFromVault);

  const activeConversation = ready?.result.conversation ?? offlineConv;
  const hasMessages = !!activeConversation && activeConversation.messages.length > 0;
  const busy = busyFormat !== null;
  const exporter = EXPORTERS.find((e) => e.id === format)!;
  const copyable = exporter.copyable;

  const liveSavedMeta = useMemo(() => {
    if (!ready) return undefined;
    const id = vaultId(ready.result.conversation);
    return vaultMetas.find((m) => m.id === id);
  }, [ready, vaultMetas]);

  // Give partial captures independent IDs even if another tab saved the original after this popup opened.
  const saveCopy = ready !== null && ready.result.diagnostics.completeness !== 'complete';
  const liveSaveState: VaultSaveState = savingVault
    ? 'saving'
    : saveCopy ? 'copy'
    : !liveSavedMeta
      ? 'new'
      : sameInstant(ready?.result.conversation.updatedAt, liveSavedMeta.syncMarker ?? liveSavedMeta.updatedAt)
        ? 'saved'
        : 'update';

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((s) => ({ ...s, [key]: value }));
    if (key === 'defaultFormat') setFormat(value as ExportFormat);
    void saveSettings({ [key]: value })
      .then(() => {
        if (key === 'includeThinking' && view.kind === 'ready') reload();
      })
      .catch(async (e: unknown) => {
        notify(`Could not save settings: ${errMsg(e)}`);
        setSettings(await loadSettings());
      });
  };
  const reset = () => {
    setSettings(DEFAULT_SETTINGS);
    setFormat(DEFAULT_SETTINGS.defaultFormat);
    void saveSettings(DEFAULT_SETTINGS).then(() => notify('Settings restored to defaults')).catch((e: unknown) => notify(errMsg(e)));
  };
  const run = async (action: 'download' | 'copy', fmt: ExportFormat = format) => {
    if (!activeConversation || busy) return;
    setBusyFormat('active');
    try {
      let assets: Map<string, { mimeType: string; base64: string }> | undefined;
      if (ready && fmt === 'html' && settings.includeAttachments) {
        assets = new Map();
        for (const m of ready.result.conversation.messages) {
          for (const a of m.attachments ?? []) {
            if (a.kind !== 'image' || !a.sourceUrl || assets.has(a.sourceUrl)) continue;
            try {
              const got = await requestFromTab<{ base64: string; mimeType: string }>(ready.tabId, { type: 'CCE_FETCH_ASSET', url: a.sourceUrl });
              assets.set(a.sourceUrl, got);
            } catch {
              /* gracefully keep placeholder text */
            }
          }
        }
      }
      const out = await renderExport(fmt, activeConversation, {
        handoff: settings.handoff,
        maxTokens: fmt === 'context' ? settings.contextMaxTokens : null,
        filenameTemplate: settings.filenameTemplate,
        assets,
      });
      if (action === 'copy' && typeof out.data === 'string') {
        await navigator.clipboard.writeText(out.data);
        notify(fmt === 'context' ? 'Copied. Paste it into ChatGPT, Gemini or another Claude chat.' : 'Copied to clipboard');
      } else {
        saveTextFile(document, out.data, out.name, out.mime);
        notify(`Download started · ${out.name}`);
      }
    } catch (e) { notify(errMsg(e)); }
    finally { setBusyFormat(null); }
  };
  const open = (fmt: ExportFormat = format) => {
    const url = new URL(browser.runtime.getURL('viewer.html'));
    url.searchParams.set('format', fmt);
    if (fmt === 'context') {
      url.searchParams.set('handoff', settings.handoff ? '1' : '0');
      if (settings.contextMaxTokens) url.searchParams.set('maxTokens', String(settings.contextMaxTokens));
    }
    if (ready) {
      url.searchParams.set('tab', String(ready.tabId));
      const launch = (sessionKey?: string) => {
        if (sessionKey) url.searchParams.set('session', sessionKey);
        void browser.tabs.create({ url: url.href }).catch((e: unknown) => notify(errMsg(e)));
      };
      const session = (browser.storage as typeof browser.storage & { session?: { set: (o: Record<string, unknown>) => Promise<void> } }).session;
      if (session?.set) {
        const key = `cce.preview.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
        void session.set({ [key]: { result: ready.result, createdAt: Date.now() } }).then(() => launch(key), () => launch());
      } else {
        launch();
      }
      return;
    }
    if (!selectedVaultId) return;
    url.searchParams.set('vaultId', selectedVaultId);
    void browser.tabs.create({ url: url.href }).catch((e: unknown) => notify(errMsg(e)));
  };
  const openVaultPage = (section: 'vault' | 'live' = 'vault', targetFormat?: 'notion') => {
    const url = new URL(browser.runtime.getURL('vault.html'));
    url.searchParams.set('section', section);
    if (targetFormat) url.searchParams.set('format', targetFormat);
    void browser.tabs.create({ url: url.href }).catch((error: unknown) => notify(errMsg(error)));
  };
  const saveCurrentToVault = async () => {
    if (!ready || savingVault || !ready.result.conversation.messages.length) return;
    setSavingVault(true);
    try {
      const { conversation } = ready.result;
      const saved = saveCopy
        ? await saveToVault({ ...conversation, id: `local-${crypto.randomUUID()}`, title: `${conversation.title} (partial copy)` })
        : await saveToVault(conversation, conversation.updatedAt);
      notify(`Saved to Local vault · ${saved.title}`);
    } catch (error) {
      notify(`Could not save to vault: ${errMsg(error)}`);
    } finally {
      setSavingVault(false);
    }
  };
  const contextPreview = useMemo(() => {
    if (!activeConversation || (format !== 'context' && !showContextOpts)) return null;
    const prompt = renderContextPrompt(activeConversation, {
      handoff: settings.handoff,
      maxTokens: settings.contextMaxTokens ?? undefined,
    });
    const m = /\[(\d+) earlier message/.exec(prompt);
    return { tokens: estimateTokens(prompt), omitted: m ? Number(m[1]) : 0 };
  }, [activeConversation, format, showContextOpts, settings.handoff, settings.contextMaxTokens]);
  const filenamePreview = useMemo(() => {
    if (!activeConversation) return `${settings.filenameTemplate}.${exporter.extension}`;
    return renderFilename(settings.filenameTemplate || DEFAULT_FILENAME_TEMPLATE, activeConversation, exporter.extension, exporter.suffix);
  }, [activeConversation, settings.filenameTemplate, exporter.extension, exporter.suffix]);
  const copyText = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); notify(done); }
    catch (e) { notify(`Could not copy: ${errMsg(e)}`); }
  };
  const diag = ready?.result.diagnostics;
  const exportSection = (
    <section className="card export" aria-label="Export">
      <div className="section-heading">
        <h2>{ready ? 'Export conversation' : 'Export saved chat'}</h2>
        <span className="tag">{exporter.label}</span>
      </div>
      <FormatPicker value={format} onChange={setFormat} />
      <p className="format-description">{exporter.description}</p>
      {ready && diag && diag.completeness !== 'complete' && (
        <div className="completeness-alert" role="alert">
          <strong>{diag.completeness === 'fallback' ? 'Export may be incomplete (page fallback)' : 'Export may be incomplete'}</strong>
          <ul>{diag.completenessReasons.map((r, i) => <li key={`${i}-${r}`}>{r}</li>)}</ul>
          <button className="secondary" onClick={reload}>Retry from API</button>
        </div>
      )}
      <div className="actions">
        <button className="primary" onClick={() => void run('download')} disabled={!hasMessages || busy}>
          <DownloadIcon /> {busyFormat === 'active' ? 'Working…' : `Download ${exporter.label}`}
        </button>
        <button className="secondary" onClick={() => open()} disabled={!hasMessages || busy}><OpenIcon /> Preview</button>
        <button className="secondary" onClick={() => void run('copy')} disabled={!hasMessages || !copyable || busy}
          title={!copyable ? 'This format is available as a download' : 'Copy export to clipboard'}>Copy</button>
      </div>
      {(format === 'context' || showContextOpts) && contextPreview && (
        <ContextOptions settings={settings} update={update} tokens={kTokens(contextPreview.tokens)} omitted={contextPreview.omitted}
          onPreview={() => open('context')} onCopy={() => void run('copy', 'context')} disabled={!hasMessages || busy} />
      )}
      <div className="quick-actions">
        <button className="text-action" onClick={() => void run('copy', 'context')} disabled={!hasMessages || busy}>Copy for context</button>
        {format !== 'context' && (
          <button className="text-action" onClick={() => setShowContextOpts((v) => !v)}>{showContextOpts ? 'Hide budget' : 'Budget…'}</button>
        )}
        <button className="text-action" onClick={() => openVaultPage('live', 'notion')}
          title="Notion import is a bulk ZIP bundle — opens Vault with Notion pre-selected">Notion ZIP <span aria-hidden="true">↗</span></button>
      </div>
    </section>
  );

  return <main className="app">
    <header className="brand">
      <img className="brand-icon" src="./icons/icon.svg" alt="" width="36" height="36" />
      <div className="brand-name"><h1>Claude Vault</h1></div>
      <button className="icon-button" onClick={reload} disabled={view.kind === 'loading'} aria-label="Reload chat" title="Reload chat"><RefreshIcon /></button>
      <button className="icon-button" aria-label="Open settings" title="Open settings" onClick={() => {
        if (settingsRef.current) {
          settingsRef.current.open = true;
          settingsRef.current.scrollIntoView({ block: 'nearest' });
        }
      }}><SettingsIcon /></button>
    </header>

    <FuelGauge windows={snapshot.windows} enabled={settings.limitTracking} refreshing={refreshing} canRefresh={tabId !== null}
      onRefresh={() => tabId !== null && void refreshUsage(tabId)} />

    {view.kind === 'loading' && <p className="notice" role="status">Reading this chat…</p>}
    {isWrongSite && <>
      <section className="card">
        <h2>Open a Claude conversation</h2>
        <p className="muted">
          Visit a chat on claude.ai, then open this extension.
          {vaultLoaded && vaultMetas.length === 0 ? ' Save chats to your Local vault to export them here from any tab.' : ''}
        </p>
      </section>
      {selectedVaultMeta && <>
        <section className="card chat" aria-label="Latest saved chat">
          <div className="section-heading">
            <span className="eyebrow">{selectedVaultMeta.id === vaultMetas[0].id ? 'Latest saved in vault' : 'Saved in vault'}</span>
            <span className="tag">Offline</span>
          </div>
          {vaultMetas.length > 1 && (
            <select className="vault-picker" aria-label="Choose saved chat" value={selectedVaultMeta.id}
              onChange={(event) => setChosenVaultId(event.target.value)}>
              {vaultMetas.slice(0, 15).map((item) => (
                <option key={item.id} value={item.id}>{item.title} ({item.messageCount})</option>
              ))}
            </select>
          )}
          <h2 className="chat-title">{selectedVaultMeta.title}</h2>
          <p className="muted">
            {selectedVaultMeta.messageCount} messages · ~{kTokens(selectedVaultMeta.tokenEstimate)} tokens
            {selectedVaultMeta.model ? ` · ${selectedVaultMeta.model}` : ''}
            {' · '}<span className="nowrap">saved {selectedVaultMeta.savedAt.slice(0, 10)}</span>
          </p>
          {offlineError && <p className="small error-text" role="alert">{offlineError}</p>}
        </section>
        {exportSection}
      </>}
    </>}
    {view.kind === 'error' && <section className="card" role="alert"><h2>Could not read this chat</h2><p className="muted">{view.message}</p><button className="secondary" onClick={reload}>Try again</button></section>}

    {ready && diag && <>
      <section className="card chat" aria-label="Current chat">
        <div className="section-heading">
          <span className="eyebrow">Current conversation</span>
          <span className={`tag${diag.completeness !== 'complete' ? ' warn' : ''}`}>
            {diag.completeness === 'complete' ? 'Complete' : diag.completeness === 'fallback' ? 'Page fallback' : 'Partial'}
          </span>
        </div>
        <h2 className="chat-title">{ready.result.conversation.title}</h2>
        <p className="muted" title="Local text estimate. Claude's actual token count may differ.">{diag.messageCount} messages · ~{kTokens(diag.tokenEstimate)} tokens{ready.result.conversation.model ? ` · ${ready.result.conversation.model}` : ''}{diag.source !== 'api' ? ' · from page' : ''}</p>
        {settings.cacheTimer && chatId && <CacheTimer lastSent={store.cacheActivity?.[chatId.toLowerCase()]} minutes={settings.cacheWindowMinutes} />}
      </section>
      {exportSection}
    </>}

    <VaultCard
      count={vaultMetas.length}
      showSave={!!ready && hasMessages}
      saveState={liveSaveState}
      onSave={() => void saveCurrentToVault()}
      onOpen={() => openVaultPage('vault')}
    />

    {diag && <DiagnosticsPanel diagnostics={diag}
      onCopy={() => void copyText(JSON.stringify(diag, null, 2), 'Diagnostics copied')}
      onStructure={() => ready && void requestFromTab<unknown>(ready.tabId, { type: 'CCE_SKELETON' })
        .then((s) => copyText(JSON.stringify(s, null, 2), 'Page structure copied (no chat text)'))
        .catch((e: unknown) => notify(errMsg(e)))} />}

    <SettingsPanel settings={settings} update={update} onReset={reset} filename={filenamePreview} panelRef={settingsRef} />
    <AboutPanel />

    <footer className="app-footer"><span className="spark-dot" aria-hidden="true" />Made by Ayan Bhatia</footer>

    <p className={toast ? 'toast visible' : 'toast'} role="status" aria-live="polite">{toast}</p>
  </main>;
}
