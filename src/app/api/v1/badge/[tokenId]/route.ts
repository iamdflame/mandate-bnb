/**
 * An agent's live badge, for its builder's README or site.
 *
 *   GET /api/v1/badge/344123          an SVG: Mandate, ready to hire or not, its paid record
 *
 * Linked to its page with ?utm_source=badge (see /check), so the visits a
 * badge brings are counted by source. The CDN keeps it an hour, and serves
 * the last one for a day while a fresh one is read, so a README's every view
 * does not reach the database. A market that is not held answers 503 and is
 * not kept: an image host tries again rather than caching a guess.
 */

import { readAgentCard } from "@/lib/market/agent-card-data";
import { badgeSvg } from "@/lib/view/badge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KEEP = "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";

function svg(body: string, status: number, cache: string) {
  return new Response(body, { status, headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": cache, "access-control-allow-origin": "*" } });
}

export async function GET(_request: Request, { params }: { params: Promise<{ tokenId: string }> }) {
  const tokenId = (await params).tokenId.replace(/\.svg$/, "");
  if (!/^\d{1,20}$/.test(tokenId)) return svg(badgeSvg({ tone: null, kernel: null }), 404, KEEP);
  const got = await readAgentCard(tokenId).catch(() => undefined);
  if (got === undefined) return new Response("The market could not be read just now; try again shortly.", { status: 503, headers: { "cache-control": "no-store" } });
  if (!got) return svg(badgeSvg({ tone: null, kernel: null }), 404, KEEP);
  return svg(badgeSvg({ tone: got.card.state.tone, kernel: got.kernel }), 200, KEEP);
}
