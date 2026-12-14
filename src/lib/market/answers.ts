/**
 * The answers a wallet paid agents for, from both ways of paying: each paid
 * call it signed (the relay keeps the seller's answer with its payer) and
 * each escrowed job it funded (our agent's deliverable, or an outside
 * seller's answer). Read by the desk's "Answers you paid for"
 * (components/app/Answers) and GET /api/v1/wallets/{address}/answers.
 *
 * Before 14 Dec an answer was shown once, in the drawer, and lost when it
 * closed, though every one was on our record with its payer. A failed read is
 * named in `unread`, never served as "no answers".
 */

import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";
import { findAgent } from "@/lib/data/agents";
import { jobsWithAnswersOf } from "@/lib/escrow/jobs";
import { ESCROW } from "@/lib/escrow/contracts";
import type { PaidCallRecord } from "./paid-calls";

export interface PaidAnswer {
  kind: "call" | "escrow";
  /** The paid call's id, or the escrow job's number. */
  id: string;
  agentId: string;
  agentName: string | null;
  category: string | null;
  /** When it was paid (a call) or funded (a job). */
  at: string;
  /** How long the agent took, where we timed it. */
  ms: number | null;
  /** The call's settlement, or the job's funding. */
  tx: string | null;
  /** The answer's own transaction: an escrowed job's submission. */
  answerTx: string | null;
  amount: string | null;
  asset: string | null;
  /** The wallet or position it was about. */
  subject: string | null;
  /** The answer as the agent gave it: JSON when it is JSON. Null while an escrowed job is still working. */
  answer: unknown;
  /** answered, or an escrowed job's status while it has none (FUNDED, EXPIRED…). */
  status: string;
  /** An outside agent's answer that hashes to what it committed on chain. */
  verified: boolean | null;
}

export interface WalletAnswers {
  wallet: string;
  answers: PaidAnswer[];
  unread?: string[];
}

/** An answer kept as text: JSON when it is JSON, its text otherwise. */
const readable = (s: string | null): unknown => {
  if (s === null) return null;
  try {
    return JSON.parse(s) as unknown;
  } catch {
    return s;
  }
};

/** Our deliverable wraps the answer with the job and the agent ({job, agent, subject, answer, deliveredAt}): the answer is what was asked for. */
const answerOf = (d: unknown): unknown => (d && typeof d === "object" && !Array.isArray(d) && "answer" in (d as object) ? (d as { answer: unknown }).answer : d);

/** The calls a wallet paid that came back with an answer. Pure, for tests. */
export function callAnswers(calls: PaidCallRecord[], name: (id: string) => string | null = () => null): PaidAnswer[] {
  return calls
    .filter((c) => c.delivered && !c.sponsored)
    .map((c) => ({
      kind: "call" as const,
      id: c.id,
      agentId: c.tokenId,
      agentName: c.name || name(c.tokenId),
      category: c.category && c.category !== "unclassified" ? c.category : null,
      at: c.at,
      ms: Number.isFinite(c.ms) ? c.ms : null,
      tx: c.tx,
      answerTx: null,
      amount: c.amount,
      asset: c.asset,
      subject: c.subject,
      answer: c.deliverable ?? null,
      status: "answered",
      verified: null,
    }));
}

async function paidCallsOf(wallet: string, limit: number): Promise<PaidCallRecord[]> {
  if (!pg) return [];
  await ensureTables();
  const rows = (await pg`select record from paid_calls where lower(record->>'payer') = ${wallet.toLowerCase()} order by at desc limit ${limit}`) as { record: PaidCallRecord }[];
  return rows.map((r) => r.record);
}

export async function answersOf(wallet: string, limit = 30): Promise<WalletAnswers> {
  const unread: string[] = [];
  const [calls, jobs] = await Promise.all([
    paidCallsOf(wallet, limit).catch(() => {
      unread.push("paid calls");
      return [];
    }),
    jobsWithAnswersOf(wallet, limit).catch(() => {
      unread.push("escrowed jobs");
      return [];
    }),
  ]);
  const nameOf = (id: string) => findAgent(id)?.name ?? null;
  const fromJobs: PaidAnswer[] = jobs.map((j) => {
    const answer = j.outside ? readable(j.sellerAnswer) : answerOf(readable(j.deliverable));
    const delivered = j.status === "SUBMITTED" || j.status === "COMPLETED";
    return {
      kind: "escrow",
      id: j.jobId,
      agentId: j.tokenId,
      agentName: nameOf(j.tokenId),
      category: findAgent(j.tokenId)?.category ?? null,
      at: j.createdAt,
      ms: j.submittedAt && j.createdAt ? Math.max(0, j.submittedAt * 1000 - Date.parse(j.createdAt)) : null,
      tx: j.fundedTx,
      answerTx: j.submitTx,
      amount: j.budget,
      asset: ESCROW.paymentToken,
      subject: j.subject,
      answer: delivered ? answer : null,
      status: delivered && answer !== null ? "answered" : j.status,
      verified: j.outside ? j.sellerVerified : null,
    };
  });
  const answers = [...callAnswers(calls, nameOf), ...fromJobs].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  return { wallet: wallet.toLowerCase(), answers, ...(unread.length ? { unread } : {}) };
}
