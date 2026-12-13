/**
 * What a scene says: the words on the stage and the sentence a screen reader
 * speaks for it, written from the same inputs the scene draws. Pure.
 *
 * A figure the run did not read is "not read", never 0.
 */

import type { CourierInputs, GridInputs, GuardInputs, KeeperInputs } from "./inputs";
import type { SceneState } from "./state";

export type SceneKind = "guard" | "keeper" | "courier" | "grid";

/** Which scene draws an agent's job. */
export const SCENE_OF_JOB: Record<string, SceneKind> = {
  "health-factor": "guard",
  rebalancing: "keeper",
  "yield-optimisation": "courier",
  "grid-trading": "grid",
};

/** The state, in a word or two, for the stage's tag. */
export const STATE_WORD: Record<SceneState, string> = {
  idle: "On duty",
  asleep: "Asleep",
  alarmed: "On alert",
  failing: "Failed",
  checking: "Checking",
  acting: "Acting",
  celebrating: "Done",
  "needs-you": "Needs you",
};

export const hfText = (hf: number) => (hf >= 100 ? hf.toFixed(0) : hf.toFixed(2));
export const pctText = (apr: number) => `${(apr * 100).toFixed(2)}%`;
export const priceText = (p: number) => (p >= 1000 ? Math.round(p).toLocaleString("en-US") : p >= 100 ? p.toFixed(0) : p.toFixed(2));
export const usdtText = (s: string) => {
  const v = Number(s);
  return Number.isFinite(v) ? `${+v.toFixed(4)} USDT` : `${s} USDT`;
};
export const shortTx = (tx: string) => `${tx.slice(0, 6)}…${tx.slice(-4)}`;

export interface Who {
  name: string;
  ours?: boolean;
}

/** The limit it stopped at, as its own sentence. */
const stopped = (need?: string | null) => (need ? ` It stopped at a limit. ${need.replace(/\.$/, "")}.` : "");

const lead = (who: Who, state: SceneState) => `${who.name}${who.ours ? ", ours" : ""}, ${STATE_WORD[state].toLowerCase()}`;

/** Where the health factor sits against the lines on the gauge, in words. */
export function guardBand(i: GuardInputs): "unread" | "no-debt" | "liquidation" | "under" | "near" | "calm" {
  if (i.hf === undefined) return "unread";
  if (i.hf === null) return "no-debt";
  if (i.hf < i.liquidation) return "liquidation";
  if (i.trigger !== null && i.hf < i.trigger) return "under";
  if (i.trigger !== null && i.hf < i.trigger * 1.25) return "near";
  return "calm";
}

export function guardSays(who: Who, state: SceneState, i: GuardInputs, need?: string | null): string {
  const t = i.trigger !== null ? `its ${hfText(i.trigger)} trigger` : "its trigger, which was not read";
  const fact =
    i.hf === undefined
      ? "The loan's health factor was not read."
      : i.hf === null
        ? "The account has no Venus debt, so there is nothing to guard."
        : `The loan's health factor is ${hfText(i.hf)}, against ${t}; Venus liquidates at ${i.liquidation.toFixed(2)}.`;
  const did = state === "acting" || state === "celebrating" ? (i.repaid ? ` It repaid ${usdtText(i.repaid)}${typeof i.hfAfter === "number" ? `, and the health factor is now ${hfText(i.hfAfter)}` : ""}.` : "") : "";
  return `${lead(who, state)}. ${fact}${did}${stopped(need)}`;
}

export function keeperSays(who: Who, state: SceneState, i: KeeperInputs, need?: string | null): string {
  const where =
    i.price === null
      ? "The price was not read."
      : i.lower === null || i.upper === null
        ? `BNB is at ${priceText(i.price)} USDT; its range was not read.`
        : `BNB is at ${priceText(i.price)} USDT, ${i.price < i.lower ? "below" : i.price > i.upper ? "above" : "inside"} its range of ${priceText(i.lower)} to ${priceText(i.upper)}.`;
  const moved = i.recenterTo && (state === "acting" || state === "celebrating") ? ` It moved the range to ${priceText(i.recenterTo[0])} to ${priceText(i.recenterTo[1])}.` : "";
  return `${lead(who, state)}. ${where}${moved}${stopped(need)}`;
}

export function courierSays(who: Who, state: SceneState, i: CourierInputs, need?: string | null): string {
  const rate = i.apr === null ? `${i.destination}'s rate was not read.` : `${i.destination} pays ${pctText(i.apr)} a year on USDT.`;
  const idle = i.idle === null || i.idle === undefined ? "" : ` ${usdtText(i.idle)} is idle above the reserve it keeps.`;
  const did = i.amount && (state === "acting" || state === "celebrating") ? ` It supplied ${usdtText(i.amount)} to ${i.destination}${i.receiptTx ? ` in ${shortTx(i.receiptTx)}` : ""}.` : "";
  return `${lead(who, state)}. ${rate}${idle}${did}${stopped(need)}`;
}

export function gridSays(who: Who, state: SceneState, i: GridInputs, need?: string | null): string {
  const at = i.price === null ? "The price was not read." : `BNB is at ${priceText(i.price)} USDT, with ${i.levels.length} levels from ${i.levels.length ? priceText(i.levels[0]) : "none"} to ${i.levels.length ? priceText(i.levels[i.levels.length - 1]) : "none"}.`;
  return `${lead(who, state)}. ${at} ${i.filled.length} ${i.filled.length === 1 ? "level has" : "levels have"} filled.${stopped(need)}`;
}
