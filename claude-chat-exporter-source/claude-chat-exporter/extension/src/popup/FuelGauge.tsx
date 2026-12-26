// Articulated by Ayan Bhatia

import { formatDuration, type LimitWindowId, type WindowSnapshot } from '@cce/shared';

const LABEL: Record<LimitWindowId, string> = { '5h': '5-Hour Limit', '7d': 'Weekly Limit' };

function sourceNote(s: WindowSnapshot): string {
  if (s.state === 'nodata') return 'Send a message in Claude, or press Refresh.';
  if (s.state === 'idle') return 'Window has reset. A new one starts with your next message.';
  if (s.state === 'estimate') return `Estimate only: ${s.messages} message${s.messages === 1 ? '' : 's'} sent from this browser.`;
  const age = s.ageMs === null ? '' : s.ageMs < 90_000 ? 'just now' : `${formatDuration(s.ageMs)} ago`;
  const from = s.source === 'dom-banner' ? 'a Claude banner' : s.source === 'http-429' ? 'a Claude limit error' : 'Claude';
  return `From ${from}${age ? `, updated ${age}` : ''}.`;
}

function Row({ id, s }: { id: LimitWindowId; s: WindowSnapshot }) {
  const pct = s.percent;
  const tone = s.status === 'exceeded' || (pct ?? 0) >= 100 ? 'danger' : s.status === 'warning' || (pct ?? 0) >= 80 ? 'warn' : 'ok';
  const value = pct !== null ? `${pct}% used` : s.state === 'nodata' ? 'No data yet' : 'Usage unknown';
  const resets = s.resetsInMs !== null ? `Resets in ${formatDuration(Math.max(s.resetsInMs, 0))}${s.state === 'estimate' ? ' (est.)' : ''}` : '';
  return (
    <div className="gauge-row">
      <div className="gauge-head">
        <span className="gauge-label">{LABEL[id]}</span>
        <span className="gauge-value">
          {value}
          {tone === 'danger' && pct !== null ? ' · limit reached' : ''}
        </span>
      </div>
      <div
        className="bar"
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
        <span>{resets}</span>
        <span className="muted">{sourceNote(s)}</span>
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
          <Row id="5h" s={props.windows['5h']} />
          <Row id="7d" s={props.windows['7d']} />
        </>
      ) : (
        <p className="muted">Usage tracking is off. Turn it on under Settings.</p>
      )}
    </section>
  );
}
