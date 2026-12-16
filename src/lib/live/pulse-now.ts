/**
 * The market's pulse, read now: every listed agent's last call and our
 * agents' latest turn, clock and last action (lib/view/pulse). One reading
 * for GET /api/v1/pulse and for the front door's first paint, so the page
 * and the poll that follows it never disagree.
 *
 * Throws MarketNotHeld when the market's readings are not held; a crew or
 * graveyard read that fails is null, never empty.
 */

import { live } from "@/lib/data/live";
import { listings } from "@/lib/market/listing";
import { PRED, cardPriceUsd } from "@/lib/market/catalogue";
import { isHouse } from "@/components/builders/house";
import { crewNow, latestNow, CREW } from "@/lib/live/hub";
import { viewGraveCounts } from "@/lib/view/trust";
import { pulseOf, type Pulse, type PulseCrewIn } from "@/lib/view/pulse";
import { withTimeout } from "@/lib/cache";

export async function pulseNow(): Promise<Pulse> {
  await live([], { market: true });
  const [states, latest, graves] = await Promise.all([
    withTimeout(crewNow(), 6_000).catch(() => null),
    withTimeout(latestNow(), 6_000).catch(() => null),
    viewGraveCounts().catch(() => null),
  ]);
  const crew: PulseCrewIn[] | null = states
    ? CREW.map((slug) => {
        const s = states[slug];
        return { slug, pose: s.pose, why: s.why, late: s.late, nextDue: s.nextDue, lastAction: s.lastAction, latest: latest?.[slug] ?? null };
      })
    : null;
  return pulseOf({
    now: new Date(),
    agents: listings().map((l) => {
      const p = l.probe as (typeof l.probe & { lastAnsweredAt?: string; misses?: number }) | null;
      return {
        tokenId: l.tokenId,
        category: l.category,
        ours: isHouse(l.tokenId),
        hireable: PRED.hireable(l),
        liveness: l.liveness,
        at: p?.at ?? null,
        answered: p?.answered ?? null,
        lastAnsweredAt: p?.lastAnsweredAt ?? null,
        misses: p?.misses ?? null,
        latencyMs: p?.latencyMs ?? null,
        priceUsd: cardPriceUsd(l),
      };
    }),
    crew,
    graves: graves ? { took: graves.took, refused: graves.theirs?.refused ?? graves.refused, ours: graves.ours } : null,
  });
}
