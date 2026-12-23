// Lab status — the print bays on the home page. Update by hand when things
// change; the board shows the date so visitors know how fresh it is. If it goes
// 3 weeks without an update, the site stops showing the queue as live (header,
// home board and ship dates fall back to the usual turnaround) until you update it.

export type PrinterState = 'printing' | 'idle' | 'maintenance';

export interface Printer {
  name: string;
  state: PrinterState;
  job?: string; // what it's printing (keep customer details out)
}

/** Days off: both dates are included. */
export interface Away {
  from: string; // YYYY-MM-DD
  until: string;
}

// Two switches can also be set from the host's settings (Netlify → Environment
// variables, then redeploy), so you can use them without editing code:
//   PUBLIC_ORDERS_PAUSED=yes
//   PUBLIC_AWAY=2026-12-24..2027-01-03
const env = (import.meta as { env?: Record<string, string | undefined> }).env;

/** "2026-12-24..2027-01-03" → dates; a mistyped value stops the build with a clear message. */
export function parseAway(text: string | undefined): Away | null {
  if (!text?.trim()) return null;
  const m = /^\s*(\d{4}-\d{2}-\d{2})\s*\.\.\s*(\d{4}-\d{2}-\d{2})\s*$/.exec(text);
  const real = (d: string) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
  if (!m || !real(m[1]) || !real(m[2]) || m[2] < m[1]) throw new Error(`PUBLIC_AWAY should look like 2026-12-24..2027-01-03 (got "${text}")`);
  return { from: m[1], until: m[2] };
}

export const LAB_STATUS = {
  updated: '2026-11-09',
  // false pauses the shop: a notice on every page, and no new orders or requests can be sent.
  acceptingOrders: env?.PUBLIC_ORDERS_PAUSED !== 'yes',
  // Time off, e.g. { from: '2026-12-24', until: '2027-01-03' }, or null. Orders stay open;
  // the site announces it from a week before and ship dates skip those days.
  away: parseAway(env?.PUBLIC_AWAY) ?? (null as Away | null),
  queuedJobs: 3,
  // Example printers — rename to your real machines.
  printers: [
    { name: 'Printer 01', state: 'printing', job: 'Pen Launcher batch' },
    { name: 'Printer 02', state: 'idle' },
  ] as Printer[],
  note: 'Custom figurine slots open for this month.',
};

/** Days that nothing ships, every year (MM-DD). Add the fixed public holidays of your own country. */
export const HOLIDAYS = ['12-25', '01-01'];

/** After this many days without an update, the site stops showing the queue as live. */
export const STALE_AFTER_DAYS = 21;

/** Whether a status dated `updated` (YYYY-MM-DD) is too old to show as live on `now`. */
export function isStale(updated: string, now: Date, days = STALE_AFTER_DAYS): boolean {
  const t = Date.parse(updated + 'T12:00:00Z');
  return !Number.isFinite(t) || now.getTime() - t > days * 86_400_000;
}

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Whether the lab is closed on a given day: a public holiday, or time off. */
export const isClosed = (d: Date, away: Away | null = LAB_STATUS.away, holidays = HOLIDAYS): boolean =>
  holidays.includes(localDay(d).slice(5)) || (!!away && localDay(d) >= away.from && localDay(d) <= away.until);

/** A YYYY-MM-DD as a local date (midday, so no time zone moves it). */
export const dayOf = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** The first day the time off is announced: a week before it starts. */
export function announceFrom(away: Away): string {
  const d = dayOf(away.from);
  d.setDate(d.getDate() - 7);
  return localDay(d);
}

/** Rough lead time in days from the queue: each printer clears about 2 jobs a day. */
export function leadTimeDays(queued: number, printers: Printer[]): [number, number] {
  const active = printers.filter((p) => p.state !== 'maintenance').length || 1;
  const days = Math.ceil(queued / (active * 2));
  return [Math.max(2, days + 2), Math.max(4, days + 5)];
}
