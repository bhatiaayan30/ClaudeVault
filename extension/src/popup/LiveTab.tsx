// Articulated by Ayan Bhatia

import { PACKAGE_FORMATS, type ConversationSummary, type PackageFormat } from '@claude-vault/shared';
import type { BulkProgress, PackageProgress } from '@claude-vault/shared/bulk';
import { needsSync, type VaultMeta } from '@claude-vault/shared/vault';

const DELAYS = [300, 600, 1000, 2000];
const SPLITS = [25, 100, 250];
const day = (iso?: string): string => (iso ? iso.slice(0, 10) : '');

export interface LiveFilters {
  q: string;
  model: string;
  after: string;
  before: string;
}

export function LiveTab({
  hidden,
  tabId,
  list,
  shown,
  changed,
  models,
  saved,
  filters,
  selected,
  format,
  splitMb,
  delay,
  alsoSave,
  loadingList,
  running,
  vaultReady,
  error,
  progress,
  packProgress,
  status,
  failures,
  onLoadList,
  onFiltersChange,
  onSelectChange,
  onToggle,
  onFormatChange,
  onSplitChange,
  onDelayChange,
  onAlsoSaveChange,
  onRun,
  onCancel,
}: {
  hidden: boolean;
  tabId: number | null;
  list: ConversationSummary[];
  shown: ConversationSummary[];
  changed: ConversationSummary[];
  models: string[];
  saved: Map<string, VaultMeta>;
  filters: LiveFilters;
  selected: Set<string>;
  format: PackageFormat;
  splitMb: number;
  delay: number;
  alsoSave: boolean;
  loadingList: boolean;
  running: boolean;
  vaultReady: boolean;
  error: string;
  progress: BulkProgress | null;
  packProgress: PackageProgress | null;
  status: string;
  failures: Array<{ id: string; title: string; error: string }>;
  onLoadList: () => void;
  onFiltersChange: (next: LiveFilters) => void;
  onSelectChange: (next: Set<string>) => void;
  onToggle: (id: string) => void;
  onFormatChange: (fmt: PackageFormat) => void;
  onSplitChange: (mb: number) => void;
  onDelayChange: (ms: number) => void;
  onAlsoSaveChange: (checked: boolean) => void;
  onRun: (mode: 'zip' | 'save') => void;
  onCancel: () => void;
}) {
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const packPct = packProgress && packProgress.total ? Math.round((packProgress.done / packProgress.total) * 100) : 0;

  return (
    <section id="panel-live" role="tabpanel" aria-labelledby="tab-live" hidden={hidden} tabIndex={0}>
      <div className="bar">
        <button className="primary" onClick={onLoadList} disabled={loadingList || running}>{loadingList ? 'Loading…' : list.length ? 'Reload conversations' : 'Load conversations'}</button>
        {tabId === null && <span className="muted">No claude.ai tab found yet. Open one, then load.</span>}
        {list.length > 0 && <span className="muted">{list.length} conversations · {shown.length} shown · {selected.size} selected</span>}
      </div>
      {error && <p role="alert" className="error">{error}</p>}

      {list.length > 0 && (
        <>
          <div className="filters">
            <label>Title <input aria-label="Filter by title" value={filters.q} onChange={(e) => onFiltersChange({ ...filters, q: e.target.value })} placeholder="contains…" /></label>
            <label>Model <select aria-label="Filter by model" value={filters.model} onChange={(e) => onFiltersChange({ ...filters, model: e.target.value })}><option value="">All</option>{models.map((m) => <option key={m}>{m}</option>)}</select></label>
            <label>Updated after <input type="date" aria-label="Updated after" value={filters.after} onChange={(e) => onFiltersChange({ ...filters, after: e.target.value })} /></label>
            <label>before <input type="date" aria-label="Updated before" value={filters.before} onChange={(e) => onFiltersChange({ ...filters, before: e.target.value })} /></label>
          </div>
          <div className="bar">
            <button onClick={() => onSelectChange(new Set(shown.map((c) => c.id)))}>Select all shown</button>
            <button onClick={() => onSelectChange(new Set(changed.map((c) => c.id)))} title="Not in the vault yet, or changed since you saved it">Select new &amp; changed ({changed.length})</button>
            <button onClick={() => onSelectChange(new Set())}>Clear selection</button>
          </div>
          <div className="tablewrap">
            <table>
              <caption className="sr">Conversations on claude.ai</caption>
              <thead><tr><th scope="col" className="col-tight">Select</th><th scope="col">Title</th><th scope="col">Model</th><th scope="col" className="col-tight">Updated</th><th scope="col" className="col-tight">Vault</th></tr></thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id}>
                    <td className="col-tight"><input type="checkbox" aria-label={`Select ${c.title}`} checked={selected.has(c.id)} onChange={() => onToggle(c.id)} /></td>
                    <td>{c.title}</td><td>{c.model ?? ''}</td><td className="col-tight">{day(c.updatedAt)}</td>
                    <td className="col-tight">{saved.has(c.id) ? (needsSync(c.updatedAt, saved.get(c.id)) ? 'Changed' : 'Saved') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <fieldset className="export">
            <legend>Export the {selected.size} selected</legend>
            <label>Format <select aria-label="Export format" value={format} onChange={(e) => onFormatChange(e.target.value as PackageFormat)}>{PACKAGE_FORMATS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
            <span className="muted">{PACKAGE_FORMATS.find((x) => x.id === format)!.hint}</span>
            <label>Split ZIPs larger than <select aria-label="Split ZIPs larger than" value={splitMb} onChange={(e) => onSplitChange(Number(e.target.value))}>{SPLITS.map((m) => <option key={m} value={m}>{m} MB</option>)}</select></label>
            <label>Pause between requests <select aria-label="Pause between requests" value={delay} onChange={(e) => onDelayChange(Number(e.target.value))}>{DELAYS.map((d) => <option key={d} value={d}>{d / 1000} s</option>)}</select></label>
            <label className="check"><input type="checkbox" checked={alsoSave} onChange={(e) => onAlsoSaveChange(e.target.checked)} /> Also save to the vault</label>
            <div className="bar">
              <button className="primary" disabled={!selected.size || running || !vaultReady} onClick={() => onRun('zip')}>Export selected as ZIP</button>
              <button disabled={!selected.size || running || !vaultReady} onClick={() => onRun('save')}>Save selected to vault</button>
              {running && <button onClick={onCancel}>Cancel</button>}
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
      {packProgress && (
        <div className="progress">
          <div className="meter" role="progressbar" aria-label="Packaging progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={packPct}><div style={{ width: `${packPct}%` }} /></div>
          <p className="muted">{packProgress.phase === 'zipping' ? 'Compressing ZIP…' : `Rendering ${packProgress.done} of ${packProgress.total}…`}</p>
        </div>
      )}
      <p role="status" aria-live="polite">{status}</p>
      {failures.length > 0 && (
        <details open><summary>{failures.length} could not be fetched</summary><ul>{failures.map((x) => <li key={x.id}><strong>{x.title}</strong>: {x.error}</li>)}</ul></details>
      )}
    </section>
  );
}
