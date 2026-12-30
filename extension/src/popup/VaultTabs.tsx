export type VaultTab = 'live' | 'vault';

const TABS: Array<{ id: VaultTab; label: string }> = [
  { id: 'live', label: 'Claude.ai' },
  { id: 'vault', label: 'Vault' },
];

export function VaultTabs({ value, count, onChange }: {
  value: VaultTab; count: number; onChange: (tab: VaultTab) => void;
}) {
  return <div role="tablist" aria-label="Sections" className="tabs" onKeyDown={(event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1 : value === 'live' ? 1 : 0;
    onChange(TABS[next].id);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }}>
    {TABS.map((tab) => <button key={tab.id} type="button" role="tab" id={'tab-' + tab.id}
      aria-controls={'panel-' + tab.id} aria-selected={value === tab.id} tabIndex={value === tab.id ? 0 : -1}
      onClick={() => onChange(tab.id)}>
      {tab.label}{tab.id === 'vault' && <span className="tab-count">{count}</span>}
    </button>)}
  </div>;
}
