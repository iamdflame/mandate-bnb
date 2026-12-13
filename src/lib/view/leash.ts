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
