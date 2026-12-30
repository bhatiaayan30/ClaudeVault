import { useEffect, useState } from 'react';
import { cacheRemaining, formatCacheTime } from '../lib/cacheTimer';

export function CacheTimer({ lastSent, minutes }: { lastSent?: number; minutes: 5 | 60 }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (lastSent === undefined) return;
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [lastSent]);

  const remaining = cacheRemaining(lastSent, minutes, now);
  const percent = remaining === null ? 0 : remaining / (minutes * 60_000) * 100;
  return <div className="cache-timer" aria-label="Estimated cache window">
    <div className="gauge-head">
      <span className="gauge-label">Cache timer</span>
      <span className="cache-time">{remaining === null ? 'No activity' : remaining === 0 ? 'Window elapsed' : formatCacheTime(remaining)}</span>
    </div>
    <div className="bar" aria-hidden="true"><div className="cache-fill" style={{ width: `${percent}%` }} /></div>
    <span className="small muted">Estimated {minutes}-minute window since the last observed send. Actual expiry may differ.</span>
  </div>;
}
