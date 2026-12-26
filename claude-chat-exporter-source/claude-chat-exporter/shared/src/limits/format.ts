// Articulated by Ayan Bhatia

/** "2d 4h", "1h 05m", "12m", "less than a minute". */
export function formatDuration(ms: number): string {
  if (ms < 60_000) return 'less than a minute';
  const totalMin = Math.floor(ms / 60_000);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m`;
}
