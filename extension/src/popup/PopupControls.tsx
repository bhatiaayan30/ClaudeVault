import { useRef, type ReactNode, type Ref } from 'react';
import { EXPORTERS, type Diagnostics, type ExportFormat } from '@claude-vault/shared';
import type { Settings } from '../lib/protocol';

export type UpdateSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => void;

export function Icon({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>;
}

export const DownloadIcon = ({ size = 16 }: { size?: number }) => <Icon size={size}><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></Icon>;
export const CheckIcon = ({ size = 12 }: { size?: number }) => <Icon size={size}><path d="M5 13l4 4L19 7" /></Icon>;
export const OpenIcon = () => <Icon><path d="M13 5h6v6m0-6-9 9M10 5H5v14h14v-5" /></Icon>;
export const RefreshIcon = () => <Icon><path d="M20 7v5h-5M4 17v-5h5M5.5 9a7 7 0 0 1 12-2l2.5 5M4 12l2.5 5a7 7 0 0 0 12-2" /></Icon>;
export const SettingsIcon = () => <Icon><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" /><path d="m9.5 3-.6 2.3-2 .9-2.1-.9-2.4 4.1 1.8 1.5v2.2l-1.8 1.5 2.4 4.1 2.1-.9 2 .9.6 2.3h5l.6-2.3 2-.9 2.1.9 2.4-4.1-1.8-1.5v-2.2l1.8-1.5-2.4-4.1-2.1.9-2-.9-.6-2.3Z" /></Icon>;

export function FormatPicker({ value, onChange }: { value: ExportFormat; onChange: (value: ExportFormat) => void }) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const formats = EXPORTERS.filter((format) => format.implemented);
  return <div role="radiogroup" aria-label="Export format" className="format-grid" onKeyDown={(event) => {
    const index = formats.findIndex((format) => format.id === value);
    const moves: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(event.key in moves) && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? formats.length - 1 : (index + moves[event.key] + formats.length) % formats.length;
    onChange(formats[next].id);
    buttons.current[next]?.focus();
  }}>
    {formats.map((format, index) => <button key={format.id} ref={(element) => { buttons.current[index] = element; }} type="button"
      role="radio" className="format" aria-checked={value === format.id} tabIndex={value === format.id ? 0 : -1}
      title={format.description}
      onClick={() => onChange(format.id)}>{format.label}</button>)}
  </div>;
}

const TOKEN_PRESETS = [
  { label: 'Full', value: null }, { label: '8k', value: 8_000 }, { label: '16k', value: 16_000 },
  { label: '32k', value: 32_000 }, { label: '64k', value: 64_000 }, { label: '128k', value: 128_000 },
];

export function ContextOptions({ settings, update, tokens, omitted, onPreview, onCopy, disabled }: {
  settings: Settings; update: UpdateSetting; tokens: string; omitted: number;
  onPreview: () => void; onCopy: () => void; disabled: boolean;
}) {
  return <div className="context-panel" aria-label="Context export options">
    <div className="section-heading">
      <strong>Context budget</strong>
      <span className="small muted">~{tokens} tokens</span>
    </div>
    <div className="pill-row" role="group" aria-label="Token budget">
      {TOKEN_PRESETS.map((preset) => <button key={preset.label} type="button" className="mini-chip"
        aria-pressed={settings.contextMaxTokens === preset.value} onClick={() => update('contextMaxTokens', preset.value)}>{preset.label}</button>)}
    </div>
    <p className="small muted">{omitted ? omitted + ' earlier messages omitted' : 'Full conversation included'}</p>
    <label className="check-inline"><input type="checkbox" checked={settings.handoff}
      onChange={(event) => update('handoff', event.target.checked)} /> Include handoff instructions</label>
    <div className="actions">
      <button type="button" className="secondary" onClick={onPreview} disabled={disabled}>Preview context</button>
      <button type="button" className="secondary" onClick={onCopy} disabled={disabled}>Copy context</button>
    </div>
  </div>;
}

function Toggle({ title, description, checked, onChange }: {
  title: string; description: string; checked: boolean; onChange: (value: boolean) => void;
}) {
  return <label className="setting-row">
    <span><strong>{title}</strong><small>{description}</small></span>
    <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
  </label>;
}

const FILENAME_TOKENS = ['{date}', '{time}', '{title}', '{model}', '{id}', '{messages}'];

export function SettingsPanel({ settings, update, onReset, filename, panelRef }: {
  settings: Settings; update: UpdateSetting; onReset: () => void; filename: string; panelRef: Ref<HTMLDetailsElement>;
}) {
  return <details ref={panelRef} id="popup-settings" className="card disclosure settings">
    <summary>Settings <span className="summary-meta">Preferences</span></summary>
    <div className="settings-content">
      <div className="select-row"><label htmlFor="default-format">Default format</label>
        <select id="default-format" value={settings.defaultFormat} onChange={(event) => update('defaultFormat', event.target.value as ExportFormat)}>
          {EXPORTERS.map((format) => <option value={format.id} key={format.id}>{format.label}</option>)}
        </select></div>
      <div className="select-row"><label htmlFor="theme">Appearance</label>
        <select id="theme" value={settings.theme} onChange={(event) => update('theme', event.target.value as Settings['theme'])}>
          <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
        </select></div>
      <div className="template-block">
        <label htmlFor="filename-template"><strong>Filename template</strong></label>
        <input id="filename-template" className="text-input" value={settings.filenameTemplate}
          onChange={(event) => update('filenameTemplate', event.target.value)} />
        <div className="pill-row">
          {FILENAME_TOKENS.map((token) => <button key={token} type="button" className="mini-chip"
            onClick={() => update('filenameTemplate', settings.filenameTemplate + '_' + token)}>{token}</button>)}
        </div>
        <small className="muted">Preview <code>{filename}</code></small>
      </div>
      <Toggle title="Usage tracking" description="Fetch and record account usage for the five-hour and weekly indicators." checked={settings.limitTracking} onChange={(value) => update('limitTracking', value)} />
      <Toggle title="Cache timer" description="Remember the latest send time per chat, even when usage tracking is off." checked={settings.cacheTimer} onChange={(value) => update('cacheTimer', value)} />
      {settings.cacheTimer && <div className="select-row"><label htmlFor="cache-window">Estimated cache window</label>
        <select id="cache-window" value={settings.cacheWindowMinutes} onChange={(event) => update('cacheWindowMinutes', event.target.value === '60' ? 60 : 5)}>
          <option value={5}>5 minutes</option><option value={60}>1 hour</option>
        </select></div>}
      <Toggle title="Quick export button" description="Show Export MD on Claude pages." checked={settings.floatingButton} onChange={(value) => update('floatingButton', value)} />
      <Toggle title="Context instructions" description="Include handoff instructions in context exports." checked={settings.handoff} onChange={(value) => update('handoff', value)} />
      <Toggle title="Include thinking" description="Include available thinking in exported chats." checked={settings.includeThinking} onChange={(value) => update('includeThinking', value)} />
      <Toggle title="Include images and files" description="Include available files in supported exports." checked={settings.includeAttachments} onChange={(value) => update('includeAttachments', value)} />
      <button className="secondary" onClick={onReset}>Restore defaults</button>
    </div>
  </details>;
}

export function DiagnosticsPanel({ diagnostics: diag, onCopy, onStructure }: {
  diagnostics: Diagnostics; onCopy: () => void; onStructure: () => void;
}) {
  return <details className="card disclosure" open={diag.warnings.length > 0 || undefined}>
    <summary>Diagnostics <span className="summary-meta">{diag.warnings.length ? diag.warnings.length + ' warnings' : 'Details'}</span></summary>
    <dl><dt>Source</dt><dd>{diag.source === 'api' ? 'Claude API (full history)' : diag.source === 'dom-fallback' ? 'Page (API failed)' : 'Page'}</dd>
      <dt>Reader</dt><dd>{diag.parserId ?? 'none'}{diag.parserVersion ? ' @ ' + diag.parserVersion : ''}</dd>
      <dt>Messages</dt><dd>{diag.userCount} yours, {diag.assistantCount} Claude</dd></dl>
    {diag.warnings.length > 0 && <ul className="warnings">{diag.warnings.map((warning, index) => <li key={index + '-' + warning}>{warning}</li>)}</ul>}
    <div className="actions">
      <button className="secondary" onClick={onCopy}>Copy diagnostics</button>
      <button className="secondary" onClick={onStructure}>Copy structure</button>
    </div>
  </details>;
}
