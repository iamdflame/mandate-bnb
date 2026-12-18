/**
 * The live badge a builder puts in a README or on a site: Mandate, whether
 * the agent can be hired here now, and its paid record on BNB Chain's escrow.
 * Read from the same place as its share card (lib/market/agent-card-data).
 *
 * An SVG with no font of its own: it is shown as an image, which cannot load
 * one, so each label is fitted to its measured width with textLength and
 * reads the same in any sans-serif. Pure, for tests.
 */

export interface BadgeIn {
  /** Null when no agent of that id is listed here. */
  tone: "ready" | "warn" | "err" | null;
  kernel: { delivered: number; decided: number; agents: number } | null;
}

const INK = "#0b0d0e";
const PAPER = "#fafaf8";
const TONE = { ready: "#13b98a", warn: "#e8a33a", err: "#ef7a6a" } as const;
const H = 22;
const PAD = 9;

/** About how wide a label is at 11 px in a plain sans-serif. */
export function textWidth(s: string): number {
  let w = 0;
  for (const c of s) {
    if (/[iljtf.,:;'| ]/.test(c)) w += 3.6;
    else if (/[mwMW]/.test(c)) w += 9.6;
    else if (/[A-Z]/.test(c)) w += 7.6;
    else if (/[0-9]/.test(c)) w += 6.6;
    else w += 6.3;
  }
  return Math.ceil(w);
}

/** The words: the state, and the record when the chain shows one. */
export function badgeWords(b: BadgeIn): { state: string; record: string | null } {
  if (!b.tone) return { state: "Not listed", record: null };
  const state = b.tone === "ready" ? "Ready to hire" : "Not ready to hire";
  const k = b.kernel;
  const record = k && k.decided > 0 ? `${k.delivered} of ${k.decided} paid ${k.decided === 1 ? "job" : "jobs"} delivered${k.agents > 1 ? " by its operator" : ""}` : null;
  return { state, record };
}

export function badgeSvg(b: BadgeIn): string {
  const { state, record } = badgeWords(b);
  const fill = b.tone ? TONE[b.tone] : "#3a4047";
  const ink = b.tone ? INK : PAPER;
  // The mark: the seal's green disc with an M, then the name.
  const brandW = 18 + PAD + textWidth("Mandate") + PAD;
  const stateW = PAD + textWidth(state) + PAD;
  const recordW = record ? PAD + textWidth(record) + PAD : 0;
  const W = brandW + stateW + recordW;
  const label = `Mandate: ${state}.${record ? ` ${record[0].toUpperCase()}${record.slice(1)}.` : ""}`;
  const text = (x: number, s: string, color: string, weight = 500) =>
    `<text x="${x}" y="15" fill="${color}" font-size="11" font-weight="${weight}" textLength="${textWidth(s)}" lengthAdjust="spacingAndGlyphs">${s}</text>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">`,
    `<title>${label}</title>`,
    `<clipPath id="r"><rect width="${W}" height="${H}" rx="6"/></clipPath>`,
    `<g clip-path="url(#r)">`,
    `<rect width="${brandW}" height="${H}" fill="${INK}"/>`,
    `<rect x="${brandW}" width="${stateW}" height="${H}" fill="${fill}"/>`,
    record ? `<rect x="${brandW + stateW}" width="${recordW}" height="${H}" fill="#1a1f23"/>` : "",
    `</g>`,
    // A hairline, so the dark end still has an edge on a dark page.
    `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="5.5" fill="none" stroke="#ffffff" stroke-opacity=".14"/>`,
    `<g font-family="Inter,'Segoe UI',Helvetica,Arial,sans-serif">`,
    `<circle cx="${PAD + 7}" cy="11" r="7" fill="#13b98a"/>`,
    `<path d="M${PAD + 3.6} 14.2V7.8h1.5l1.9 3.1 1.9-3.1h1.5v6.4h-1.4V10.2l-2 3.1-2-3.1v4z" fill="${INK}"/>`,
    text(18 + PAD, "Mandate", PAPER, 600),
    text(brandW + PAD, state, ink, 600),
    record ? text(brandW + stateW + PAD, record, PAPER) : "",
    `</g>`,
    `</svg>`,
  ].join("");
}
