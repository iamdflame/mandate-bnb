/**
 * The rows lib/view/paid-work counts from: escrowed jobs opened through
 * MANDATE, paid x402 calls, and every job funded on BNB Chain's ERC-8183
 * kernel. Three small reads (a few hundred rows each), kept five minutes,
 * because the page and /api/v1/report ask for them on every render.
 *
 * Throws when the books cannot be read: an unread record is not an empty one.
 */

import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";
import { listPaidCalls } from "@/lib/market/paid-calls";
import { isTeam } from "@/lib/team";
import { paidWorkOf, type PaidWork } from "@/lib/view/paid-work";

let held: { at: number; work: PaidWork } | null = null;

export async function readPaidWork(): Promise<PaidWork> {
  if (held && Date.now() - held.at < 5 * 60_000) return held.work;
  if (!pg) throw new Error("no database on this deployment");
  await ensureTables();
  const [jobs, kernel, calls] = await Promise.all([
    pg`select job_id, client, status, budget, created_at from escrow_jobs` as unknown as Promise<{ job_id: string; client: string; status: string; budget: string; created_at: Date | string }[]>,
    pg`select job_id, client, provider, amount, status, at from kernel_jobs` as unknown as Promise<{ job_id: string; client: string; provider: string; amount: string; status: string | null; at: Date | string }[]>,
    // The 500 most recent calls (lib/market/paid-calls): every paid call so far, 348 on 18 Dec.
    listPaidCalls(),
  ]);
  const iso = (d: Date | string) => new Date(d).toISOString();
  const work = paidWorkOf({
    jobs: jobs.map((j) => ({ jobId: j.job_id, client: j.client, status: j.status, amount: j.budget, at: iso(j.created_at) })),
    calls: calls.map((c) => ({ payer: c.payer, paid: c.paid, sponsored: c.sponsored, delivered: c.delivered, asset: c.asset, amount: c.amount, at: c.at })),
    kernel: kernel.map((k) => ({ jobId: k.job_id, client: k.client, provider: k.provider, amount: k.amount, status: k.status, at: iso(k.at) })),
    now: Date.now(),
    team: isTeam,
  });
  held = { at: Date.now(), work };
  return work;
}
