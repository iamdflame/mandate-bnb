/**
 * Scrolls a sub-navigation rail so the item you are on is in view, resting
 * on an item's start at the rail's scroll-padding, clear of its edge fades
 * (.k-subnav__in in pages.css). Centring the item left the one before it cut
 * mid-word at the edge ("t and Earn record", 13 Dec). Instant, and only when
 * the rail overflows; with no such start it centres, as before.
 */
export function showInRail(row: HTMLElement, on: HTMLElement): void {
  const max = row.scrollWidth - row.clientWidth;
  if (max <= 0) return;
  const pad = parseFloat(getComputedStyle(row).scrollPaddingInlineStart) || 0;
  // Where scrollLeft 0 would put the rail's content, so every item has one x whatever the scroll.
  const origin = row.getBoundingClientRect().left - row.scrollLeft;
  const x = (el: Element) => el.getBoundingClientRect().left - origin;
  const onX = x(on);
  const onW = on.getBoundingClientRect().width;
  const centred = onX - (row.clientWidth - onW) / 2;
  // Item starts the rail can rest on, the first one at the rail's own start.
  const starts = [...row.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el.offsetWidth > 0).map((el) => Math.max(0, x(el) - pad)).filter((s) => s <= max);
  const nearest = (ok: (s: number) => boolean) => starts.filter(ok).sort((a, b) => Math.abs(a - centred) - Math.abs(b - centred))[0] ?? null;
  // The item you are on whole and clear of both fades; else whole; else centred, as before (an item near the end).
  const best = nearest((s) => onX - s >= pad && onX + onW - s <= row.clientWidth - pad) ?? nearest((s) => onX - s >= 0 && onX + onW - s <= row.clientWidth);
  row.scrollLeft = best ?? Math.min(max, Math.max(0, centred));
}
