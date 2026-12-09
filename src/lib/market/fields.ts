/**
 * How the hire drawer words what an agent needs: a field's name as a person
 * reads it, the question the fields answer, and a price in dollars. Pure, so
 * the browser and the tests share it.
 */

import type { CallInput } from "@/lib/market/inputs";

/** A dollar price: at least two decimals, more only where a small charge needs them. */
export function dollars(n: number): string {
  if (!Number.isFinite(n)) return "";
  if (n === 0) return "Free";
  const decimals = n.toFixed(4).replace(/0+$/, "").split(".")[1]?.length ?? 0;
  return `$${n.toFixed(Math.max(2, decimals))}`;
}

const WORD: Record<string, string> = { apy: "APY", apr: "APR", lp: "LP", bnb: "BNB", usd: "USD", usdt: "USDT", id: "ID", hf: "health factor", tvl: "TVL" };

/**
 * A field as a person reads it: capitalUsd is "Capital (USD)", bandPct
 * "Band (%)". The seller's own description sits under it unchanged.
 */
export function labelOf(i: Pick<CallInput, "name" | "kind">): string {
  if (i.kind === "wallet") return "Wallet address";
  if (i.kind === "position") return "Position number";
  let unit = "";
  let base = i.name;
  const units: [RegExp, string][] = [
    [/_?usd$/i, " (USD)"],
    [/_?(pct|percent)$/i, " (%)"],
    [/_?bnb$/i, " (BNB)"],
  ];
  for (const [re, u] of units) {
    if (re.test(base) && base.replace(re, "")) {
      base = base.replace(re, "");
      unit = u;
      break;
    }
  }
  const words = base
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w) => WORD[w] ?? w)
    .join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1) + unit;
}

/** The question the fields answer. */
export function askFor(inputs: Pick<CallInput, "kind" | "required">[]): string {
  const asked = inputs.filter((i) => i.required);
  const of = asked.length ? asked : inputs;
  if (of.every((i) => i.kind === "wallet")) return "Which wallet should it look at?";
  if (of.every((i) => i.kind === "position")) return "Which position should it look at?";
  if (of.every((i) => i.kind === "wallet" || i.kind === "position")) return "Which wallet or position should it look at?";
  return "What should it work on?";
}
