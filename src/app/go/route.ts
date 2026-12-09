/**
 * The home page's one box, routed.
 *
 *   /go?q=protect my venus loan   that job's agents, ready to hire first
 *   /go?q=0x…                     what needs doing in that wallet
 *   /go?q=344123                  that agent
 *   /go?q=7546488                 that PancakeSwap position
 *
 * Agent ids are six digits or fewer (the registry is past 422,000); position
 * ids on PancakeSwap V3 are seven and more. A plain GET with a redirect, so
 * the box works with no JavaScript and every answer is a link.
 *
 * Words that plainly mean one of the four jobs open that job's page, with the
 * agents that can be hired now first and the words shown back ("asked"). They
 * used to open a text search across every agent, hireable or not: 141 results
 * for "protect my Venus loan", and on a phone not one of them on the first
 * screen (9 Dec). Anything else is searched as text, names included.
 */

import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { intentOf } from "@/lib/market/intent";

export const runtime = "nodejs";

export function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin), 303);
  if (!q) return to("/agents");
  if (isAddress(q)) return to(`/diagnose?q=${q}`);
  if (/^#?\d{1,6}$/.test(q)) return to(`/agents/${q.replace("#", "")}`);
  if (/^#?\d{7,12}$/.test(q)) return to(`/diagnose?q=${q.replace("#", "")}`);
  const intent = intentOf(q);
  if (intent) return to(`/agents?category=${intent.category}&asked=${encodeURIComponent(q.slice(0, 120))}`);
  return to(`/agents?q=${encodeURIComponent(q)}`);
}
