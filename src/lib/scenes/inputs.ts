/**
 * Each scene's data, read from what a run recorded (lib/house/venus,
 * lib/house/range). Pure: the same run always gives the same inputs, so a
 * replayed run draws exactly what it drew live.
 *
 * Unknown stays unknown: a value the run did not read is null (or undefined
 * where null already means something), never 0.
 */

import type { CrewRun } from "@/lib/live/crew";

export interface GuardInputs {
  /** The loan's health factor at its look. Null: the account has no debt, so nothing to guard. Undefined: not read. */
  hf: number | null | undefined;
  /** The health factor it repays under (its own rule). Null when not read. */
  trigger: number | null;
  /** Venus liquidates a loan at a health factor of 1. */
  liquidation: 1;
  /** The health factor after its repay landed, on a run that acted. */
  hfAfter?: number | null;
  /** The owner's own line, when they set one apart from the agent's. */
  userTrigger?: number | null;
  /** What it repaid, in USDT, on a run that acted. */
  repaid?: string | null;
}

export interface KeeperInputs {
  /** BNB's price in USDT at its look. Null when not read. */
  price: number | null;
  /** The position's range, in the same price. */
  lower: number | null;
  upper: number | null;
  /** The range it moved the position to, on a recenter. */
  recenterTo?: [number, number] | null;
  pair: string;
}

export interface CourierInputs {
  /** USDT it moved (or would move) on this run; null when it moved none. */
  amount: string | null;
  /** The rate where it supplies, a yearly fraction (0.0273 is 2.73%). Null when not read. */
  apr: number | null;
  /** Where it supplies. */
  destination: string;
  /** The transaction that carried it, on a run that acted. */
  receiptTx?: string | null;
  /** USDT idle above the reserve it keeps; null when not read. */
  idle?: string | null;
  /** A better rate elsewhere that it may not use, said so it is never hidden. */
  elsewhere?: { name: string; apr: number } | null;
}

export interface GridInputs {
  /** BNB's price in USDT. Null when not read. */
  price: number | null;
  /** The grid's price levels, low to high. */
  levels: number[];
  /** Indexes into `levels` of the levels that filled, oldest first. */
  filled: number[];
}

const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : null);
const pairOf = (v: unknown): [number, number] | null => {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const a = num(v[0]);
  const b = num(v[1]);
  return a === null || b === null ? null : [a, b];
};
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function guardInputsOf(run: CrewRun | null): GuardInputs {
  const r = obj(run?.readings);
  const hf = num(r.healthFactor);
  const debt = num(r.debt);
  // A run records an unread health factor as null too; only a debt read as zero means there is no loan.
  return {
    hf: hf !== null ? hf : debt === 0 ? null : undefined,
    trigger: num(r.trigger),
    liquidation: 1,
    hfAfter: num(r.healthFactorAfter),
    repaid: run?.outcome === "acted" ? str(r.amount) : null,
  };
}

/**
 * BNB's price in USDT at a tick of the WBNB/USDT pool Range-1 keeps.
 * USDT is the pool's token0 and WBNB its token1, both with 18 decimals, so a
 * tick prices WBNB per USDT as 1.0001^tick, and BNB in USDT is its inverse.
 */
export const bnbAtTick = (tick: number) => Math.pow(1.0001, -tick);

/** A tick range as a price range, low to high (a higher tick is a lower BNB price). */
const priceRange = (ticks: [number, number] | null): [number, number] | null => (ticks ? [bnbAtTick(ticks[1]), bnbAtTick(ticks[0])] : null);

export function keeperInputsOf(run: CrewRun | null): KeeperInputs {
  const r = obj(run?.readings);
  const before = obj(r.before);
  const after = obj(r.after);
  const plan = obj(r.plan);
  // A recenter records the new position's readings, with the old one under `before`.
  const recentered = run?.outcome === "acted" && pairOf(before.range) !== null;
  const tick = num(recentered ? (after.tick ?? r.tick) : r.tick);
  const range = priceRange(pairOf(recentered ? before.range : r.range));
  const to = priceRange(pairOf(recentered ? after.range : plan.range));
  return {
    price: tick === null ? null : bnbAtTick(tick),
    lower: range ? range[0] : null,
    upper: range ? range[1] : null,
    recenterTo: to,
    pair: "BNB/USDT",
  };
}

export function courierInputsOf(run: CrewRun | null): CourierInputs {
  const r = obj(run?.readings);
  const usdt = num(r.usdt);
  const reserve = num(r.reserve);
  const aave = num(r.aaveApr);
  const tx = run?.txs.find((t) => t.step === "mint")?.tx ?? run?.txs[0]?.tx ?? null;
  return {
    amount: str(r.amount),
    apr: num(r.venusApr),
    destination: "Venus",
    // A receipt only for a supply that landed and did what it said; a failed one's transaction is in its reason.
    receiptTx: run?.outcome === "acted" ? tx : null,
    idle: usdt !== null && reserve !== null ? String(+Math.max(0, usdt - reserve).toFixed(6)) : null,
    elsewhere: aave !== null ? { name: "Aave", apr: aave } : null,
  };
}
