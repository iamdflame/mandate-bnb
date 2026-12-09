/**
 * Try an agent free, before paying: its own endpoint, asked exactly the task
 * a paid job would carry.
 *
 *   POST /api/try {"tokenId": "341556", "inputs": {"wallet": "0x…"}}
 *
 * Agents built on BNB's agent SDK often answer a plain A2A message for free;
 * this asks it on the buyer's behalf (browsers cannot call most agents'
 * servers directly) and hands back what it said. Nothing is paid or signed.
 * An agent that only answers paid jobs is said to, rather than shown an error.
 *
 * Our own four agents answer free here too: the same service a paid job runs,
 * about the wallet the buyer names, or the demo account when they name none.
 * A free try is for seeing the work before paying; it is not a hire and never
 * counts toward Set and Earn. The asking itself lives in `lib/market/try`,
 * shared with /api/ask, which puts one question to every agent in a job.
 */

import { NextResponse } from "next/server";
import { CHAIN_ID } from "@/lib/config";
import { fail, gate, ok } from "@/lib/api/respond";
import { CORS } from "@/lib/api/ratelimit";
import { tryAgent, tryInputs } from "@/lib/market/try";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const LIMIT = { capacity: 6, windowMs: 60_000 };

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: { ...CORS, "access-control-allow-methods": "POST, OPTIONS" } });
}

export async function POST(request: Request) {
  const g = gate(request, LIMIT, CHAIN_ID);
  if (!g.allowed) return g.response;
  let body: { tokenId?: unknown; inputs?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Send JSON: {"tokenId": "…", "inputs": {}}', CHAIN_ID, g.headers);
  }
  const tokenId = typeof body.tokenId === "string" && /^\d{1,12}$/.test(body.tokenId) ? body.tokenId : null;
  if (!tokenId) return fail(400, "tokenId must be an ERC-8004 id.", CHAIN_ID, g.headers);
  const r = await tryAgent(tokenId, tryInputs(body.inputs));
  switch (r.kind) {
    case "answer":
      return ok({ free: true, task: r.task, answer: r.answer }, { chainId: CHAIN_ID }, g.headers);
    case "paid-only":
      return ok({ free: false, reason: r.reason, task: r.task }, { chainId: CHAIN_ID }, g.headers);
    case "refused":
      return fail(400, r.reason, CHAIN_ID, g.headers);
    case "none":
      return fail(404, r.reason, CHAIN_ID, g.headers);
    case "error":
      return fail(502, r.reason, CHAIN_ID, g.headers);
  }
}
