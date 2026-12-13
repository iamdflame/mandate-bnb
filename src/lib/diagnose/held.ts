/**
 * Our agents that cannot act on a wallet right now, in their own records' words.
 *
 * /diagnose on the demo account recommended "Hire Mandate Range-1" for its
 * out-of-range positions while Range-1's own latest run said it could not open
 * a new range there: RecipientBound's lifetime USDT cap is spent (13 Dec). Our
 * four act on the demo account and nowhere else, so on that account their
 * newest run decides: one that names a limit it would have to cross, a last
 * attempt that did not land, or a leash it cannot act through, is left out of
 * the recommendation, and the page says why. A later run that can act puts it
 * back. On any other wallet they are not at work, and nothing is held.
 */

import type { HouseRun } from "@/lib/house/runs";
import { houseActivity } from "@/lib/house/runs";
import { referenceRegistrations } from "@/lib/house";
import { DEMO_ADDRESS } from "@/lib/demo";
import { needOf } from "@/lib/scenes/state";

type Run = Pick<HouseRun, "mode" | "outcome" | "reason" | "readings" | "txs" | "at">;

/** Why its newest run says it cannot act, from that run alone, or null when it can. Pure, for tests. */
export function cannotAct(run: Run | null): string | null {
  if (!run) return null;
  // A limit it stopped at: a spent cap, a used allowance, no cash to act with (the scenes' "needs you").
  const need = needOf(run);
  if (need) return need.limit;
  if (run.mode === "live" && run.outcome === "failed") return `its last attempt did not land: ${run.reason}`;
  // A leash it cannot act through, or the stop after failures (lib/house/run writes these as skipped turns).
  if (run.outcome === "skipped" && /cannot act|^Stopped after/.test(run.reason)) return run.reason;
  return null;
}

/**
 * Our agents held on this wallet, by token id, with the reason. Empty for any
 * wallet but the demo account, and when the runs cannot be read: the page
 * then recommends as the hire law alone says, as it always did.
 */
export async function heldOn(wallet: string, read: () => Promise<Record<string, { last: Run | null }>> = houseActivity): Promise<Map<string, string>> {
  const held = new Map<string, string>();
  if (wallet.trim().toLowerCase() !== DEMO_ADDRESS.toLowerCase()) return held;
  const runs = await read().catch(() => ({}) as Record<string, { last: Run | null }>);
  const regs = referenceRegistrations();
  for (const [slug, r] of Object.entries(runs)) {
    const why = cannotAct(r.last);
    const tokenId = regs[slug]?.tokenId;
    if (why && tokenId) held.set(tokenId, why);
  }
  return held;
}
