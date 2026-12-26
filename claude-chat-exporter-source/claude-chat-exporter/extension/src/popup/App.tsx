// Articulated by Ayan Bhatia

import { useCallback, useEffect, useRef, useState } from 'react';
import { EXPORTERS, FeatureLockedError, assertAllowed, freeLicenseProvider, renderHtml, saveTextFile, type ExportFormat, type ParseResult } from '@cce/shared';
import { openPrintView, renderExport } from '../lib/export';
import browser from 'webextension-polyfill';
import { isClaudeUrl, requestFromTab, targetTab } from '../lib/messaging';
import { DEFAULT_SETTINGS, type Settings } from '../lib/protocol';
import { loadSettings, saveSettings } from '../lib/storage';
import { FuelGauge } from './FuelGauge';
import { SelfTest } from './SelfTest';
import { useLimitSnapshot } from './useLimits';

type View =
  | { kind: 'loading' }
  | { kind: 'wrong-site' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; tabId: number; result: ParseResult };

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const kTokens = (n: number): string => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

export function App() {
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [format, setFormat] = useState<ExportFormat>('md');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [refreshing, setRefreshing] = useState(false);
  const [tabId, setTabId] = useState<number | null>(null);
  const [toast, setToast] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const { snapshot } = useLimitSnapshot();

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 4000);
  }, []);

  const refreshUsage = useCallback(async (tab: number, quiet = false) => {
    setRefreshing(true);
    try {
      const r = await requestFromTab<{ updated: boolean }>(tab, { type: 'CCE_FETCH_USAGE' });
      if (!quiet && !r.updated) notify('Claude did not report usage for this account yet. Send a message and it will appear.');
    } catch (e) {
      if (!quiet) notify(`Could not refresh usage: ${errMsg(e)}`);
    } finally {
      setRefreshing(false);
    }
  }, [notify]);

  const fetchView = useCallback(async () => {
    try {
      const tab = await targetTab();
      if (!tab?.id || !isClaudeUrl(tab.url)) {
        setTabId(null);
        return setView({ kind: 'wrong-site' });
      }
      setTabId(tab.id);
      void refreshUsage(tab.id, true);
      const result = await requestFromTab<ParseResult>(tab.id, { type: 'CCE_LOAD' });
      setView({ kind: 'ready', tabId: tab.id, result });
    } catch (e) {
      setView({ kind: 'error', message: errMsg(e) });
    }
  }, [refreshUsage]);

  const load = useCallback(() => {
    setView({ kind: 'loading' });
    void fetchView();
  }, [fetchView]);

  useEffect(() => {
    void loadSettings().then(setSettings);
    // oxlint-disable-next-line react/set-state-in-effect -- every setState in fetchView runs after an await, never synchronously
    void fetchView();
  }, [fetchView]);

  const ready = view.kind === 'ready' ? view : null;
  const hasMessages = !!ready && ready.result.conversation.messages.length > 0;
  const exporter = EXPORTERS.find((e) => e.id === format)!;
  const copyable = exporter.target !== 'print' && format !== 'docx';

  const run = async (action: 'download' | 'copy', fmt: ExportFormat = format) => {
    if (!ready) return;
    const c = ready.result.conversation;
    try {
      const ex = EXPORTERS.find((e) => e.id === fmt)!;
      if (ex.target === 'print') {
        assertAllowed(ex.feature, await freeLicenseProvider.getLicense());
        await openPrintView(renderHtml(c));
        return notify('Print view opened. Choose "Save as PDF" as the printer.');
      }
      const out = await renderExport(fmt, c, { handoff: settings.handoff });
      if (action === 'copy' && typeof out.data === 'string') {
        await navigator.clipboard.writeText(out.data);
        notify(fmt === 'context' ? 'Copied. Paste it into ChatGPT, Gemini or another Claude chat.' : 'Copied to clipboard');
      } else {
        saveTextFile(document, out.data, out.name, out.mime);
        notify(`Saved ${out.name}`);
      }
    } catch (e) {
      notify(e instanceof FeatureLockedError ? 'This format needs a Pro license.' : errMsg(e));
    }
  };

  const copyText = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(done);
    } catch (e) {
      notify(`Could not copy: ${errMsg(e)}`);
    }
  };

  const setting = (key: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    setSettings((s) => ({ ...s, [key]: checked })); // update the UI first, persist right after
    void saveSettings({ [key]: checked });
  };

  const diag = ready?.result.diagnostics;

  return (
    <main className="app">
      <header className="head">
        <h1>Claude Chat Exporter</h1>
        <button className="link" onClick={load} disabled={view.kind === 'loading'}>Reload chat</button>
      </header>

      <FuelGauge
        windows={snapshot.windows}
        enabled={settings.limitTracking}
        refreshing={refreshing}
        canRefresh={tabId !== null}
        onRefresh={() => tabId !== null && void refreshUsage(tabId)}
      />

      {view.kind === 'loading' && <p className="muted">Reading this chat…</p>}
      {view.kind === 'wrong-site' && (
        <section className="empty">
          <h2>Open a Claude conversation</h2>
          <p className="muted">Go to a chat on claude.ai, then click this icon again to export it.</p>
        </section>
      )}
      {view.kind === 'error' && (
        <section className="empty" role="alert">
          <h2>Could not read this page</h2>
          <p className="muted">{view.message}</p>
        </section>
      )}

      {ready && (
        <>
          <section aria-label="Current chat" className="chat">
            <p className="title">{ready.result.conversation.title}</p>
            <p className="muted">
              {diag!.messageCount} messages · ~{kTokens(diag!.tokenEstimate)} tokens
              {ready.result.conversation.model ? ` · ${ready.result.conversation.model}` : ''}
              {diag!.source !== 'api' ? ' · from page' : ''}
            </p>
          </section>

          <section aria-label="Export" className="export">
            <div role="radiogroup" aria-label="Export format" className="chips">
              {EXPORTERS.map((e) => (
                <button key={e.id} role="radio" aria-checked={format === e.id} className="chip" disabled={!e.implemented} onClick={() => setFormat(e.id)}>
                  {e.label}
                </button>
              ))}
            </div>
            <div className="actions">
              <button className="primary" onClick={() => void run('download')} disabled={!hasMessages}>
                {exporter.target === 'print' ? 'Open print view' : `Download ${exporter.label}`}
              </button>
              <button className="secondary" onClick={() => void run('copy')} disabled={!hasMessages || !copyable}>Copy</button>
            </div>
            <button className="secondary wide" onClick={() => void browser.tabs.create({ url: browser.runtime.getURL('vault.html') })}>
              Vault: bulk export, search &amp; Obsidian / Notion / RAG
            </button>
            <button className="handoff" onClick={() => void run('copy', 'context')} disabled={!hasMessages}>
              <strong>Copy for context</strong>
              <span className="muted">Paste into ChatGPT, Gemini or another Claude chat · ~{kTokens(diag!.tokenEstimate)} tokens</span>
            </button>
          </section>

          <details className="diag" open={diag!.warnings.length > 0}>
            <summary>
              Diagnostics{diag!.warnings.length > 0 && ` (${diag!.warnings.length} warning${diag!.warnings.length > 1 ? 's' : ''})`}
            </summary>
            <dl>
              <dt>Source</dt>
              <dd>{diag!.source === 'api' ? 'Claude API (full history)' : diag!.source === 'dom-fallback' ? 'Page (API failed)' : 'Page'}</dd>
              <dt>Reader</dt>
              <dd>{diag!.parserId ?? 'none'}{diag!.parserVersion ? ` @ ${diag!.parserVersion}` : ''}</dd>
              <dt>Messages</dt>
              <dd>{diag!.userCount} yours, {diag!.assistantCount} Claude</dd>
            </dl>
            {diag!.warnings.length > 0 && (
              <ul className="warnings">{diag!.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            )}
            <div className="actions">
              <button className="secondary" onClick={() => void copyText(JSON.stringify(diag, null, 2), 'Diagnostics copied')}>Copy diagnostics</button>
              <button
                className="secondary"
                onClick={() => void requestFromTab<string>(ready.tabId, { type: 'CCE_SKELETON' }).then((t) => copyText(t, 'Page structure copied (no message text)')).catch((e) => notify(errMsg(e)))}
              >
                Copy page structure
              </button>
            </div>
          </details>
        </>
      )}

      <details className="diag">
        <summary>Self-test</summary>
        <SelfTest tabId={tabId} notify={notify} />
      </details>

      <details className="diag">
        <summary>Settings</summary>
        <label className="check"><input type="checkbox" checked={settings.limitTracking} onChange={setting('limitTracking')} /> Track usage limits (reads Claude's own limit data)</label>
        <label className="check"><input type="checkbox" checked={settings.floatingButton} onChange={setting('floatingButton')} /> Show an "Export MD" button on claude.ai</label>
        <label className="check"><input type="checkbox" checked={settings.handoff} onChange={setting('handoff')} /> Add handoff instructions to "Copy for context"</label>
        <label className="check"><input type="checkbox" checked={settings.includeThinking} onChange={setting('includeThinking')} /> Include Claude's thinking in exports</label>
        <p className="muted">Everything stays on this device. Reload the chat after changing options that affect exports.</p>
      </details>

      <div className="toast" role="status" aria-live="polite">{toast}</div>
      <p className="muted credit">Made by Ayan Bhatia</p>
    </main>
  );
}
