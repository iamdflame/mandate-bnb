/**
 * The front door's live panel: each of our agents' newest look, as a person
 * reads it. What it watches, what it read, what it decided, when it looks
 * next, and the last time it really moved money, with its transactions.
 *
 * Built from the pulse's crew rows (lib/view/pulse), so the server's first
 * paint and the client's poll say the same thing. Pure. Every figure comes
 * from the readings the agent recorded at that look; a reading it did not
 * record is left out, never shown as 0.
 */

import type { PulseCrewIn } from "@/lib/view/pulse";
import { bnbAtTick } from "@/lib/house/range-words";

export type FrontSlug = "guard-1" | "range-1" | "yield-1";
/** The order the panel shows them in: the most frequent look first. */
export const FRONT_ORDER: FrontSlug[] = ["guard-1", "range-1", "yield-1"];

export const FRONT_AGENTS: Record<FrontSlug, { name: string; id: string; job: "guard" | "range" | "yield"; watches: string; cadence: string }> = {
  "guard-1": { name: "Guard-1", id: "344123", job: "guard", watches: "a Venus loan", cadence: "every 10 min" },
  "range-1": { name: "Range-1", id: "344119", job: "range", watches: "a PancakeSwap position", cadence: "every 15 min" },
  "yield-1": { name: "Yield-1", id: "344122", job: "yield", watches: "idle USDT", cadence: "every 6 h" },
};

export type FrontGauge =
  | { kind: "hf"; hf: number; trigger: number }
  | { kind: "range"; price: number; low: number; high: number }
  | { kind: "rates"; venus: number; aave: number | null };

export interface FrontLook {
  slug: FrontSlug;
  /** When it last looked; null when no look is on record. */
  at: string | null;
  /** "calm": looked, nothing to do. "alarm": what it watches is in trouble. "held": it would act but something it obeys stopped it. "acted": it sent transactions. "failed": they did not land. "asleep": paused, late or no record. */
  tone: "calm" | "alarm" | "held" | "acted" | "failed" | "asleep";
  /** The one figure scrolled on its visor while it looks. */
  visor: string | null;
  gauge: FrontGauge | null;
  /** What it read at that look, label then value. */
  read: { k: string; v: string }[];
  /** What it decided, in one or two plain sentences. */
  decision: string;
  /** When its clock next gives it a turn; null when paused or unknown. */
  nextDue: string | null;
  /** Its newest live action that sent money, however old. */
  lastAction: { at: string; txs: { step: string; tx: string }[] } | null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const usd = (n: number): string => (n > 0 && n < 0.01 ? "under $0.01" : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const price = (n: number): string => (n >= 100 ? n.toFixed(1) : n >= 1 ? n.toFixed(2) : n.toPrecision(3));
const pct = (r: number): string => `${(r * 100).toFixed(2)}%`;
const usdt = (n: number): string => `${n.toLocaleString("en-US", { maximumFractionDigits: 4 })} USDT`;

/** Its leash's cap, when the agent said that is what stopped it: "0.05 of 0.05". */
export function capSpent(reason: string): { used: string; of: string } | null {
  const m = /cap is spent \(([\d.]+) of ([\d.]+)\)/i.exec(reason);
  return m ? { used: m[1]!, of: m[2]! } : null;
}

/** Each step of an action in words a person reads. */
export const STEP_WORDS: Record<string, string> = {
  withdraw: "Took the position out",
  collect: "Collected its fees",
  mint: "Opened the new position",
  swap: "Swapped to the right mix",
  supply: "Supplied to Venus",
  redeem: "Took it back from Venus",
  repay: "Repaid part of the loan",
  approve: "Approved exactly what it needed",
};
/** Yield-1's "mint" is a Venus supply (it mints vUSDT), not a new position. */
export const stepWords = (step: string, slug?: string): string =>
  slug === "yield-1" && step === "mint" ? "Supplied to Venus" : (STEP_WORDS[step] ?? step.charAt(0).toUpperCase() + step.slice(1));

export function lookOf(slug: FrontSlug, c: PulseCrewIn | null | undefined): FrontLook {
  const base: FrontLook = { slug, at: null, tone: "asleep", visor: null, gauge: null, read: [], decision: "No look on record yet.", nextDue: null, lastAction: null };
  if (!c) return { ...base, decision: "Its record could not be read just now." };
  const look = c.latest;
  const r = look?.readings ?? {};
  const out: FrontLook = { ...base, at: look?.at ?? null, nextDue: c.nextDue, lastAction: c.lastAction, decision: c.why };
  if (c.pose === "asleep") return { ...out, tone: "asleep" };
  if (look?.outcome === "acted" || look?.outcome === "partial") out.tone = "acted";
  else if (look?.outcome === "failed" || c.pose === "failed") out.tone = "failed";
  else if (c.pose === "alarmed") out.tone = "alarm";
  else out.tone = "calm";

  if (slug === "guard-1") {
    const hf = num(r.healthFactor);
    const trigger = num(r.trigger);
    const coll = num(r.collateralUsd);
    const debt = num(r.borrowUsd);
    if (coll !== null) out.read.push({ k: "Collateral", v: usd(coll) });
    if (debt !== null) out.read.push({ k: "Borrowed", v: usd(debt) });
    if (hf !== null) out.read.push({ k: "Health factor", v: hf.toFixed(2) });
    if (hf !== null && trigger !== null) {
      out.gauge = { kind: "hf", hf, trigger };
      out.visor = hf.toFixed(2);
      if (out.tone === "calm") out.decision = `Health factor ${hf.toFixed(2)} is above its ${trigger.toFixed(2)} trigger. Nothing to repay.`;
    }
  }

  if (slug === "range-1") {
    const tick = num(r.tick);
    const range = Array.isArray(r.range) ? r.range.map(num) : null;
    const position = typeof r.position === "string" || typeof r.position === "number" ? String(r.position) : null;
    if (position) out.read.push({ k: "Position", v: `#${position}` });
    if (tick !== null) {
      const now = bnbAtTick(tick);
      out.read.push({ k: "BNB price", v: `${price(now)} USDT` });
      out.visor = price(now);
      if (range && range.length === 2 && range[0] !== null && range[1] !== null) {
        const low = bnbAtTick(range[1]);
        const high = bnbAtTick(range[0]);
        out.read.push({ k: "Its range", v: `${price(low)} to ${price(high)}` });
        out.gauge = { kind: "range", price: now, low, high };
      }
    }
    const cap = look ? capSpent(look.reason) : null;
    if (cap) {
      // Said in the decision, not as a fourth reading: three readings keep every agent's panel the same height.
      out.tone = "held";
      out.decision = `Out of range, and it held: its leash allows ${cap.of} USDT in all and that is spent, so it spends nothing more until its owner raises the limit.`;
    }
  }

  if (slug === "yield-1") {
    const held = num(r.usdt);
    const reserve = num(r.reserve);
    const venus = num(r.venusApr);
    const aave = num(r.aaveApr);
    if (held !== null) out.read.push({ k: "USDT held", v: usdt(held) });
    if (reserve !== null) out.read.push({ k: "Kept back", v: usdt(reserve) });
    if (held !== null && reserve !== null) {
      const idle = Math.max(0, held - reserve);
      out.read.push({ k: "Idle", v: usdt(idle) });
      if (out.tone === "calm" && idle < 0.01) out.decision = `Nothing idle to move: it keeps ${usdt(reserve)} back for Guard-1's repayments, and moves 0.01 or more.`;
    }
    // The rates are drawn as bars, so they are not listed again.
    if (venus !== null) {
      out.gauge = { kind: "rates", venus, aave };
      out.visor = pct(venus);
    }
  }
  return out;
}

/** Where a health factor sits on the gauge, 0..1: log scale from 1 (liquidation) to 100. */
export const hfAt = (hf: number): number => Math.min(1, Math.max(0, Math.log10(Math.max(1, hf)) / 2));

/**
 * The range gauge's window: the band and the price with room either side, so
 * a price far outside its band is drawn far outside it, and the band never
 * shrinks to a hairline.
 */
export function rangeWindow(g: { price: number; low: number; high: number }): { from: number; to: number } {
  const lo = Math.min(g.price, g.low);
  const hi = Math.max(g.price, g.high);
  const span = Math.max(hi - lo, (g.high - g.low) * 4, 1e-9);
  const pad = span * 0.12;
  return { from: lo - pad, to: hi + pad };
}

/**
 * The census, as the front door says it: how many listed agents answered the
 * last time we called them, and when we last called any. A census that has
 * stopped keeps its count and says how old its last call is; it is never
 * read as "0 answered".
 */
export function censusOf(rows: { 2: number; 3: number | null }[]): { answered: number; lastCallAt: string | null } {
  let last = 0;
  let answered = 0;
  for (const a of rows) {
    if (a[2] & 4) answered++;
    if (a[3] !== null && a[3] > last) last = a[3];
  }
  return { answered, lastCallAt: last ? new Date(last * 1000).toISOString() : null };
}

/**
 * How the listed agents narrow to the ones a person can hire, from one read
 * of the pulse: listed, answered us inside the last day (the set we call
 * every five minutes), and ready to hire (answered and priced on a way this
 * market can settle). The middle figure counts by the time of each agent's
 * last answer against the read's own moment, so it never drifts with the
 * page's clock.
 */
export function funnelOf(p: { readAt: string; listed: number; hireable: number; agents: { 4: number | null }[] }): { listed: number; inDay: number; hireable: number } {
  const at = Date.parse(p.readAt) / 1000;
  const inDay = p.agents.filter((a) => a[4] !== null && at - a[4] < 86_400).length;
  return { listed: p.listed, inDay, hireable: p.hireable };
}

/** A look in one short ticker line: what it did, and the figure it read. Null when there is nothing to say. */
export function tickerLine(l: FrontLook): { what: string; fig?: string } | null {
  if (!l.at || l.tone === "asleep") return null;
  if (l.tone === "acted") return { what: "acted on our demo account" };
  if (l.tone === "failed") return { what: "tried to act and it did not land" };
  if (l.slug === "guard-1") {
    const hf = l.gauge?.kind === "hf" ? l.gauge.hf.toFixed(2) : undefined;
    return l.tone === "alarm" ? { what: "found its loan under its trigger, health factor", fig: hf } : { what: "checked its Venus loan, nothing to repay, health factor", fig: hf };
  }
  if (l.slug === "range-1") {
    if (l.tone === "held") return { what: "found its position out of range and held: its leash cap is spent" };
    return l.tone === "alarm" ? { what: "found its position out of range, BNB at", fig: l.visor ?? undefined } : { what: "checked its position, in range, BNB at", fig: l.visor ?? undefined };
  }
  return { what: "looked for idle USDT to move, Venus pays", fig: l.visor ?? undefined };
}
