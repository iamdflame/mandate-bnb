/**
 * Which agents a wallet could hire for what the diagnosis found.
 *
 * A finding is filed under the job that fixes it: a range the price has left
 * under rebalancing, a thin health factor under health factor, idle stablecoins
 * under yield. For each job the wallet needs, this returns the agents the hire
 * law says a buyer could hire right now, the same set /agents shows under
 * "Hireable", best first. An agent that answers but cannot be hired is counted,
 * never recommended; nor is one of ours whose own record says it cannot act
 * on this very wallet (lib/diagnose/held), which is named with its reason.
 */

import type { Category } from "@/lib/config";
import { applyQuery, EMPTY } from "@/lib/market/catalogue";
import type { Listing } from "@/lib/market/listing";

export interface CategoryAgents {
  category: Category;
  /** Hireable now, best first, any held on this wallet left out. */
  hireable: Listing[];
  /** How many hireable there are in all, beyond the few shown, as /agents counts them: the held ones too. */
  total: number;
  /** Answering in an agent protocol, whether or not they can be hired. */
  answering: number;
  /** Hireable, but already at work on this wallet and unable to act there now: left out, with the reason. */
  held: { tokenId: string; name: string; reason: string }[];
}

export function agentsFor(needed: Category[], all: Listing[], per = 3, held: ReadonlyMap<string, string> = new Map()): CategoryAgents[] {
  return needed.map((category) => {
    const ready = applyQuery(all, { ...EMPTY, category, hireable: true }).shown;
    const hireable = ready.filter((l) => !held.has(l.tokenId));
    const answering = all.filter((l) => l.category === category && l.liveness === "live").length;
    return {
      category,
      hireable: hireable.slice(0, per),
      // The job's page lists every one of them, so "see all N" counts every one.
      total: ready.length,
      answering,
      held: ready.filter((l) => held.has(l.tokenId)).map((l) => ({ tokenId: l.tokenId, name: l.name, reason: held.get(l.tokenId)! })),
    };
  });
}
