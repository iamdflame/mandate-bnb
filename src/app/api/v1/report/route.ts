/**
 * The state of agents on BNB Smart Chain, as data: the figures /report shows.
 *
 *   GET /api/v1/report
 *
 * Registered, listed under each job, answering, hireable, why the rest cannot
 * be hired, outside buyers' escrowed jobs by week, and how the hireable agents
 * answer. A figure that could not be read is null, never zero.
 */

import { NextResponse } from "next/server";
import { CHAIN_ID } from "@/lib/config";
import { gate, ok } from "@/lib/api/respond";
import { CORS } from "@/lib/api/ratelimit";
import { live } from "@/lib/data/live";
import { stateReport } from "@/lib/view/report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LIMIT = { capacity: 30, windowMs: 60_000 };

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: { ...CORS, "access-control-allow-methods": "GET, OPTIONS" } });
}

export async function GET(request: Request) {
  const g = gate(request, LIMIT, CHAIN_ID);
  if (!g.allowed) return g.response;
  await live();
  return ok(await stateReport(), { chainId: CHAIN_ID }, g.headers);
}
