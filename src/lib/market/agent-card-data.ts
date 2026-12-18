/**
 * What an agent's share card and its badge say, read once, the same way, so
 * the two can never disagree: whether it can be hired now and how it is paid,
 * its pose, its check, its paid record on BNB Chain's escrow.
 *
 * `live` throws when the market is not held: the caller then fails, so a
 * crawler or a README gets an error to try again, never a guess.
 */

import { isHouse } from "@/components/builders/house";
import { withTimeout } from "@/lib/cache";
import { latestConformance } from "@/lib/conformance/run";
import { findAgent } from "@/lib/data/agents";
import { live } from "@/lib/data/live";
import { kernelRecordFor } from "@/lib/escrow/kernel-record";
import { hirePath } from "@/lib/market/hire-law";
import { hireCounts } from "@/lib/market/hires";
import { listingFor } from "@/lib/market/listing";
import { agentCardOf, type Card, type CardIn } from "@/lib/view/agent-card";

export interface AgentCardData {
  card: Card;
  category: string | null;
  ours: boolean;
  kernel: CardIn["kernel"];
}

/** Null when no agent of that id is listed here. */
export async function readAgentCard(tokenId: string): Promise<AgentCardData | null> {
  await live([], { market: true });
  const hc = await hireCounts();
  const hires = hc.byTokenId.get(tokenId) ?? 0;
  const l = listingFor(tokenId, hires, (hc.settled.get(tokenId) ?? 0) + hires);
  if (!l) return null;
  const verdict = hirePath(l);
  const conf = ((await withTimeout(latestConformance().catch(() => null), 4_000)) ?? null)?.get(tokenId) ?? null;
  const k = l.kernel ?? kernelRecordFor(l.tokenId, l.escrowQuote?.provider);
  const kernel = k ? { delivered: k.delivered, decided: k.decided, buyers: k.buyers, agents: k.agents } : null;
  const ours = isHouse(tokenId);
  const card = agentCardOf({
    tokenId,
    name: l.name ?? findAgent(tokenId)?.name ?? null,
    category: l.category,
    ours,
    ok: verdict.ok,
    short: verdict.short,
    reason: verdict.reason,
    answeredMinutesAgo: verdict.answeredMinutesAgo,
    checked: conf?.verdict ?? null,
    priceLabel: l.priceLabel,
    // A price per call when it has one (ours list escrow first, hire-law), else how the first rail pays.
    rail: verdict.rails.some((r) => r.kind === "x402") ? "x402" : ((verdict.rails[0]?.kind as "escrow" | "mandate" | undefined) ?? null),
    kernel,
    at: new Date(),
  });
  return { card, category: l.category, ours, kernel };
}
