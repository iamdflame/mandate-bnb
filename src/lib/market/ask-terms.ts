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

/** The question, after "about the wallet you name:" or "about the amount you name:". */
export const QUESTION: Record<Category, string> = {
  "health-factor": "the health factor of its Venus loan, the price that would liquidate it, and what to repay",
  rebalancing: "whether its PancakeSwap V3 positions are in range, and how to re-centre them",
  "yield-optimisation": "where that much USDT earns the most on BNB Smart Chain now",
  "grid-trading": "a WBNB/USDT grid for that capital, with both bounds 8% either side of the price now",
};
