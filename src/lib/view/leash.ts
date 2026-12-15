/**
 * The leash's limits as the wizard checks them, one field at a time (/leash).
 *
 * The wizard used to answer any bad limit with one grey 13 px sentence under
 * all three fields ("Set a budget, a daily cap between 0.01 and 100 USDT,
 * and 1 to 30 days"), so a person could not tell which number was wrong
 * (13 Dec). This names the field and what it needs, with the same bounds the
 * server grants within (LIMITS in lib/leash/policy; a test holds them equal).
 * A value that is not a plain number is refused here too: the budget becomes
 * an approval amount, and "1e3" or "0x10" is not one.
 *
 * Pure, so the wizard and the tests read the same words.
 */

export const LIMIT_BOUNDS = { minDailyUsdt: 0.01, maxDailyUsdt: 100, minDays: 1, maxDays: 30 } as const;

export type LimitField = "budget" | "daily" | "days";

const plain = (s: string) => /^\d+(\.\d+)?$/.test(s);

/** What is wrong with the limits as typed, and the field to fix; null when they are within bounds. */
export function limitProblem(budget: string, daily: string, days: string): { field: LimitField; words: string } | null {
  const b = Number(budget);
  const d = Number(daily);
  const n = Number(days);
  if (!plain(budget) || !(b > 0)) return { field: "budget", words: "Set a budget above 0 USDT, as a plain number such as 1 or 2.5." };
  if (!plain(daily) || !(d >= LIMIT_BOUNDS.minDailyUsdt && d <= LIMIT_BOUNDS.maxDailyUsdt)) {
    return { field: "daily", words: `Set a daily cap from ${LIMIT_BOUNDS.minDailyUsdt} to ${LIMIT_BOUNDS.maxDailyUsdt} USDT.` };
  }
  if (!plain(days) || !(n >= LIMIT_BOUNDS.minDays && n <= LIMIT_BOUNDS.maxDays)) {
    return { field: "days", words: `Set ${LIMIT_BOUNDS.minDays} to ${LIMIT_BOUNDS.maxDays} days.` };
  }
  if (d > b) return { field: "daily", words: `The daily cap cannot be more than the ${budget} USDT budget. Lower the cap or raise the budget.` };
  return null;
}

/*
  What the passkey wallet must hold in BNB before Grant.

  The wizard asked for a flat 0.002 BNB, "the relay and the registry's fee",
  but a new wallet pays the KeyStore's fee twice: once when its first action
  (the Venus approval) records the passkey, and again when the grant records
  the agent's key. On 14 Dec the fee was 0.00111 BNB: the approval took
  0.00116 of the 0.002 (tx 0xb208c652…), left 0.00084, and the relay refused
  the grant with only "An error occurred while executing calls." The fee is
  read from the chain and counted once per key still to be recorded.
*/

/** The relay's charge for one of the wallet's own transactions, with room: 0.000051 BNB was measured for the approval on 14 Dec. */
export const RELAY_PER_TX = 100_000_000_000_000n;
/** Used when the registry's fee could not be read: above the 0.00111 BNB it charged on 14 Dec, so a failed read asks for more, never less. */
export const FEE_FALLBACK = 1_500_000_000_000_000n;

export interface BnbNeed {
  /** Below this the grant fails: each key still to record, and the relay for each transaction left. */
  grant: bigint;
  /** What to ask for: the grant, plus the agent's own relay fees for the whole term (a day when no term is given), so a 7-day leash is not funded for one (R2). */
  ask: bigint;
  /** How many keys the registry will still charge for: 2 on a new wallet, 1 once the passkey is recorded. */
  keys: 1 | 2;
}

export function bnbNeed(o: { fee: bigint | null; passkeyRecorded: boolean; approveNeeded: boolean; agentDay: bigint; days?: number }): BnbNeed {
  const keys = o.passkeyRecorded ? 1 : 2;
  const grant = (o.fee ?? FEE_FALLBACK) * BigInt(keys) + RELAY_PER_TX * (o.approveNeeded ? 2n : 1n);
  const term = o.days && Number.isFinite(o.days) && o.days >= 1 ? BigInt(Math.min(30, Math.ceil(o.days))) : 1n;
  return { grant, ask: grant + o.agentDay * term, keys };
}

/** A BNB amount in wei as words, rounded up to 4 decimals so a top-up is never short. */
export function bnbUp(wei: bigint): string {
  const step = 100_000_000_000_000n;
  const n = wei <= 0n ? 0n : (wei + step - 1n) / step;
  return (Number(n) / 10_000).toString();
}
