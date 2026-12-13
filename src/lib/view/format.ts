/**
 * How a figure is written, once for the whole site.
 *
 * The same reading was written several ways on different pages: a reply rate
 * as "92%" on a card and "92.0814479638009%" on /ask (13 Dec), an address
 * shortened at four widths. Pure, so a server page and a client component
 * write a figure alike.
 */

/** A share in percent as a person reads it: whole numbers, one decimal from 99, and "100" only when it rounds there. */
export function pctText(pct: number): string {
  if (!Number.isFinite(pct)) return "";
  if (pct >= 99.95) return "100";
  return pct.toFixed(pct >= 99 ? 1 : 0);
}

/** Milliseconds as "420 ms" or "1.2 s". */
export function msText(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** Seconds of delivery as "40 s", "6 min" or "2 h". */
export function secondsText(s: number): string {
  if (s < 60) return `${Math.max(1, Math.round(s))} s`;
  if (s < 2 * 3600) return `${Math.round(s / 60)} min`;
  return `${Math.round(s / 3600)} h`;
}

/** An address or hash as 0x1234…abcd. */
export function shortHex(a: string, head = 6, tail = 4): string {
  return a.length > head + tail + 1 ? `${a.slice(0, head)}…${a.slice(-tail)}` : a;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "13 Dec, 14:05 UTC" from an ISO time; the year only when it is not this one. */
export function whenUtc(iso: string, now = Date.now()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const year = d.getUTCFullYear() !== new Date(now).getUTCFullYear() ? ` ${d.getUTCFullYear()}` : "";
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year}, ${hh}:${mm} UTC`;
}

/**
 * A span of time between two ISO instants, the end's date said only when it
 * falls on another day: "4 Dec, 23:10 to 01:40 UTC" read as one evening when
 * it ran past midnight (/status dropped the end date, 13 Dec).
 */
export function spanUtc(from: string, to: string): string {
  const a = new Date(from);
  const b = new Date(to);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return `${from} to ${to}`;
  const sameDay = a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate();
  const start = whenUtc(from).replace(/ UTC$/, "");
  const end = sameDay ? `${String(b.getUTCHours()).padStart(2, "0")}:${String(b.getUTCMinutes()).padStart(2, "0")} UTC` : whenUtc(to);
  return `${start} to ${end}`;
}

/** How long ago, as a person says it: "just now", "4 min ago", "3 h ago", "2 days ago". */
export function sinceText(iso: string, now: number): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (!Number.isFinite(m)) return "";
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
}

/** How long until, the same way: "due now", "in 6 min", "in 2 h", "in 3 days". */
export function untilText(iso: string, now: number): string {
  const m = Math.ceil((Date.parse(iso) - now) / 60_000);
  if (!Number.isFinite(m)) return "";
  return m <= 0 ? "due now" : m < 60 ? `in ${m} min` : m < 2880 ? `in ${Math.round(m / 60)} h` : `in ${Math.round(m / 1440)} days`;
}
