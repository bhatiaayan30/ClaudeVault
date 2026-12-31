// Articulated by Ayan Bhatia

import type { ImportConflictMode, ImportParseResult, ImportPlan } from '@claude-vault/shared/vault';

export function ImportPreview({ parsed, plan, mode, importing, onModeChange, onCommit, onCancel }: {
  parsed: ImportParseResult;
  plan: ImportPlan;
  mode: ImportConflictMode;
  importing: boolean;
  onModeChange: (mode: ImportConflictMode) => void;
  onCommit: () => void;
  onCancel: () => void;
}) {
  return (
    <fieldset className="export" aria-label="Import preview">
      <legend>Import preview ({parsed.sourceKind})</legend>
      <p className="muted">
        {plan.counts.new} new · {plan.counts.newer} newer · {plan.counts.olderOrSame} older/same · {plan.skipped} skipped by policy · {parsed.duplicates ?? 0} duplicates · {plan.counts.invalid} invalid
      </p>
      <label>If already saved
        <select aria-label="Import conflict mode" disabled={importing} value={mode} onChange={(e) => onModeChange(e.target.value as ImportConflictMode)}>
          <option value="newer">Keep newer</option>
          <option value="skip">Skip existing</option>
          <option value="overwrite">Overwrite all</option>
        </select>
      </label>
      <div className="bar">
        <button className="primary" disabled={!plan.toWrite.length || importing} onClick={onCommit}>
          {importing ? 'Importing…' : `Import ${plan.toWrite.length} conversation${plan.toWrite.length === 1 ? '' : 's'}`}
        </button>
        <button disabled={importing} onClick={onCancel}>Cancel import</button>
      </div>
      {parsed.invalid.length > 0 && (
        <details><summary>{parsed.invalid.length} invalid entries</summary><ul>{parsed.invalid.slice(0, 20).map((x, i) => <li key={`${i}-${x.ref}`}><strong>{x.ref}</strong>: {x.reason}</li>)}</ul></details>
      )}
    </fieldset>
  );
}
