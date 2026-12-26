// Articulated by Ayan Bhatia

import type { WindowReading } from './types';

/**
 * Best-effort fallback: recognise the English banners/modals claude.ai shows near or at a limit.
 * Wording changes without notice, so this only supplements the network signals.
 */
const EXCEEDED = [
  /\b(?:you(?:'|’)?ve|you have|you(?:'|’)?re)\s+(?:reached|hit|exceeded)\b[^.\n]{0,60}\blimit\b/i,
  /\b(?:usage|message|session|weekly)\s+limit\s+reached\b/i,
  /\bout of (?:free )?messages\b/i,
];
const WARNING = [
  /\b(?:approaching|nearing|close to)\b[^.\n]{0,40}\blimit\b/i,
  /\b\d+\s+messages?\s+(?:remaining|left)\b/i,
];
const WEEKLY = /\bweek(?:ly)?\b|\b7[- ]?day\b/i;
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function parseClock(hour: string, minute: string | undefined, meridiem: string | undefined): { h: number; min: number } | null {
  let h = Number(hour);
  const min = minute ? Number(minute) : 0;
  const ap = meridiem?.toLowerCase().replace(/\./g, '');
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h > 23 || min > 59 ? null : { h, min };
}

/** "resets in 2 hours 15 minutes" / "resets at 3:00 PM" / "resets Friday 9:00 AM" -> epoch ms. */
export function parseResetTime(text: string, now: Date): number | undefined {
  const rel = /\b(?:resets?|try again|available again)\s+in\s+(?:(\d+)\s*(?:days?|d)\b[\s,and]*)?(?:(\d+)\s*(?:hours?|hrs?|h)\b[\s,and]*)?(?:(\d+)\s*(?:minutes?|mins?|m)\b)?/i.exec(text);
  if (rel && (rel[1] || rel[2] || rel[3])) {
    const ms = (Number(rel[1] ?? 0) * 86400 + Number(rel[2] ?? 0) * 3600 + Number(rel[3] ?? 0) * 60) * 1000;
    if (ms > 0) return now.getTime() + ms;
  }
  const at = /\b(?:resets?|until|try again)\s+(?:at\s+|on\s+)?(?:(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m\.?)?/i.exec(text);
  if (at) {
    const clock = parseClock(at[2], at[3], at[4]);
    if (!clock) return undefined;
    const d = new Date(now);
    d.setHours(clock.h, clock.min, 0, 0);
    if (at[1]) {
      const target = WEEKDAYS.indexOf(at[1].toLowerCase().slice(0, 3));
      let add = (target - d.getDay() + 7) % 7;
      if (add === 0 && d <= now) add = 7;
      d.setDate(d.getDate() + add);
    } else if (d <= now) {
      d.setDate(d.getDate() + 1);
    }
    return d.getTime();
  }
  return undefined;
}

/**
 * Where conversation text lives. Banners are interface chrome, so anything in, containing, or typed into one of these is
 * ignored: a chat that merely talks about usage limits must never move the gauge.
 */
export const MESSAGE_SELECTOR = [
  '[data-testid="user-message"]', '.font-claude-response', '.font-claude-message', '[data-is-streaming]',
  '[class*="font-claude"]', '[class*="font-user"]', 'pre', 'code', 'textarea', '[contenteditable="true"]', '[role="textbox"]',
].join(',');

export function touchesMessage(el: Element): boolean {
  return el.closest(MESSAGE_SELECTOR) !== null || el.querySelector(MESSAGE_SELECTOR) !== null;
}

export function detectLimitBanner(text: string, now: Date = new Date()): WindowReading | null {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || t.length > 800) return null;
  const exceeded = EXCEEDED.some((r) => r.test(t));
  const warning = !exceeded && WARNING.some((r) => r.test(t));
  if (!exceeded && !warning) return null;
  return {
    window: WEEKLY.test(t) ? '7d' : '5h',
    status: exceeded ? 'exceeded' : 'warning',
    utilization: exceeded ? 1 : undefined,
    resetsAt: parseResetTime(t, now),
  };
}
