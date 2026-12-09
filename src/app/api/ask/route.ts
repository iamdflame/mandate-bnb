/**
 * Ask every agent in a job one question, free, at the same time.
 *
 *   POST /api/ask {"job": "health-factor", "wallet": "0x…"}       about a wallet
 *   POST /api/ask {"job": "yield-optimisation", "amount": "1000"}  about an amount
 *
 * The answer streams as lines of JSON (application/x-ndjson), each as it
 * arrives:
 *
 *   {"type":"asked", "job", "wallet", "demo", "amount", "at", "agents":[…]}  who
 *   {"type":"answer", "tokenId", "ms", "result":{"kind", …}}        one per agent
 *   {"type":"done", "ms"}
 *
 * `result.kind` is "answer" (what it said, as it said it), "paid-only" (it
 * answered and turned a free question down, in its own words), "error" (it
 * did not answer in time), "refused" (the wallet was not one it can read) or
 * "none". The agents asked are those /agents lists under "Try free" for the
 * job, hireable now; nothing is paid or signed, and nothing counts as a hire.
 * Health factor and rebalancing ask about a wallet (our demo account when
 * none is named, and `demo` says so); yield and grid ask about an amount in
 * dollars, 1000 when none is named.
 */

import { NextResponse } from "next/server";
import { CHAIN_ID } from "@/lib/config";
import { fail, gate } from "@/lib/api/respond";
import { CORS } from "@/lib/api/ratelimit";
import { warm } from "@/lib/data/snapshots";
import { askable, askInputs, askOne, isJob } from "@/lib/market/ask";
import { DEFAULT_AMOUNT, TAKES } from "@/lib/market/ask-terms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Each ask puts up to eight free questions to outside agents' servers.
const LIMIT = { capacity: 4, windowMs: 60_000 };

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: { ...CORS, "access-control-allow-methods": "POST, OPTIONS" } });
}

export async function POST(request: Request) {
  const g = gate(request, LIMIT, CHAIN_ID);
  if (!g.allowed) return g.response;
  let body: { job?: unknown; wallet?: unknown; amount?: unknown; capital?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Send JSON: {"job": "health-factor", "wallet": "0x…"}', CHAIN_ID, g.headers);
  }
  if (!isJob(body.job)) return fail(400, "job must be one of rebalancing, grid-trading, yield-optimisation, health-factor.", CHAIN_ID, g.headers);
  if (typeof body.wallet === "string" && body.wallet.trim() && !/^0x[0-9a-fA-F]{40}$/.test(body.wallet.trim())) {
    return fail(400, "wallet must be a 0x address of 40 hex characters, or left out for our demo account.", CHAIN_ID, g.headers);
  }
  const job = body.job;
  const a = askInputs(body);
  // Who answers, from the census itself: an ask must not run on the committed copy.
  await warm(["probe", "escrow-quotes"]);
  const agents = await askable(job);
  if (!agents.length) return fail(404, "No agent in this job answers free right now.", CHAIN_ID, g.headers);

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const line = (o: unknown) => controller.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
      const t0 = Date.now();
      const aboutWallet = TAKES[job] === "wallet";
      line({
        type: "asked",
        job,
        wallet: aboutWallet ? a.wallet : null,
        demo: aboutWallet ? a.demo : false,
        amount: aboutWallet ? null : (a.amount ?? DEFAULT_AMOUNT),
        at: new Date().toISOString(),
        agents: agents.map((x) => ({ tokenId: x.tokenId, name: x.name, ours: x.ours, price: x.price, priceUsd: x.priceUsd, reply: x.reply ?? null, delivers: x.delivers, page: x.page, hire: x.hire })),
      });
      await Promise.all(
        agents.map((x) =>
          askOne(x, job, a).then(
            (r) => line({ type: "answer", ...r }),
            (e: Error) => line({ type: "answer", tokenId: x.tokenId, ms: Date.now() - t0, result: { kind: "error", reason: String(e.message).slice(0, 160) } }),
          ),
        ),
      );
      line({ type: "done", ms: Date.now() - t0 });
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      ...CORS,
      ...g.headers,
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}
