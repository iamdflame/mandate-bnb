/**
 * What an ask puts to a job's agents, shared by the page and /api/ask: a
 * question about a wallet (health factor, LP ranges) or about an amount
 * (where it earns most, a grid for it). Pure, so the browser reads it too.
 */
import type { Category } from "@/lib/config";

export const TAKES: Record<Category, "wallet" | "amount"> = {
  "health-factor": "wallet",
  rebalancing: "wallet",
  "yield-optimisation": "amount",
  "grid-trading": "amount",
};

/** The amount asked about when none is named, in US dollars. */
export const DEFAULT_AMOUNT = "1000";

/**
 * The count over the ask, and, when the marketplace's Try free tab counts
 * more, why: an agent we pay to call is left out so asking spends nothing,
 * and a job asks at most `max`. Both numbers from one reading (lib/market/ask).
 */
export function freeLine(c: { free: number; asked: number; paidFor: number; overCap: number }, max: number): { claim: string; why: string | null } {
  const claim = `${c.asked} ${c.asked === 1 ? "agent answers" : "agents answer"} free across the four jobs, from our calls in the last day.`;
  if (c.free <= c.asked) return { claim, why: null };
  const reasons = [
    c.paidFor ? `${c.paidFor === 1 ? "one" : c.paidFor} we pay to call, which an ask leaves out so that asking spends nothing` : null,
    c.overCap ? `${c.overCap} past the ${max} an ask puts its question to in one job` : null,
  ].filter((r): r is string => r !== null);
  return { claim, why: reasons.length ? `The marketplace's Try free tab counts ${c.free}: it adds ${reasons.join(", and ")}.` : `The marketplace's Try free tab counts ${c.free}.` };
}

/** The question, after "about the wallet you name:" or "about the amount you name:". */
export const QUESTION: Record<Category, string> = {
  "health-factor": "the health factor of its Venus loan, the price that would liquidate it, and what to repay",
  rebalancing: "whether its PancakeSwap V3 positions are in range, and how to re-centre them",
  "yield-optimisation": "where that much USDT earns the most on BNB Smart Chain now",
  "grid-trading": "a WBNB/USDT grid for that capital, with both bounds 8% either side of the price now",
};
