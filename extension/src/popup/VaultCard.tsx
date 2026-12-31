// Articulated by Ayan Bhatia

import { CheckIcon } from './PopupControls';

export type VaultSaveState = 'saving' | 'new' | 'copy' | 'update' | 'saved';

export function VaultCard({ count, showSave, saveState, onSave, onOpen }: {
  count: number;
  showSave: boolean;
  saveState: VaultSaveState;
  onSave: () => void;
  onOpen: () => void;
}) {
  return (
    <section className="card vault-link" aria-label="Local vault">
      <div>
        <h2>Local vault</h2>
        <p className="muted small">
          {count > 0
            ? `${count} saved chat${count === 1 ? '' : 's'} · Search & bulk ZIP exports.`
            : 'Search saved chats and manage bulk exports.'}
        </p>
      </div>
      <div className="vault-actions">
        {showSave && (
          <button
            type="button"
            className={`secondary${saveState === 'saved' ? ' is-saved' : ''}`}
            disabled={saveState === 'saving'}
            aria-label={
              saveState === 'copy' ? 'Save partial copy to Local vault'
                : saveState === 'update' ? 'Update chat in Local vault'
                : saveState === 'saved' ? 'Saved in Local vault (click to re-save)'
                  : 'Save chat to Local vault'
            }
            title={
              saveState === 'copy' ? 'Save separately and keep any existing version'
                : saveState === 'update' ? 'Conversation changed since last save — click to update in Local vault'
                : saveState === 'saved' ? 'Already saved in Local vault — click to re-save'
                  : 'Save this conversation to Local vault for offline search and export'
            }
            onClick={onSave}
          >
            {saveState === 'saving' ? 'Saving…'
              : saveState === 'copy' ? 'Save copy'
              : saveState === 'update' ? 'Update'
                : saveState === 'saved' ? <><CheckIcon size={12} /> Saved</>
                  : 'Save chat'}
          </button>
        )}
        <button className="secondary" onClick={onOpen}>
          Open Vault <span aria-hidden="true">↗</span>
        </button>
      </div>
    </section>
  );
}
