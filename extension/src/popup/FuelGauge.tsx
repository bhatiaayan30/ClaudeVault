// Articulated by Ayan Bhatia

import { formatDuration, type LimitWindowId, type WindowSnapshot } from '@claude-vault/shared';

const LABEL: Record<LimitWindowId, string> = { '5h': '5-Hour Limit', '7d': 'Weekly Limit' };

function sourceNote(s: WindowSnapshot): string {
  if (s.state === 'nodata') return 'No account percentage available yet.';
  if (s.state === 'idle') return 'Previous reading expired. Refresh for current usage.';
  if (s.state === 'estimate') return s.window === '7d'
    ? 'Messages observed in this browser over the last 7 days.'
    : 'Messages observed in this browser during the estimated 5-hour session.';
  const age = s.ageMs === null ? '' : s.ageMs < 90_000 ? 'just now' : `${formatDuration(s.ageMs)} ago`;
  return age ? `Updated ${age}.` : 'Latest reading.';
}

function Row({ id, s }: { id: LimitWindowId; s: WindowSnapshot }) {
  const pct = s.percent;
  const tone = s.status === 'exceeded' || (pct ?? 0) >= 100 ? 'danger' : s.status === 'warning' || (pct ?? 0) >= 80 ? 'warn' : 'ok';
  const value = pct !== null ? `${pct}%` : s.state === 'estimate'
    ? `${s.messages} local message${s.messages === 1 ? '' : 's'}`
    : 'Unavailable';
  const resets = s.resetsInMs !== null ? `Resets in ${formatDuration(Math.max(s.resetsInMs, 0))}${s.state === 'estimate' ? ' (est.)' : ''}` : '';
  return (
    <div className="gauge-row">
      <div className="gauge-head">
        <span className="gauge-label">{LABEL[id]}</span>
        <span className={`gauge-value${tone === 'danger' && pct !== null ? ' danger' : ''}`}>
          {value}
          {tone === 'danger' && pct !== null ? ' · limit reached' : ''}
        </span>
      </div>
      <div className="gauge-body">
        <div
          className={`bar${pct === null ? ' inactive' : ''}`}
          role="progressbar"
          aria-label={`${LABEL[id]} used`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct ?? undefined}
          aria-valuetext={`${value}${resets ? `, ${resets}` : ''}`}
        >
          <div className={`fill ${tone}`} style={{ width: `${pct ?? 0}%` }} />
        </div>
        <div className="gauge-sub">
          <span className="gauge-reset">{resets || '\u00a0'}</span>
          <span className="muted gauge-note">{sourceNote(s)}</span>
        </div>
      </div>
    </div>
  );
}

export function FuelGauge(props: { windows: Record<LimitWindowId, WindowSnapshot>; enabled: boolean; refreshing: boolean; onRefresh: () => void; canRefresh: boolean }) {
  return (
    <section className="gauge" aria-label="Usage limits">
      <div className="head">
        <h2>Usage limits</h2>
        <button className="link" onClick={props.onRefresh} disabled={!props.canRefresh || props.refreshing || !props.enabled} title={props.canRefresh ? 'Read your current usage from claude.ai' : 'Open claude.ai to refresh'}>
          {props.refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {props.enabled ? (
        <>
          <div className="gauge-windows">
            <Row id="5h" s={props.windows['5h']} />
            <Row id="7d" s={props.windows['7d']} />
          </div>
        </>
      ) : (
        <p className="muted">Usage tracking is off. Turn it on under Settings.</p>
      )}
    </section>
  );
}
