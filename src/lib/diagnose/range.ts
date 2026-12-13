/**
 * A position's range in prices rather than ticks: the pure part of
 * lib/diagnose/positions, kept apart from its chain reads so a page in the
 * browser can draw a range in the same prices /diagnose words it in.
 */

import type { PositionReading } from "./positions";

/** Stablecoins a price is best quoted in. */
const STABLE = /^(USDT|USDC|USD1|BUSD|FDUSD|DAI|TUSD|USDE)$/i;

/** Token1 per token0 at a tick, adjusted for decimals. */
export function priceAtTick(tick: number, decimals0: number, decimals1: number): number {
  return Math.pow(1.0001, tick) * Math.pow(10, decimals0 - decimals1);
}

/** A price as a person would read it: 612.40, 1,284, 0.004127. */
export function showPrice(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "?";
  if (n >= 1000) return n.toLocaleString("en-GB", { maximumFractionDigits: 0 });
  if (n >= 1) return n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n.toPrecision(4);
}

export interface RangeInPrices {
  /** The token being priced, and the unit it is priced in: "WBNB" in "USDT". */
  base: string;
  quote: string;
  now: number;
  low: number;
  high: number;
  /** How far the price sits outside the range, as a share of the nearer bound; 0 inside it. */
  outBy: number;
  /** Which side the price has left by: below the range or above it. */
  side: "below" | "above" | null;
}

/**
 * A position's range in prices rather than ticks, quoted in a stablecoin when
 * either side is one. Null when the pool's tick or a token's decimals could
 * not be read: a range we cannot price is still reported in or out, not guessed.
 */
export function rangeInPrices(p: Pick<PositionReading, "tick" | "tickLower" | "tickUpper" | "symbol0" | "symbol1" | "decimals0" | "decimals1">): RangeInPrices | null {
  if (p.tick === null || p.decimals0 == null || p.decimals1 == null) return null;
  const s0 = p.symbol0 ?? "token0";
  const s1 = p.symbol1 ?? "token1";
  const at = (t: number) => priceAtTick(t, p.decimals0!, p.decimals1!);
  // Quote in token1 unless token0 is the stablecoin, in which case invert so the price reads in dollars.
  const invert = STABLE.test(s0) && !STABLE.test(s1);
  const now = invert ? 1 / at(p.tick) : at(p.tick);
  const a = invert ? 1 / at(p.tickUpper) : at(p.tickLower);
  const b = invert ? 1 / at(p.tickLower) : at(p.tickUpper);
  const low = Math.min(a, b);
  const high = Math.max(a, b);
  // The side comes from the ticks, so the words always agree with the in-range verdict; inverting the quote swaps it.
  const tickSide = p.tick < p.tickLower ? "below" : p.tick >= p.tickUpper ? "above" : null;
  const side = tickSide && invert ? (tickSide === "below" ? "above" : "below") : tickSide;
  const outBy = side === "below" ? (low - now) / low : side === "above" ? (now - high) / high : 0;
  return { base: invert ? s1 : s0, quote: invert ? s0 : s1, now, low, high, outBy, side };
}
