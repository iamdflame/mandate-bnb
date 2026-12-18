/**
 * The hire funnel's counter.
 *
 *   POST /api/v1/funnel {"step": "open" | "try" | "funded" | "paid", "tokenId": "344119", "source": "x.com"}
 *   POST /api/v1/funnel {"step": "visit", "path": "/agents/*", "source": "x.com", "back": false}
 *   POST /api/v1/funnel {"step": "connect", "source": "x.com"}
 *
 * Visits and connects come from every page (lib/ops/funnel-client), so the
 * weekly funnel runs from arrival to paid hire, by source (18 Dec).
 *
 * Sent by the hire drawer (lib/ops/funnel-client) so the promotion report can
 * say how many visitors open a hire, try an agent free and pay, by where they
 * came from. A count per day, nothing else; crawlers and floods are dropped.
 */

import { NextResponse } from "next/server";
import { CHAIN_ID } from "@/lib/config";
import { gate } from "@/lib/api/respond";
import { BOT, FUNNEL_STEPS, countConnect, countStep, countVisit, countedHost, type FunnelStep } from "@/lib/ops/arrivals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMIT = { capacity: 30, windowMs: 60_000 };

export async function POST(request: Request) {
  const g = gate(request, LIMIT, CHAIN_ID);
  if (!g.allowed) return new NextResponse(null, { status: 429, headers: g.headers });
  if (BOT.test(request.headers.get("user-agent") ?? "")) return new NextResponse(null, { status: 204 });
  // Sent from a deployment's own address, not the site: our testing, not a visitor.
  if (!countedHost(request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host)) return new NextResponse(null, { status: 204 });
  let body: { step?: unknown; tokenId?: unknown; source?: unknown; path?: unknown; back?: unknown };
  try {
    // sendBeacon may label its body text/plain; it is JSON either way.
    body = JSON.parse(await request.text());
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const source = typeof body.source === "string" && /^[a-z0-9._/-]{1,170}$/.test(body.source) ? body.source : "unknown";
  if (body.step === "visit") {
    // The landing page as lib/ops/source landingPath files it: "/", "/check", "/agents/*".
    const path = typeof body.path === "string" && /^\/([a-z0-9._-]{1,30}(\/\*)?)?$/.test(body.path) ? body.path : null;
    if (!path) return new NextResponse(null, { status: 400 });
    await countVisit(path, source, body.back === true);
    return new NextResponse(null, { status: 204 });
  }
  if (body.step === "connect") {
    await countConnect(source);
    return new NextResponse(null, { status: 204 });
  }
  const step = FUNNEL_STEPS.find((s) => s === body.step) as FunnelStep | undefined;
  // A testnet agent comes as "97:<id>" (components/x/TestnetHire); refused until 18 Dec, so testnet steps went uncounted.
  const tokenId = typeof body.tokenId === "string" && /^(97:)?\d{1,12}$/.test(body.tokenId) ? body.tokenId : null;
  if (!step || !tokenId) return new NextResponse(null, { status: 400 });
  await countStep(step, tokenId, source);
  return new NextResponse(null, { status: 204 });
}
