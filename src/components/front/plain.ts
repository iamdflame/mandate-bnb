/**
 * Our three agents' latest looks in plain words, for someone who has never
 * heard of a health factor: what each one looks after, whether that is fine,
 * one sentence on what it saw and did, and one picture's worth of numbers.
 *
 * Built from the same look as the instruments (lib/view/front lookOf), so the
 * two never disagree; the terms of art (health factor, trigger, ticks) are
 * kept for `details`, one tap away. Plain module: the server and the browser
 * both use it.
 *
 * The founder on the instruments, 16 Dec: "its design is very poor, very hard
 * to understand".
 */

import { FRONT_AGENTS, capSpent, lookOf, stepWords, type FrontGauge, type FrontLook, type FrontSlug } from "@/lib/view/front";
import type { PulseCrewIn } from "@/lib/view/pulse";
import { ago } from "./time";

/** One look on the clock: unix seconds, and what came of it. */
export type BeatKind =
  /** looked, nothing needed doing */
  | "n"
  /** moved money */
  | "a"
  /** would have acted, and a limit it obeys stopped it */
  | "h"
  /** tried, and the transaction did not land */
  | "f";
export type Beat = [number, BeatKind];
export type Beats = Partial<Record<FrontSlug, Beat[]>>;

/** What a run's outcome was, as a beat; null for a turn it skipped (paused, or nothing new to say). */
export function beatOf(outcome: string, reason: string): BeatKind | null {
  if (outcome === "acted" || outcome === "partial") return "a";
  if (outcome === "failed") return "f";
  if (outcome === "would-act") return "h";
  if (outcome === "nothing") return capSpent(reason) ? "h" : "n";
  return null;
}

/** `quiet`: fine, and with nothing to do, so not the green of a thing it is keeping safe. */
export type PlainTone = "ok" | "quiet" | "held" | "warn" | "err" | "idle";

export interface Plain {
  slug: FrontSlug;
  name: string;
  id: string;
  job: "guard" | "range" | "yield";
  /** What it looks after, in four or five words. */
  title: string;
  /** The state in one or two words: "Safe", "Stopped by its limit". */
  status: string;
  tone: PlainTone;
  /** What it saw at its last look and what it did, in one or two sentences. */
  sentence: string;
  /** The terms of art, label then value, for whoever opens the details. */
  details: { k: string; v: string }[];
  /** What its limits let it do. */
  may: string;
  gauge: FrontGauge | null;
}

const TITLE: Record<FrontSlug, string> = {
  "guard-1": "Keeps a Venus loan from being liquidated",
  "range-1": "Keeps a PancakeSwap position earning fees",
  "yield-1": "Lends spare cash to earn interest",
};
const MAY: Record<FrontSlug, string> = {
  "guard-1": "It may only repay this account's own Venus loan. It cannot send money anywhere else.",
  "range-1": "It may only move the position back to this account, up to a spending limit its owner sets.",
  "yield-1": "It may only lend USDT to Venus and take it back, to this account.",
};
/** A look overdue by more than this has stopped, and its last reading no longer says how things stand. Until then the card keeps the reading and says how old it is: our clock skips a turn now and then, and one skipped turn used to blank the card to "Not looking" (16 Dec). */
const STOPPED_S = 3 * 3_600;

/** An agent's look for the cards: one that is merely late keeps its last reading, where the instruments put it to sleep. */
export function workLook(slug: FrontSlug, c: PulseCrewIn | null | undefined, nowS: number): FrontLook {
  const dueS = c?.nextDue ? Date.parse(c.nextDue) / 1000 : null;
  if (c?.late && c.latest && dueS !== null && nowS - dueS <= STOPPED_S) return lookOf(slug, { ...c, pose: "on-duty", why: c.latest.reason });
  return lookOf(slug, c);
}

/** What its transactions did, once each, as the middle of a sentence: "took the position out, collected its fees". */
const deeds = (look: FrontLook, glue: string): string | null =>
  look.lastAction
    ? look.lastAction.txs
        .map((t) => stepWords(t.step, look.slug))
        .map((w) => w.charAt(0).toLowerCase() + w.slice(1))
        .filter((w, i, all) => all.indexOf(w) === i)
        .join(glue)
    : null;

const dollars = (n: number): string => (n >= 100 ? `$${Math.round(n).toLocaleString("en-US")}` : `$${n.toFixed(2)}`);
const pct = (r: number): string => `${(r * 100).toFixed(2)}%`;

/** How much of its collateral's value a loan could lose before it can be liquidated, 0..1, at a health factor. */
export const cushionAt = (hf: number): number => Math.max(0, Math.min(1, 1 - 1 / Math.max(hf, 1e-9)));
/** A share as a whole percent, rounded down so a cushion is never overstated. */
export const wholePct = (r: number): string => `${Math.floor(r * 100)}%`;
/** Where it acts, rounded up, so "repays at" is never said later than it does. */
export const actPct = (r: number): string => `${Math.ceil(r * 100)}%`;

export function plainOf(look: FrontLook, nowS: number): Plain {
  const a = FRONT_AGENTS[look.slug];
  const base = { slug: look.slug, name: a.name, id: a.id, job: a.job, title: TITLE[look.slug], may: MAY[look.slug], gauge: look.gauge, details: [...look.read] };
  const dueS = look.nextDue ? Date.parse(look.nextDue) / 1000 : null;
  const atS = look.at ? Date.parse(look.at) / 1000 : null;
  const stopped = (look.tone === "calm" || look.tone === "held") && dueS !== null && nowS - dueS > STOPPED_S;
  const moved = deeds(look, ", then ");

  if (look.tone === "asleep" || stopped) {
    return {
      ...base,
      status: "Not looking",
      tone: "idle",
      sentence: stopped && atS !== null ? `Its last look was ${ago(atS, nowS)}. It looks ${a.cadence}, so something has stopped it.` : look.decision,
    };
  }
  if (look.tone === "failed") {
    return { ...base, status: "Did not land", tone: "err", sentence: "It tried to act at its last look and the transaction did not go through. It tries again at its next look." };
  }

  const g = look.gauge;
  if (look.slug === "guard-1") {
    if (g?.kind === "hf") {
      const now = cushionAt(g.hf);
      const at = cushionAt(g.trigger);
      base.details = [...look.read.filter((r) => r.k !== "Health factor"), { k: "Health factor", v: g.hf.toFixed(2) }, { k: "Repays below", v: g.trigger.toFixed(2) }];
      if (look.tone === "acted") return { ...base, status: "Repaid", tone: "ok", sentence: `The loan's cushion fell to ${wholePct(now)}, so it ${moved ?? "repaid part of the loan"} at its last look.` };
      if (look.tone === "alarm" || g.hf < g.trigger) return { ...base, status: "Needs to act", tone: "warn", sentence: `The loan's cushion is down to ${wholePct(now)}, under the ${actPct(at)} where it repays. It repays at its next look.` };
      return {
        ...base,
        status: "Safe",
        tone: "ok",
        sentence: `What secures this loan could lose ${wholePct(now)} of its value before the lender could sell it. If that cushion ever falls to ${actPct(at)}, Guard-1 pays part of the loan back.`,
      };
    }
    return { ...base, status: look.tone === "acted" ? "Repaid" : "Watching", tone: "ok", sentence: look.decision };
  }

  if (look.slug === "range-1") {
    if (g?.kind === "range") {
      const band = `${dollars(g.low)} to ${dollars(g.high)}`;
      const out = g.price < g.low || g.price > g.high;
      const off = g.price > g.high ? `${Math.round((g.price / g.high - 1) * 100)}% above` : `${Math.round((1 - g.price / g.low) * 100)}% below`;
      base.details = look.read.filter((r) => r.k !== "BNB price" && r.k !== "Its range").concat({ k: "BNB now", v: dollars(g.price) }, { k: "Earns fees between", v: band });
      if (look.tone === "held") {
        const cap = look.decision.match(/allows ([\d.]+) USDT/)?.[1] ?? null;
        return {
          ...base,
          status: "Stopped by its limit",
          tone: "held",
          sentence: `BNB is at ${dollars(g.price)}, ${off} the ${band} band where this position earns fees. Range-1 would move it back, but it has used up the ${cap ? `${cap} USDT` : "amount"} its owner let it spend.`,
        };
      }
      if (look.tone === "acted") return { ...base, status: "Moved it back", tone: "ok", sentence: `BNB left the band where the position earns, so it ${moved ?? "moved the position"} at its last look.` };
      if (out) return { ...base, status: "Out of range", tone: "warn", sentence: `BNB is at ${dollars(g.price)}, ${off} the ${band} band where the position earns fees. It moves the position back at its next look.` };
      return { ...base, status: "Earning", tone: "ok", sentence: `BNB is at ${dollars(g.price)}, inside the ${band} band where the position earns fees. Nothing to move.` };
    }
    return { ...base, status: "Watching", tone: "ok", sentence: look.decision };
  }

  // Yield-1.
  const r = Object.fromEntries(look.read.map((x) => [x.k, x.v]));
  const best = g?.kind === "rates" ? (g.aave !== null && g.aave > g.venus ? `Aave pays more just now (${pct(g.aave)} against Venus's ${pct(g.venus)}), but it only lends on Venus` : `Venus pays ${pct(g.venus)} a year${g.aave !== null ? `, Aave ${pct(g.aave)}` : ""}`) : null;
  if (look.tone === "acted") return { ...base, status: "Lent it out", tone: "ok", sentence: `It ${moved ?? "supplied USDT to Venus"} at its last look.${best ? ` ${best}.` : ""}` };
  // Under its 0.01 USDT minimum move, idle is nothing to lend (lib/view/front lookOf says the same).
  if (r["Idle"] !== undefined && r["Kept back"] !== undefined && Number.parseFloat(r["Idle"]) < 0.01) {
    return { ...base, status: "Nothing to lend", tone: "quiet", sentence: `No cash is spare: ${r["Kept back"]} is kept back so Guard-1 can repay the loan. When more comes in, it lends it on Venus, a lending market.` };
  }
  return { ...base, status: "Watching", tone: "ok", sentence: best ? `${look.decision} ${best}.` : look.decision };
}

/** The last time it moved money, in words: "9 Nov: supplied to Venus". */
export function lastMoveOf(look: FrontLook): { day: string; words: string; txs: { step: string; tx: string }[] } | null {
  const l = look.lastAction;
  if (!l) return null;
  const day = new Date(l.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return { day, words: deeds(look, ", ")!, txs: l.txs };
}

/** How many looks it made in the window, and how many moved money, from its beats. */
export function countsOf(beats: Beat[] | undefined, nowS: number, windowS = 86_400): { looks: number; moved: number; held: number; failed: number } | null {
  if (!beats) return null;
  const inWin = beats.filter(([t]) => nowS - t <= windowS);
  return {
    looks: inWin.length,
    moved: inWin.filter(([, k]) => k === "a").length,
    held: inWin.filter(([, k]) => k === "h").length,
    failed: inWin.filter(([, k]) => k === "f").length,
  };
}
