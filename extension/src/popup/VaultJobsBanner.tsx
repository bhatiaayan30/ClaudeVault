// Articulated by Ayan Bhatia

import { PACKAGE_FORMATS } from '@claude-vault/shared';
import type { BulkJobRecord } from '@claude-vault/shared/vault';

export function VaultJobsBanner({ jobs, onResume, onRetryFailed, onExportCompleted, onDismiss }: {
  jobs: BulkJobRecord[];
  onResume: (job: BulkJobRecord) => void;
  onRetryFailed: (job: BulkJobRecord) => void;
  onExportCompleted: (job: BulkJobRecord) => void;
  onDismiss: (job: BulkJobRecord) => void;
}) {
  if (!jobs.length) return null;
  return (
    <section className="export" aria-label="Resumable exports">
      <strong>Unfinished bulk export{jobs.length > 1 ? 's' : ''}</strong>
      {jobs.map((job) => (
        <div key={job.id} className="bar">
          <span className="muted">
            {PACKAGE_FORMATS.find((x) => x.id === job.format)?.label ?? job.format}{' · '}
            {job.alsoSave ? `${job.completedIds.length}/${job.total} saved` : 'Chats were not saved. Restart fetches the full selection.'}
            {job.alsoSave && job.pendingIds.length > 0 && ` · ${job.pendingIds.length} remaining`}
            {job.failed.length > 0 && ` · ${job.failed.length} failed`}
          </span>
          {!job.alsoSave && <button className="primary" onClick={() => onResume(job)}>Restart all ({job.total})</button>}
          {job.alsoSave && job.pendingIds.length > 0 && (
            <button className="primary" onClick={() => onResume(job)}>
              Resume ({job.pendingIds.length})
            </button>
          )}
          {job.alsoSave && job.failed.length > 0 && (
            <button onClick={() => onRetryFailed(job)}>
              Retry failed ({job.failed.length})
            </button>
          )}
          {job.alsoSave && job.completedIds.length > 0 && (
            <button onClick={() => onExportCompleted(job)}>Export completed</button>
          )}
          <button onClick={() => onDismiss(job)}>Dismiss</button>
        </div>
      ))}
    </section>
  );
}
