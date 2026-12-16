/** Ages and countdowns as the front door says them. Plain module: the server and the browser both use it. */

export function ago(atS: number, nowS: number): string {
  const s = Math.max(0, Math.round(nowS - atS));
  if (s < 60) return `${s} s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}
export function until(atS: number, nowS: number): string {
  const s = Math.round(atS - nowS);
  if (s <= 0 && s > -180) return "due now";
  if (s <= 0) return `overdue by ${ago(atS, nowS).replace(" ago", "")}`;
  if (s < 3600) return `in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const h = Math.floor(s / 3600);
  return `in ${h} h ${Math.floor((s % 3600) / 60)} min`;
}
