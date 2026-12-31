// Articulated by Ayan Bhatia

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { PACKAGE_FORMATS, renderHtml, type Conversation, type ConversationSummary, type PackageFormat } from '@claude-vault/shared';
import type { BulkProgress, PackageProgress } from '@claude-vault/shared/bulk';
import {
  needsSync, openVault, parseImportFile, planImport, queryVault,
  type BulkJobRecord, type ImportConflictMode, type ImportParseResult, type SearchHit, type Vault, type VaultMeta, type VaultRecord, type VaultSort,
} from '@claude-vault/shared/vault';
import browser from 'webextension-polyfill';
import { findClaudeTab, requestFromTab } from '../lib/messaging';
import { useTheme } from './useTheme';
import { VaultTabs, type VaultTab } from './VaultTabs';
import { VaultResults } from './VaultResults';
import { VaultJobsBanner } from './VaultJobsBanner';
import { ImportPreview } from './ImportPreview';
import { LiveTab, type LiveFilters } from './LiveTab';
import { fetchJob, savedConversations, withVaultWrite } from './vaultJobs';
import { downloadPackageParts } from './vaultExport';

const PAGE_SIZE = 25;
const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const day = (iso?: string): string => (iso ? iso.slice(0, 10) : '');
const flip = (set: Set<string>, id: string): Set<string> => {
  const next = new Set(set);
  if (next.has(id)) next.delete(id); else next.add(id);
  return next;
};

export function VaultApp() {
  const [tab, setTab] = useState<VaultTab>(() => new URLSearchParams(location.search).get('section') === 'vault' ? 'vault' : 'live');
  const [tabId, setTabId] = useState<number | null>(null);
  const [list, setList] = useState<ConversationSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState('');
  const [meta, setMeta] = useState<VaultMeta[]>([]);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [hitTotal, setHitTotal] = useState(0);
  const [hitLimit, setHitLimit] = useState(PAGE_SIZE);
  const [hasMore, setHasMore] = useState(false);
  const [vaultSort, setVaultSort] = useState<VaultSort>('newest');
  const [vaultModel, setVaultModel] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [vaultSelected, setVaultSelected] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState<LiveFilters>({ q: '', model: '', after: '', before: '' });
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState<PackageFormat>(() => {
    const requested = new URLSearchParams(location.search).get('format');
    return PACKAGE_FORMATS.some((entry) => entry.id === requested) ? (requested as PackageFormat) : 'obsidian';
  });
  const [alsoSave, setAlsoSave] = useState(true);
  const [delay, setDelay] = useState(600);
  const [progress, setProgress] = useState<BulkProgress | null>(null);
  const [packProgress, setPackProgress] = useState<PackageProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [failures, setFailures] = useState<Array<{ id: string; title: string; error: string }>>([]);
  const [status, setStatus] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteCount, setConfirmDeleteCount] = useState<number | null>(null);
  const [undoCount, setUndoCount] = useState(0);
  const [vaultReady, setVaultReady] = useState(false);
  const [usage, setUsage] = useState('');
  const [splitMb, setSplitMb] = useState(100);
  const [previewDoc, setPreviewDoc] = useState<{ title: string; html: string } | null>(null);
  const [jobs, setJobs] = useState<BulkJobRecord[]>([]);
  const [importParsed, setImportParsed] = useState<ImportParseResult | null>(null);
  const [importMode, setImportMode] = useState<ImportConflictMode>('newer');
  const [importing, setImporting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const writing = running || importing || clearing;
  const vault = useRef<Vault | null>(null);
  const searchVersion = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const undoBuffer = useRef<VaultRecord[]>([]);
  const undoTimer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const deferredQuery = useDeferredValue(query);

  useTheme();

  const refreshSearch = useCallback(async () => {
    if (!vault.current) return;
    const version = ++searchVersion.current;
    try {
      const res = await queryVault(vault.current, deferredQuery, {
        offset: 0,
        limit: hitLimit,
        sort: vaultSort,
        model: vaultModel || undefined,
      });
      if (version !== searchVersion.current) return;
      setHits(res.hits);
      setHitTotal(res.total);
      setHasMore(res.hasMore);
    } catch (searchError) {
      if (version === searchVersion.current) setError('Could not search the vault. ' + errMsg(searchError));
    }
  }, [deferredQuery, hitLimit, vaultSort, vaultModel]);

  const refreshSearchRef = useRef(refreshSearch);
  useEffect(() => { refreshSearchRef.current = refreshSearch; }, [refreshSearch]);

  const refreshMeta = useCallback(async () => {
    if (!vault.current) return;
    const [m, savedJobs] = await Promise.all([vault.current.list(), vault.current.listJobs()]);
    setMeta(m);
    setJobs(savedJobs.filter((j) => !j.alsoSave || j.mode === 'zip' || j.pendingIds.length > 0 || j.failed.length > 0));
    try {
      const est = await navigator.storage?.estimate?.();
      const persisted = await navigator.storage?.persisted?.();
      setUsage(est?.usage !== undefined ? `${(est.usage / 1024 / 1024).toFixed(1)} MB on this device, ${persisted ? 'protected from automatic cleanup' : 'the browser may clear it if the disk runs low'}` : '');
    } catch {
      setUsage('');
    }
    await refreshSearchRef.current();
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const v = await openVault(indexedDB);
        if (!active) { v.close(); return; }
        vault.current = v;
        await v.ensureIndex();
        if (!active) return;
        setVaultReady(true);
        await refreshMeta();
        const t = await findClaudeTab();
        if (active) setTabId(t?.id ?? null);
      } catch (e) {
        if (active) setError(errMsg(e));
      }
    })();
    const onFocus = () => {
      void findClaudeTab().then((t) => { if (active) setTabId(t?.id ?? null); }).catch(() => undefined);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      window.clearTimeout(undoTimer.current);
      vault.current?.close();
    };
  }, [refreshMeta]);

  useEffect(() => {
    if (!vaultReady) return;
    void refreshSearch();
  }, [vaultReady, refreshSearch]);

  useEffect(() => {
    if (!running && !importing) return;
    const guard = (e: BeforeUnloadEvent): void => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [running, importing]);

  const saved = useMemo(() => new Map(meta.map((m) => [m.id, m])), [meta]);
  const models = useMemo(() => [...new Set(list.map((c) => c.model).filter((m): m is string => !!m))].sort(), [list]);
  const vaultModels = useMemo(() => [...new Set(meta.map((c) => c.model).filter((m): m is string => !!m))].sort(), [meta]);
  const shown = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return list.filter((c) => (!q || c.title.toLowerCase().includes(q)) && (!filters.model || c.model === filters.model) && (!filters.after || day(c.updatedAt) >= filters.after) && (!filters.before || day(c.updatedAt) <= filters.before));
  }, [list, filters]);
  const changed = useMemo(() => list.filter((c) => needsSync(c.updatedAt, saved.get(c.id))), [list, saved]);
  const importPlan = useMemo(() => (importParsed ? planImport(importParsed, meta, importMode) : null), [importParsed, meta, importMode]);

  const download = (convs: Conversation[], fmt: PackageFormat, opts?: { split?: number; signal?: AbortSignal }) =>
    downloadPackageParts(convs, fmt, { tabId, splitMb: opts?.split ?? splitMb, signal: opts?.signal, onProgress: setPackProgress });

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

  const executeJob = async (original: BulkJobRecord, targetIds: string[]) => {
    const db = vault.current;
    if (!db || writing || abort.current) return;
    const ac = new AbortController();
    abort.current = ac;
    setRunning(true);
    setFailures([]);
    setStatus('');
    setPackProgress(null);
    try {
      await withVaultWrite(async () => {
        const id = tabId ?? (await findClaudeTab())?.id;
        if (!id) throw new Error('Open claude.ai in a browser tab first.');
        setTabId(id);
        if (original.alsoSave) void navigator.storage?.persist?.().catch(() => false);
        const { job, result } = await fetchJob(db, original, id, targetIds, ac.signal, setProgress);
        setFailures(result.failed);
        if (ac.signal.aborted) {
          setStatus(job.alsoSave ? 'Cancelled. Saved chats are available for recovery.' : 'Cancelled. Restart all to fetch the full selection.');
          return;
        }
        const parts = [`${job.completedIds.length} of ${job.total} conversations ${job.alsoSave ? 'saved' : 'fetched'}`];
        if (job.mode !== 'save' && job.completedIds.length) {
          const convs = job.alsoSave ? await savedConversations(db, job) : result.ok.map((x) => x.value);
          const zips = await download(convs, job.format, { split: job.splitMb, signal: ac.signal });
          parts.push(`${zips > 1 ? `${zips} ZIPs` : 'ZIP'} download started (${job.format.toUpperCase()})`);
        }
        if (job.failed.length) parts.push(`${job.failed.length} failed`);
        if (result.stopped) parts.push(result.stopped);
        if (!job.pendingIds.length && !job.failed.length) await db.deleteJob(job.id);
        setStatus(parts.join('. ') + '.');
      });
    } catch (e) {
      setStatus(`Stopped: ${errMsg(e)}`);
    } finally {
      await refreshMeta().catch((e: unknown) => setError(errMsg(e)));
      setPackProgress(null);
      setRunning(false);
      abort.current = null;
    }
  };

  const run = async (mode: 'zip' | 'save') => {
    const picked = list.filter((c) => selected.has(c.id));
    if (!picked.length) return;
    const now = new Date().toISOString();
    const job: BulkJobRecord = {
      id: `job-${Date.now()}`,
      format,
      mode,
      total: picked.length,
      titles: Object.fromEntries(picked.map((c) => [c.id, c.title])),
      syncMarkers: Object.fromEntries(picked.map((c) => [c.id, c.updatedAt])),
      completedIds: [],
      pendingIds: picked.map((c) => c.id),
      failed: [],
      alsoSave: mode === 'save' || alsoSave,
      delayMs: delay,
      splitMb,
      createdAt: now,
      updatedAt: now,
    };
    await executeJob(job, job.pendingIds);
  };

  const exportVault = async () => {
    if (!vault.current) return;
    const convs = (await vault.current.getMany([...vaultSelected])).map((r) => r.conversation);
    if (!convs.length) return;
    try {
      const zips = await download(convs, format);
      setStatus(`${zips > 1 ? `${zips} ZIPs downloaded (split)` : 'ZIP downloaded'} (${convs.length} conversations from the vault).`);
    } catch (e) {
      setPackProgress(null);
      setStatus(`Export failed: ${errMsg(e)}`);
    }
  };

  const exportJobCompleted = async (job: BulkJobRecord) => {
    const db = vault.current;
    if (!db || !job.alsoSave || !job.completedIds.length || writing) return;
    setRunning(true);
    try {
      await withVaultWrite(async () => {
        const convs = await savedConversations(db, job);
        const zips = await download(convs, job.format, { split: job.splitMb });
        if (!job.pendingIds.length && !job.failed.length) await db.deleteJob(job.id);
        setStatus(`${zips} ZIP download(s) started (${convs.length} completed conversations).`);
      });
      await refreshMeta();
    } catch (e) {
      setStatus(`Export failed: ${errMsg(e)}`);
    } finally {
      setPackProgress(null);
      setRunning(false);
    }
  };

  const preview = async (id: string) => {
    const rec = await vault.current?.get(id);
    if (rec) setPreviewDoc({ title: rec.title, html: renderHtml(rec.conversation) });
  };

  const openViewer = (id: string) => {
    const url = new URL(browser.runtime.getURL('viewer.html'));
    url.searchParams.set('vaultId', id);
    url.searchParams.set('format', format === 'notion' ? 'md' : format);
    void browser.tabs.create({ url: url.href }).catch((e: unknown) => setStatus(errMsg(e)));
  };

  const clearUndo = () => {
    window.clearTimeout(undoTimer.current);
    undoBuffer.current = [];
    setUndoCount(0);
  };

  const removeFromVault = async (ids: string[], force = false) => {
    if (!vault.current || !ids.length) return;
    if (!force && ids.length >= 10 && confirmDeleteCount !== ids.length) {
      setConfirmDeleteCount(ids.length);
      return;
    }
    setConfirmDeleteCount(null);
    clearUndo();
    const removed = await vault.current.getMany(ids);
    await vault.current.deleteMany(ids);
    setVaultSelected(new Set());
    await refreshMeta();
    if (removed.length) {
      undoBuffer.current = removed;
      setUndoCount(removed.length);
      undoTimer.current = window.setTimeout(clearUndo, 10_000);
    }
    setStatus(`Deleted ${removed.length || ids.length} from the vault.`);
  };

  const undoDelete = async () => {
    if (!vault.current || !undoBuffer.current.length) return;
    const records = undoBuffer.current;
    clearUndo();
    await vault.current.putMany(records.map((r) => ({ conversation: r.conversation, savedAt: r.savedAt, syncMarker: r.syncMarker })));
    await refreshMeta();
    setStatus(`Restored ${records.length} conversation${records.length === 1 ? '' : 's'}.`);
  };

  const onImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || writing) return;
    setImporting(true);
    setImportParsed(null);
    try {
      const parsed = parseImportFile(file.name, new Uint8Array(await file.arrayBuffer()));
      setImportParsed(parsed);
      setStatus(`Scanned ${file.name}: ${parsed.valid.length} valid, ${parsed.invalid.length} skipped.`);
    } catch (err) {
      setStatus(`Could not read file: ${errMsg(err)}`);
    } finally {
      setImporting(false);
    }
  };

  const commitImport = async () => {
    const db = vault.current;
    if (!db || !importParsed || !importPlan?.toWrite.length || writing) return;
    setImporting(true);
    let committed = 0;
    let remaining = importPlan.toWrite;
    try {
      await withVaultWrite(async () => {
        const plan = planImport(importParsed, await db.list(), importMode);
        remaining = plan.toWrite;
        const now = new Date();
        while (committed < remaining.length) {
          const chunk = remaining.slice(committed, committed + 25);
          await db.putMany(chunk.map((c) => ({ conversation: c.conversation })), now);
          committed += chunk.length;
        }
        setStatus(`Imported ${committed} conversations (${plan.skipped} skipped by policy).`);
        setImportParsed(null);
      });
    } catch (e) {
      const retry = remaining.slice(committed);
      if (committed) setImportParsed({ ...importParsed, valid: retry });
      setStatus(`Import stopped. ${committed} saved, ${retry.length} remaining. Use Import to retry the remaining chats. ${errMsg(e)}`);
    } finally {
      await refreshMeta().catch((e: unknown) => setError(errMsg(e)));
      setImporting(false);
    }
  };

  const clearVault = async () => {
    const db = vault.current;
    if (!db || writing) return;
    if (!confirmClear) return setConfirmClear(true);
    setConfirmClear(false);
    setClearing(true);
    try {
      await withVaultWrite(() => db.clear());
      clearUndo();
      setSelected(new Set());
      setVaultSelected(new Set());
      setConfirmDeleteCount(null);
      setPreviewDoc(null);
      setImportParsed(null);
      setJobs([]);
      setFailures([]);
      setProgress(null);
      setPackProgress(null);
      setError('');
      setStatus('Vault cleared.');
      await refreshMeta().catch((e: unknown) => setError(errMsg(e)));
    } catch (e) {
      setStatus(`Could not clear vault: ${errMsg(e)}`);
    } finally {
      setClearing(false);
    }
  };

  const packPct = packProgress && packProgress.total ? Math.round((packProgress.done / packProgress.total) * 100) : 0;

  return (
    <main className="page">
      <header>
        <h1>Claude Vault</h1>
        <p className="muted">Everything stays on this device. Bulk export reads your own conversations from claude.ai, one at a time, with a pause between requests.</p>
        <VaultTabs value={tab} count={meta.length} onChange={setTab} />
      </header>

      {!writing && (
        <VaultJobsBanner
          jobs={jobs}
          onResume={(job) => void executeJob(job, job.pendingIds)}
          onRetryFailed={(job) => void executeJob(job, job.failed.map((x) => x.id))}
          onExportCompleted={(job) => void exportJobCompleted(job)}
          onDismiss={(job) => void vault.current?.deleteJob(job.id).then(refreshMeta)}
        />
      )}

      <LiveTab
        hidden={tab !== 'live'}
        tabId={tabId}
        list={list}
        shown={shown}
        changed={changed}
        models={models}
        saved={saved}
        filters={filters}
        selected={selected}
        format={format}
        splitMb={splitMb}
        delay={delay}
        alsoSave={alsoSave}
        loadingList={loadingList}
        running={running}
        vaultReady={vaultReady && !importing && !clearing}
        error={error}
        progress={progress}
        packProgress={packProgress}
        status={status}
        failures={failures}
        onLoadList={() => void loadList()}
        onFiltersChange={setFilters}
        onSelectChange={setSelected}
        onToggle={(id) => setSelected((cur) => flip(cur, id))}
        onFormatChange={setFormat}
        onSplitChange={setSplitMb}
        onDelayChange={setDelay}
        onAlsoSaveChange={setAlsoSave}
        onRun={(mode) => void run(mode)}
        onCancel={() => abort.current?.abort()}
      />

      <section id="panel-vault" role="tabpanel" aria-labelledby="tab-vault" hidden={tab !== 'vault'} tabIndex={0}>
        <div className="bar">
          <input className="grow" type="search" aria-label="Search the vault" placeholder='Search: words, "exact phrase", model:opus, from:me, after:2026-01-01, has:code' value={query} onChange={(e) => { setHitLimit(PAGE_SIZE); setQuery(e.target.value); }} />
          <select aria-label="Sort vault" value={vaultSort} onChange={(e) => { setHitLimit(PAGE_SIZE); setVaultSort(e.target.value as VaultSort); }}>
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="title">Title</option>
            <option value="messages">Most messages</option>
          </select>
          <select aria-label="Filter vault by model" value={vaultModel} onChange={(e) => { setHitLimit(PAGE_SIZE); setVaultModel(e.target.value); }}>
            <option value="">All models</option>
            {vaultModels.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <button disabled={!vaultReady || writing} onClick={() => fileInput.current?.click()}>Import JSON / ZIP</button>
          <input ref={fileInput} type="file" accept=".json,.zip" aria-label="Import JSON or ZIP file" hidden disabled={writing} onChange={(e) => void onImportFile(e)} />
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        {importParsed && importPlan && (
          <ImportPreview
            parsed={importParsed}
            plan={importPlan}
            mode={importMode}
            importing={writing}
            onModeChange={setImportMode}
            onCommit={() => void commitImport()}
            onCancel={() => setImportParsed(null)}
          />
        )}
        <p className="muted">{meta.length} saved · {hitTotal} match{hitTotal === 1 ? '' : 'es'}{hits.length < hitTotal ? ` (showing ${hits.length})` : ''}{usage ? ` · ${usage}` : ''}</p>
        {vaultReady && <VaultResults hits={hits} selected={vaultSelected} canDelete={vaultReady && !writing}
          onSelect={(id) => setVaultSelected((current) => flip(current, id))}
          onPreview={(id) => void preview(id)} onOpen={openViewer}
          onDelete={(id) => void removeFromVault([id], true)}
          emptyMessage={meta.length ? 'No conversations match this view.' : 'Your vault is empty. Import a backup or save conversations from the Claude.ai tab.'}
          remaining={hasMore ? hitTotal - hits.length : 0} onMore={() => setHitLimit((count) => count + PAGE_SIZE)} />}
        <fieldset className="export">
          <legend>With the {vaultSelected.size} selected</legend>
          <label>Format <select aria-label="Vault export format" value={format} onChange={(e) => setFormat(e.target.value as PackageFormat)}>{PACKAGE_FORMATS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
          <div className="bar">
            <button className="primary" disabled={!vaultSelected.size || !vaultReady || writing} onClick={() => void exportVault()}>Export selected as ZIP</button>
            <button disabled={!hits.length} onClick={() => setVaultSelected(new Set(hits.map((h) => h.id)))}>Select shown results</button>
            <button disabled={!vaultSelected.size || !vaultReady || writing} onClick={() => void removeFromVault([...vaultSelected])}>{confirmDeleteCount === vaultSelected.size && vaultSelected.size >= 10 ? `Click again to delete ${vaultSelected.size}` : 'Delete selected'}</button>
            <button disabled={(!meta.length && !jobs.length) || !vaultReady || writing} onClick={() => void clearVault()}>{confirmClear ? 'Click again to erase everything' : 'Clear vault'}</button>
          </div>
        </fieldset>
        {packProgress && (
          <div className="progress">
            <div className="meter" role="progressbar" aria-label="Packaging progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={packPct}><div style={{ width: `${packPct}%` }} /></div>
            <p className="muted">{packProgress.phase === 'zipping' ? 'Compressing ZIP…' : `Rendering ${packProgress.done} of ${packProgress.total}…`}</p>
          </div>
        )}
        <p role="status" aria-live="polite">
          {status}{' '}
          {undoCount > 0 && <button disabled={writing} type="button" onClick={() => void undoDelete()}>Undo ({undoCount})</button>}
        </p>
        {previewDoc && (
          <section aria-label="Preview" className="preview">
            <div className="bar"><strong>Preview: {previewDoc.title}</strong><button onClick={() => setPreviewDoc(null)}>Close preview</button></div>
            {/* Fully sandboxed: the page gets no scripts and no access to the extension, even though its content came from a conversation. */}
            <iframe title="Conversation preview" sandbox="" srcDoc={previewDoc.html} />
          </section>
        )}
      </section>
      <p className="muted credit"><span className="spark-dot" aria-hidden="true" />Made by Ayan Bhatia</p>
    </main>
  );
}
