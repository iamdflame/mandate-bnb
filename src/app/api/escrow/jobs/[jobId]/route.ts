/**
 * One escrowed job, as the kernel and our record have it.
 *
 *   GET /api/escrow/jobs/{jobId}
 */

import { CHAIN_ID } from "@/lib/config";
import { fail, gate, ok } from "@/lib/api/respond";
import { after } from "next/server";
import { deliver, deliverableUrl, disputeWindow, jobRow, policyOf, readJob } from "@/lib/escrow/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMIT = { capacity: 120, windowMs: 60_000 };

/** An answer as the seller gave it: JSON when it is JSON, its text otherwise. */
const readable = (s: string): unknown => {
  try {
    return JSON.parse(s) as unknown;
  } catch {
    return s;
  }
};

/** Our deliverable wraps the answer with the job and the agent ({job, agent, subject, answer, deliveredAt}): the answer is what was asked for. */
const answerOf = (d: unknown): unknown => (d && typeof d === "object" && "answer" in (d as object) ? (d as { answer: unknown }).answer : d);

export async function GET(request: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const g = gate(request, LIMIT, CHAIN_ID);
  if (!g.allowed) return g.response;
  const { jobId } = await params;
  if (!/^\d{1,12}$/.test(jobId)) return fail(400, "jobId must be the kernel's job number.", CHAIN_ID, g.headers);
  const [row, chain, window, policy] = await Promise.all([
    jobRow(jobId),
    readJob(BigInt(jobId)).catch(() => null),
    disputeWindow().catch(() => null),
    policyOf(BigInt(jobId)).catch(() => ({ disputed: null, rejectVotes: null, quorum: null, voters: null })),
  ]);
  if (!chain) return fail(503, "The escrow could not be read just now.", CHAIN_ID, g.headers);
  // An outside agent has delivered but its delivery is not read yet: read it now, after answering, rather than on the next sweep.
  if (row?.outside && !row.sellerVerified && (chain.status === "SUBMITTED" || chain.status === "COMPLETED")) {
    after(() => deliver(jobId).then(() => undefined, () => undefined));
  }
  const { deliverable: _body, sellerAnswer, sellerVerified, ...kept } = row ?? { deliverable: null, sellerAnswer: null, sellerVerified: null };
  return ok(
    {
      jobId,
      status: chain.status,
      client: chain.client,
      provider: chain.provider,
      budget: chain.budget.toString(),
      expiredAt: Number(chain.expiredAt),
      submittedAt: Number(chain.submittedAt) || null,
      // The two clocks a buyer needs (lib/view/escrow): when a delivered job pays out, and the last second it can be delivered. Null when the window was not read.
      releaseAt: window !== null && Number(chain.submittedAt) ? Number(chain.submittedAt) + Number(window) : null,
      deliverBy: window !== null ? Number(chain.expiredAt) - Number(window) : null,
      ...policy,
      deliverableHash: /^0x0{64}$/.test(chain.deliverable) ? null : chain.deliverable,
      // Ours is served here and hashes to the commitment; an outside seller's is where it says.
      deliverableUrl: row?.outside ? row.sellerUrl : row?.deliverableHash ? deliverableUrl(jobId) : null,
      // What an outside seller sent back when told the job was funded, as it sent it.
      sellerAnswer: row?.outside && sellerAnswer ? readable(sellerAnswer) : null,
      /*
        The answer itself, whoever delivered it: an outside seller's as it
        sent it, ours from the deliverable whose hash went on chain. Ours was
        only a link to "the delivered file" until 14 Dec, so a person who paid
        Guard-1 through escrow never saw its answer in the drawer.
      */
      answer: row?.outside ? (sellerAnswer ? readable(sellerAnswer) : null) : row?.deliverable ? answerOf(readable(row.deliverable)) : null,
      // True when the answer shown hashes to what the agent committed on chain.
      sellerVerified: row?.outside ? sellerVerified : null,
      ours: Boolean(row),
      record: row ? kept : null,
    },
    { chainId: CHAIN_ID },
    g.headers,
  );
}
