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
import { MarketNotHeld } from "@/lib/data/live";
import { pulseNow } from "@/lib/live/pulse-now";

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
  let pulse;
  try {
    pulse = await pulseNow();
  } catch (e) {
    if (e instanceof MarketNotHeld) return fail(503, e.message, CHAIN_ID, { "retry-after": "10" });
    throw e;
  }
  return ok(pulse, { chainId: CHAIN_ID }, { ...g.headers, ...CACHE });
}
