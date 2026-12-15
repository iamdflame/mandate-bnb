/**
 * Where the money of each escrowed job is, as the buyer needs to read it.
 *
 * The kernel (ERC-8183 AgenticCommerce) holds the budget; its policy
 * (OptimisticPolicy, BNB's, not ours) pays it out after a dispute window
 * unless enough of the policy's own voters reject the work. A buyer's dispute
 * only asks those voters to look: on a fork on 15 Dec a disputed job with no
 * votes still paid out once the window closed. So nothing here says "unless
 * you dispute" as if disputing stopped the payment.
 *
 * Two clocks, named once each:
 *   - the delivery cut-off: the job's expiry less the dispute window. After
 *     it the agent cannot deliver any more;
 *   - the job's expiry: from then an undelivered job's money can be taken
 *     back (claimRefund), and not before.
 * A delivered job pays out at its delivery time plus the window.
 *
 * Pure, for tests: the desk reads the kernel and hands the readings in.
 */

import { formatUnits } from "viem";
import { agentLabel, amountText, tokenOf } from "./desk";
import { whenUtc } from "./format";

/** One job as GET /api/escrow/jobs/{id} serves it (what the desk reads of it). */
export interface JobIn {
  status: string;
  budget: string;
  expiredAt: number;
  submittedAt: number | null;
  /** When a delivered job pays out: delivery plus the policy's window. Null before delivery, or when the window was not read. */
  releaseAt?: number | null;
  /** The last second the agent can deliver: the expiry less the window. */
  deliverBy?: number | null;
  /** The buyer has disputed it (the policy's own record); null when not read. */
  disputed?: boolean | null;
  rejectVotes?: number | null;
  /** How many of the policy's voters must reject, and how many there are; null when not read. */
  quorum?: number | null;
  voters?: number | null;
}

/** An escrowed hire as the desk has it: the record's hire, and its job's reading. */
export interface EscrowHireIn {
  jobId: string;
  agentId: string;
  agentName: string | null;
  asset: string | null;
  amount: string | null;
  at: string | null;
  tx: string | null;
}

export type EscrowState = "working" | "late" | "refundable" | "delivered" | "disputed" | "releasing" | "paid" | "rejected" | "refunded" | "unread";

export interface EscrowItem {
  jobId: string;
  agentId: string;
  agentName: string;
  /** "$0.01" with its token, or null when the amount is not on record. */
  amount: { main: string; token: string | null } | null;
  /** The raw budget, to add up; null when neither the kernel nor the record gave one. */
  raw: string | null;
  asset: string | null;
  state: EscrowState;
  /** Still in the escrow: funded or delivered, not yet paid out or refunded. */
  held: boolean;
  /** One short phrase for a tag: "working", "pays out 22 Dec". */
  word: string;
  /** The sentence that says where the money is and what happens next. */
  text: string;
  /** The buyer can dispute it now (delivered, inside the window, not yet disputed). */
  canDispute: boolean;
  /** The buyer can take the money back now (undelivered and expired). */
  canRefund: boolean;
  /** The moment that matters next, ISO: pays out, or can be taken back. */
  next: string | null;
  at: string | null;
  tx: string | null;
}

const iso = (s: number | null | undefined) => (typeof s === "number" && s > 0 ? new Date(s * 1000).toISOString() : null);

/**
 * Each escrowed hire with where its money is. A job the kernel was not read
 * for is "unread", never a guess at its state; it is not counted as held,
 * and says so.
 */
export function escrowOf(hires: EscrowHireIn[], jobs: Record<string, JobIn | null | undefined>, now: number): EscrowItem[] {
  return hires.map((h) => itemOf(h, jobs[h.jobId] ?? null, now));
}

export function itemOf(h: EscrowHireIn, j: JobIn | null, now: number): EscrowItem {
  const who = agentLabel(h.agentId, h.agentName).name;
  const raw = j?.budget ?? h.amount;
  const amount = amountText(raw, h.asset);
  // Dollars said once ("$0.01"); the token it is held in is beside it on the row.
  const sum = amount ? amount.main : "The budget";
  const base = { jobId: h.jobId, agentId: h.agentId, agentName: who, amount, raw: raw ?? null, asset: h.asset, at: h.at, tx: h.tx };
  const sec = Math.floor(now / 1000);
  const when = (s: number | null | undefined) => (typeof s === "number" && s > 0 ? whenUtc(new Date(s * 1000).toISOString(), now) : null);

  if (!j) {
    return { ...base, state: "unread", held: false, word: "not read", text: "The escrow could not be read just now, so where this money is is not shown. Read again in a moment.", canDispute: false, canRefund: false, next: null };
  }
  const expiry = when(j.expiredAt);
  const deliverBy = j.deliverBy ?? null;

  if (j.status === "FUNDED" || j.status === "OPEN") {
    if (sec >= j.expiredAt) {
      return { ...base, state: "refundable", held: true, word: "yours to take back", text: `${who} did not deliver. ${sum} is still in the escrow and yours to take back: claiming it is a transaction you sign.`, canDispute: false, canRefund: true, next: null };
    }
    if (deliverBy !== null && sec >= deliverBy) {
      return { ...base, state: "late", held: true, word: `back to you ${expiry ?? "at expiry"}`, text: `${who} did not deliver in time and can no longer be paid. ${sum} stays in the escrow until ${expiry ?? "the job expires"}, then you take it back.`, canDispute: false, canRefund: false, next: iso(j.expiredAt) };
    }
    const cut = when(deliverBy);
    return { ...base, state: "working", held: true, word: "working", text: `${sum} is in the escrow while ${who} works${cut ? `. If it has not delivered by ${cut}, it can no longer be paid, and you take the money back from ${expiry}` : ""}.`, canDispute: false, canRefund: false, next: iso(deliverBy) };
  }

  if (j.status === "SUBMITTED") {
    const release = j.releaseAt ?? null;
    const releaseText = when(release);
    const votes = j.quorum && j.voters ? `${j.quorum} of the escrow's ${j.voters} reviewers` : "enough of the escrow's reviewers";
    if (release !== null && sec >= release) {
      return { ...base, state: "releasing", held: true, word: "paying out", text: `${who} delivered and the window to dispute closed ${releaseText}. ${sum} goes to ${who} when the escrow is settled.`, canDispute: false, canRefund: false, next: null };
    }
    if (j.disputed) {
      const tally = typeof j.rejectVotes !== "number" || !j.quorum ? "" : j.rejectVotes === 0 ? " None has rejected it yet." : ` ${j.rejectVotes} of the ${j.quorum} needed ${j.rejectVotes === 1 ? "has" : "have"} rejected it so far.`;
      return { ...base, state: "disputed", held: true, word: "disputed", text: `You disputed this job. If ${votes} reject the work before ${releaseText ?? "the window closes"}, ${sum} comes back to you; if not, it is paid to ${who}.${tally}`, canDispute: false, canRefund: false, next: iso(release) };
    }
    return {
      ...base,
      state: "delivered",
      held: true,
      word: releaseText ? `pays out ${releaseText.replace(/, \d\d:\d\d UTC$/, "")}` : "delivered",
      text: `${who} delivered. ${sum} is paid to it ${releaseText ? `on ${releaseText}` : "when the dispute window closes"}. Until then you can dispute it: that asks ${votes} to look, and they decide.`,
      canDispute: release !== null,
      canRefund: false,
      next: iso(release),
    };
  }

  if (j.status === "COMPLETED") return { ...base, state: "paid", held: false, word: "paid out", text: `${who} delivered and was paid ${sum}.`, canDispute: false, canRefund: false, next: null };
  if (j.status === "REJECTED") return { ...base, state: "rejected", held: false, word: "rejected", text: `The escrow's reviewers rejected the work, and ${sum} went back to you.`, canDispute: false, canRefund: false, next: null };
  if (j.status === "EXPIRED") return { ...base, state: "refunded", held: false, word: "refunded", text: `${who} did not deliver, and you took ${sum} back.`, canDispute: false, canRefund: false, next: null };
  return { ...base, state: "unread", held: false, word: j.status.toLowerCase(), text: `The escrow says this job is ${j.status.toLowerCase()}.`, canDispute: false, canRefund: false, next: null };
}

/** What is still in the escrow, added up in dollars; null when a job was not read, so the total is never a sum with a hole. */
export function heldUsd(items: EscrowItem[]): number | null {
  if (items.some((i) => i.state === "unread")) return null;
  let t = 0;
  for (const i of items) {
    if (!i.held || !i.raw) continue;
    const tok = tokenOf(i.asset);
    // Only dollar tokens are added up; a job in anything else leaves the total unsaid rather than priced by a guess.
    if (!tok.dollar) return null;
    try {
      t += Number(formatUnits(BigInt(i.raw), tok.decimals));
    } catch {
      return null;
    }
  }
  return t;
}
