"use client";

import { track } from "@/lib/ops/funnel-client";

const counted = new Set<string>();

/**
 * Tells us of the funded job, so our agent delivers it and the desk shows it.
 * Retried: our node can be a block behind the buyer's wallet and answer that
 * the funding is not on chain yet, and a job we never hear about is one a
 * buyer paid for and waits on until it lapses.
 */
export async function recordJob(body: string, tokenId: string): Promise<boolean> {
  for (let i = 0; i < 6; i++) {
    const r = await fetch("/api/escrow/jobs", { method: "POST", headers: { "content-type": "application/json" }, body }).catch(() => null);
    if (r?.ok) {
      // A funded job counts once toward the hire funnel, however often it is recorded.
      const id = (JSON.parse(body) as { jobId?: string }).jobId ?? body;
      if (!counted.has(id)) track("funded", tokenId);
      counted.add(id);
      return true;
    }
    // A plain refusal will not change on a retry; not-found-yet, too-many and server errors can.
    if (r && r.status >= 400 && r.status < 500 && r.status !== 404 && r.status !== 429) return false;
    await new Promise((ok) => setTimeout(ok, 3_000));
  }
  return false;
}
