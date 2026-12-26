// Articulated by Ayan Bhatia

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { renderHtml, saveTextFile, type ConversationSummary, type Conversation } from '@cce/shared';
import type { BulkProgress, PackageFormat } from '@cce/shared/bulk';
import { needsSync, openVault, searchDocs, toDoc, type SearchDoc, type Vault, type VaultMeta } from '@cce/shared/vault';
import { findClaudeTab, requestFromTab } from '../lib/messaging';
import { loadSettings } from '../lib/storage';

type Tab = 'live' | 'vault';
const FORMATS: Array<{ id: PackageFormat; label: string; hint: string }> = [
  { id: 'md', label: 'Markdown', hint: 'One .md per conversation' },
  { id: 'obsidian', label: 'Obsidian vault', hint: 'Notes with properties, tags, related-note links and an index' },
  { id: 'notion', label: 'Notion import', hint: 'Markdown pages plus a CSV database (Import > Markdown & CSV)' },
  { id: 'rag', label: 'RAG chunks (JSONL)', hint: 'Embedding-ready chunks of every message' },
  { id: 'context', label: 'Context prompts', hint: 'Paste-ready prompts for other AIs' },
  { id: 'json', label: 'JSON', hint: 'Full structured data' },
  { id: 'html', label: 'HTML', hint: 'Standalone, styled pages' },
  { id: 'docx', label: 'DOCX', hint: 'Word documents' },
  { id: 'txt', label: 'TXT', hint: 'Plain text' },
  { id: 'csv', label: 'CSV', hint: 'One row per message' },
];
const DELAYS = [300, 600, 1000, 2000];
const SPLITS = [25, 100, 250];
/** `vault.html?splitKb=6` forces tiny parts so the splitting path can be tested end to end (like `popup.html?tab=claude`). */
const DEV_SPLIT_KB = Number(new URLSearchParams(location.search).get('splitKb')) || 0;
const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const day = (iso?: string): string => (iso ? iso.slice(0, 10) : '');

export function VaultApp() {
  const [tab, setTab] = useState<Tab>('live');
  const [tabId, setTabId] = useState<number | null>(null);
  const [list, setList] = useState<ConversationSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState('');
  const [meta, setMeta] = useState<VaultMeta[]>([]);
  const [docs, setDocs] = useState<SearchDoc[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [vaultSelected, setVaultSelected] = useState<Set<string>>(new Set());
  const [f, setF] = useState({ q: '', model: '', after: '', before: '' });
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState<PackageFormat>('obsidian');
  const [alsoSave, setAlsoSave] = useState(true);
  const [delay, setDelay] = useState(600);
  const [progress, setProgress] = useState<BulkProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [failures, setFailures] = useState<Array<{ id: string; title: string; error: string }>>([]);
  const [status, setStatus] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [usage, setUsage] = useState('');
  const [splitMb, setSplitMb] = useState(100);
  const [previewDoc, setPreviewDoc] = useState<{ title: string; html: string } | null>(null);
  const vault = useRef<Vault | null>(null);
  const abort = useRef<AbortController | null>(null);

  const refreshVault = useCallback(async () => {
    if (!vault.current) return;
    const [m, all] = await Promise.all([vault.current.list(), vault.current.all()]);
    setMeta(m);
    setDocs(all.map((r) => toDoc(r.id, r.conversation)));
    try {
      const est = await navigator.storage?.estimate?.();
      const persisted = await navigator.storage?.persisted?.();
      setUsage(est?.usage !== undefined ? `${(est.usage / 1024 / 1024).toFixed(1)} MB on this device, ${persisted ? 'protected from automatic cleanup' : 'the browser may clear it if the disk runs low'}` : '');
    } catch {
      setUsage('');
    }
  }, []);

  useEffect(() => {
    void (async () => {
      vault.current = await openVault(indexedDB);
      await refreshVault();
      const t = await findClaudeTab();
      setTabId(t?.id ?? null);
    })();
    return () => vault.current?.close();
  }, [refreshVault]);

  const saved = useMemo(() => new Map(meta.map((m) => [m.id, m])), [meta]);
  const models = useMemo(() => [...new Set(list.map((c) => c.model).filter((m): m is string => !!m))].sort(), [list]);
  const shown = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return list.filter((c) => (!q || c.title.toLowerCase().includes(q)) && (!f.model || c.model === f.model) && (!f.after || day(c.updatedAt) >= f.after) && (!f.before || day(c.updatedAt) <= f.before));
  }, [list, f]);
  const changed = useMemo(() => list.filter((c) => needsSync(c.updatedAt, saved.get(c.id))), [list, saved]);
  const deferredQuery = useDeferredValue(query);
  const hits = useMemo(() => searchDocs(docs, deferredQuery), [docs, deferredQuery]);

  // Do not let a stray close or reload throw away a half-finished export.
  useEffect(() => {
    if (!running) return;
    const guard = (e: BeforeUnloadEvent): void => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [running]);

  const loadList = async () => {
    setError('');
    setLoadingList(true);
    try {
      const t = await findClaudeTab();
      if (!t?.id) throw new Error('Open claude.ai in a browser tab first, then try again.');
      setTabId(t.id);
      setList(await requestFromTab<ConversationSummary[]>(t.id, { type: 'CCE_LIST' }));
      setSelected(new Set());
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoadingList(false);
    }
  };

  const flip = (set: Set<string>, id: string): Set<string> => {
    const n = new Set(set);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  };

  /** Builds one ZIP, or several when the export is big, so a single ZIP never has to sit in memory. Returns the part count. */
  const download = async (convs: Conversation[], fmt: PackageFormat): Promise<number> => {
    const { buildPackage, planParts, zipPackage } = await import('@cce/shared/bulk');
    const s = await loadSettings();
    const parts = planParts(convs, fmt, DEV_SPLIT_KB ? DEV_SPLIT_KB * 1024 : splitMb * 1024 * 1024);
    for (let i = 0; i < parts.length; i++) {
      const pkg = await buildPackage(parts[i], fmt, { now: new Date(), handoff: s.handoff, part: { index: i + 1, total: parts.length } });
      saveTextFile(document, zipPackage(pkg), `${pkg.folder}.zip`, 'application/zip');
      if (i < parts.length - 1) await new Promise((r) => setTimeout(r, 400)); // let the browser start each download
    }
    return parts.length;
  };

  const run = async (mode: 'zip' | 'save') => {
    if (tabId === null || running) return;
    const items = list.filter((c) => selected.has(c.id)).map((c) => ({ id: c.id, title: c.title }));
    if (!items.length) return;
    const ac = new AbortController();
    abort.current = ac;
    setRunning(true);
    setFailures([]);
    setStatus('');
    setProgress({ done: 0, total: items.length, failed: 0 });
    try {
      const { runBulk } = await import('@cce/shared/bulk');
      const res = await runBulk(items, (it) => requestFromTab<Conversation>(tabId, { type: 'CCE_FETCH_CONV', id: it.id }), { delayMs: delay, signal: ac.signal, onProgress: setProgress });
      const convs = res.ok.map((x) => x.value);
      if (mode === 'save' || alsoSave) {
        // Ask the browser not to evict the vault. Never await it: Firefox may show a permission prompt, and the export must not wait on that.
        void navigator.storage?.persist?.().catch(() => false);
        for (const x of res.ok) await vault.current!.put(x.value, new Date(), list.find((l) => l.id === x.id)?.updatedAt);
        await refreshVault();
      }
      const zips = mode === 'zip' && convs.length ? await download(convs, format) : 0;
      setFailures(res.failed);
      const parts = [`${convs.length} of ${items.length} conversations fetched`];
      if (zips) parts.push(`${zips > 1 ? `${zips} ZIPs (it was big, so it was split; allow multiple downloads if asked)` : 'ZIP'} downloaded (${FORMATS.find((x) => x.id === format)!.label})`);
      if (mode === 'save' || alsoSave) parts.push('saved to the vault');
      if (res.failed.length) parts.push(`${res.failed.length} failed`);
      if (res.cancelled) parts.push('cancelled');
      setStatus(parts.join('. ') + '.' + (res.stopped ? ` ${res.stopped}` : ''));
    } catch (e) {
      setStatus(`Stopped: ${errMsg(e)}`);
    } finally {
      setRunning(false);
      abort.current = null;
    }
  };

  const exportVault = async () => {
    const all = await vault.current!.all();
    const convs = all.filter((r) => vaultSelected.has(r.id)).map((r) => r.conversation);
    if (!convs.length) return;
    try {
      await download(convs, format);
      setStatus(`ZIP downloaded (${convs.length} conversations from the vault).`);
    } catch (e) {
      setStatus(`Export failed: ${errMsg(e)}`);
    }
  };

  const preview = async (id: string) => {
    const rec = await vault.current!.get(id);
    if (rec) setPreviewDoc({ title: rec.title, html: renderHtml(rec.conversation) });
  };

  const removeFromVault = async (ids: string[]) => {
    for (const id of ids) await vault.current!.delete(id);
    setVaultSelected(new Set());
    await refreshVault();
    setStatus(`Deleted ${ids.length} from the vault.`);
  };

  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <main className="page">
      <header>
        <h1>Claude Chat Exporter: Vault</h1>
        <p className="muted">Everything stays on this device. Bulk export reads your own conversations from claude.ai, one at a time, with a pause between requests.</p>
        <div role="tablist" aria-label="Sections" className="tabs">
          <button role="tab" aria-selected={tab === 'live'} onClick={() => setTab('live')}>Claude.ai</button>
          <button role="tab" aria-selected={tab === 'vault'} onClick={() => setTab('vault')}>Vault ({meta.length})</button>
        </div>
      </header>

      {tab === 'live' && (
        <section aria-label="Bulk export">
          <div className="bar">
            <button className="primary" onClick={() => void loadList()} disabled={loadingList || running}>{loadingList ? 'Loading…' : list.length ? 'Reload conversations' : 'Load conversations'}</button>
            {tabId === null && <span className="muted">No claude.ai tab found yet. Open one, then load.</span>}
            {list.length > 0 && <span className="muted">{list.length} conversations · {shown.length} shown · {selected.size} selected</span>}
          </div>
          {error && <p role="alert" className="error">{error}</p>}

          {list.length > 0 && (
            <>
              <div className="filters">
                <label>Title <input aria-label="Filter by title" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="contains…" /></label>
                <label>Model <select aria-label="Filter by model" value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })}><option value="">All</option>{models.map((m) => <option key={m}>{m}</option>)}</select></label>
                <label>Updated after <input type="date" aria-label="Updated after" value={f.after} onChange={(e) => setF({ ...f, after: e.target.value })} /></label>
                <label>before <input type="date" aria-label="Updated before" value={f.before} onChange={(e) => setF({ ...f, before: e.target.value })} /></label>
              </div>
              <div className="bar">
                <button onClick={() => setSelected(new Set(shown.map((c) => c.id)))}>Select all shown</button>
                <button onClick={() => setSelected(new Set(changed.map((c) => c.id)))} title="Not in the vault yet, or changed since you saved it">Select new &amp; changed ({changed.length})</button>
                <button onClick={() => setSelected(new Set())}>Clear selection</button>
              </div>
              <div className="tablewrap">
                <table>
                  <caption className="sr">Conversations on claude.ai</caption>
                  <thead><tr><th scope="col">Select</th><th scope="col">Title</th><th scope="col">Model</th><th scope="col">Updated</th><th scope="col">Vault</th></tr></thead>
                  <tbody>
                    {shown.map((c) => (
                      <tr key={c.id}>
                        <td><input type="checkbox" aria-label={`Select ${c.title}`} checked={selected.has(c.id)} onChange={() => setSelected(flip(selected, c.id))} /></td>
                        <td>{c.title}</td><td>{c.model ?? ''}</td><td>{day(c.updatedAt)}</td>
                        <td>{saved.has(c.id) ? (needsSync(c.updatedAt, saved.get(c.id)) ? 'Changed' : 'Saved') : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <fieldset className="export">
                <legend>Export the {selected.size} selected</legend>
                <label>Format <select aria-label="Export format" value={format} onChange={(e) => setFormat(e.target.value as PackageFormat)}>{FORMATS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
                <span className="muted">{FORMATS.find((x) => x.id === format)!.hint}</span>
                <label>Split ZIPs larger than <select aria-label="Split ZIPs larger than" value={splitMb} onChange={(e) => setSplitMb(Number(e.target.value))}>{SPLITS.map((m) => <option key={m} value={m}>{m} MB</option>)}</select></label>
                <label>Pause between requests <select aria-label="Pause between requests" value={delay} onChange={(e) => setDelay(Number(e.target.value))}>{DELAYS.map((d) => <option key={d} value={d}>{d / 1000} s</option>)}</select></label>
                <label className="check"><input type="checkbox" checked={alsoSave} onChange={(e) => setAlsoSave(e.target.checked)} /> Also save to the vault</label>
                <div className="bar">
                  <button className="primary" disabled={!selected.size || running} onClick={() => void run('zip')}>Export selected as ZIP</button>
                  <button disabled={!selected.size || running} onClick={() => void run('save')}>Save selected to vault</button>
                  {running && <button onClick={() => abort.current?.abort()}>Cancel</button>}
                </div>
              </fieldset>
            </>
          )}

          {progress && (
            <div className="progress">
              <div className="meter" role="progressbar" aria-label="Export progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><div style={{ width: `${pct}%` }} /></div>
              <p className="muted">{progress.done} of {progress.total}{progress.failed ? ` · ${progress.failed} failed` : ''}{running && progress.current ? ` · ${progress.current}` : ''}</p>
            </div>
          )}
          <p role="status" aria-live="polite">{status}</p>
          {failures.length > 0 && (
            <details open><summary>{failures.length} could not be fetched</summary><ul>{failures.map((x) => <li key={x.id}><strong>{x.title}</strong>: {x.error}</li>)}</ul></details>
          )}
        </section>
      )}

      {tab === 'vault' && (
        <section aria-label="Vault">
          <div className="bar">
            <input className="grow" type="search" aria-label="Search the vault" placeholder='Search: words, "exact phrase", model:opus, from:me, after:2026-01-01, has:code' value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <p className="muted">{meta.length} saved · {hits.length} match{hits.length === 1 ? '' : 'es'}{usage ? ` · ${usage}` : ''}</p>
          <ul className="hits">
            {hits.map((h) => (
              <li key={h.id} className="hit">
                <label className="check"><input type="checkbox" aria-label={`Select ${h.title}`} checked={vaultSelected.has(h.id)} onChange={() => setVaultSelected(flip(vaultSelected, h.id))} />
                  <strong>{h.titleParts.map((p, i) => (p.match ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}</strong></label>
                <div className="muted">{day(h.updatedAt)}{h.model ? ` · ${h.model}` : ''} · {h.messageCount} messages</div>
                {h.snippets.map((s) => (
                  <p key={s.messageIndex} className="snip"><em>{s.role === 'user' ? 'You' : 'Claude'}:</em> {s.parts.map((p, i) => (p.match ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}</p>
                ))}
                <div className="bar"><button onClick={() => void preview(h.id)}>Preview</button><button onClick={() => void removeFromVault([h.id])}>Delete</button></div>
              </li>
            ))}
          </ul>
          <fieldset className="export">
            <legend>With the {vaultSelected.size} selected</legend>
            <label>Format <select aria-label="Vault export format" value={format} onChange={(e) => setFormat(e.target.value as PackageFormat)}>{FORMATS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
            <div className="bar">
              <button className="primary" disabled={!vaultSelected.size} onClick={() => void exportVault()}>Export selected as ZIP</button>
              <button disabled={!hits.length} onClick={() => setVaultSelected(new Set(hits.map((h) => h.id)))}>Select all results</button>
              <button disabled={!vaultSelected.size} onClick={() => void removeFromVault([...vaultSelected])}>Delete selected</button>
              <button disabled={!meta.length} onClick={() => { if (confirmClear) { void vault.current!.clear().then(refreshVault); setConfirmClear(false); setStatus('Vault cleared.'); } else setConfirmClear(true); }}>{confirmClear ? 'Click again to erase everything' : 'Clear vault'}</button>
            </div>
          </fieldset>
          <p role="status" aria-live="polite">{status}</p>
          {previewDoc && (
            <section aria-label="Preview" className="preview">
              <div className="bar"><strong>Preview: {previewDoc.title}</strong><button onClick={() => setPreviewDoc(null)}>Close preview</button></div>
              {/* Fully sandboxed: the page gets no scripts and no access to the extension, even though its content came from a conversation. */}
              <iframe title="Conversation preview" sandbox="" srcDoc={previewDoc.html} />
            </section>
          )}
        </section>
      )}
      <p className="muted credit">Made by Ayan Bhatia</p>
    </main>
  );
}
