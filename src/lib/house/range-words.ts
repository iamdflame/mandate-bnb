/**
 * Where BNB's price sits against a position's range, in prices a person
 * reads, never in ticks: the same terms /diagnose words it in.
 *
 * The WBNB/USDT pool Range-1 keeps has USDT as token0 and WBNB as token1, so
 * a tick prices WBNB per USDT as 1.0001^tick and BNB in USDT is its inverse:
 * a higher tick is a lower BNB price.
 */

/** BNB's price in USDT at a tick of that pool. */
export const bnbAtTick = (tick: number): number => Math.pow(1.0001, -tick);

const usd = (n: number): string => (n >= 100 ? n.toFixed(1) : n >= 1 ? n.toFixed(2) : n.toPrecision(3));

/** "BNB is at 452.9 USDT, below its range of 776.6 to 793.1 USDT"; ticks are half-open, [lower, upper). */
export function bnbAgainstRange(tick: number, lower: number, upper: number): string {
  const now = bnbAtTick(tick);
  const low = bnbAtTick(upper);
  const high = bnbAtTick(lower);
  const where = tick >= upper ? "below" : tick < lower ? "above" : "inside";
  return `BNB is at ${usd(now)} USDT, ${where} its range of ${usd(low)} to ${usd(high)} USDT`;
}

/** A tick range as BNB prices, "430.5 to 476.0 USDT". */
export function bnbRangeText(lower: number, upper: number): string {
  return `${usd(bnbAtTick(upper))} to ${usd(bnbAtTick(lower))} USDT`;
}
