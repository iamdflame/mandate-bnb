/**
 * The market's pulse: every listed agent's last call, and our agents' latest
 * turn, clock and last action, in one compact read (lib/view/pulse).
 *
 *   GET /api/v1/pulse
 *
 * Read through the market's own readings, never the crawl committed with the
 * build. Cached at the edge for 30 seconds; a live view polls it and plays the
 * newest census round at its real offsets.
 */

import { CHAIN_ID } from "@/lib/config";
import { gate, ok, preflight, fail } from "@/lib/api/respond";
import { live, MarketNotHeld } from "@/lib/data/live";
import { listings } from "@/lib/market/listing";
import { PRED, cardPriceUsd } from "@/lib/market/catalogue";
import { isHouse } from "@/components/builders/house";
import { crewNow, latestNow, CREW } from "@/lib/live/hub";
import { viewGraveCounts } from "@/lib/view/trust";
import { pulseOf, type PulseCrewIn } from "@/lib/view/pulse";
import { withTimeout } from "@/lib/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const LIMIT = { capacity: 60, windowMs: 60_000 };
const CACHE = { "cache-control": "public, s-maxage=30, stale-while-revalidate=120" };

export function OPTIONS() {
  return preflight();
}

export async function GET(request: Request) {
  const g = gate(request, LIMIT, CHAIN_ID);
  if (!g.allowed) return g.response;
  try {
    await live([], { market: true });
  } catch (e) {
    if (e instanceof MarketNotHeld) return fail(503, e.message, CHAIN_ID, { "retry-after": "10" });
    throw e;
  }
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
  const pulse = pulseOf({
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
  return ok(pulse, { chainId: CHAIN_ID }, { ...g.headers, ...CACHE });
}
