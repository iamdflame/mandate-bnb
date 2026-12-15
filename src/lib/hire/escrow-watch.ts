"use client";

/**
 * An escrowed job, read back from the kernel until its agent delivers (or
 * the money comes back), with each reading written to its ask
 * (lib/hire/asks). Once per ask, wherever it was started from: the drawer
 * that funded it, or the page that finds it still working after a reload.
 *
 * Every five seconds for five minutes, then every half minute for two hours,
 * as the escrow drawer read it before (a job delivered later showed
 * "waiting" for as long as it stayed open when the reading stopped at five).
 */

import * as asks from "./asks";
import { recordJob } from "./record";

const watching = new Set<string>();

interface JobRead {
  status: string;
  expiredAt?: number | null;
  submittedAt?: number | null;
  deliverableUrl?: string | null;
  answer?: unknown;
  sellerVerified?: boolean | null;
  ours?: boolean;
  record?: { submitTx?: string | null; settleTx?: string | null } | null;
}

const when = (unix: number) => new Date(unix * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

/** What one reading of the job means for the ask: its steps, its status and where the money is. Pure, for tests. */
export function readingOf(a: Pick<asks.Ask, "agentName" | "price" | "steps" | "status">, d: JobRead, opts: { outside: boolean; disputeSec: number | null; tries: number; now: number }): Partial<asks.Ask> & { stop: boolean } {
  const price = a.price?.main ?? "the budget";
  const submitTx = d.record?.submitTx ?? null;
  const settleTx = d.record?.settleTx ?? null;
  const delivered = d.status === "SUBMITTED" || d.status === "COMPLETED";
  const refunded = d.status === "EXPIRED" || d.status === "REJECTED";
  const overdue = d.status === "FUNDED" && Boolean(d.expiredAt) && opts.now / 1000 > d.expiredAt!;
  // An outside seller can submit before its answer reaches us: its answer counts once verified against its hash, or after two minutes of trying.
  const answerReady = delivered && (!opts.outside || d.sellerVerified === true || (d.answer != null && opts.tries > 24) || opts.tries > 40);
  const releaseAt = d.submittedAt && opts.disputeSec !== null ? d.submittedAt + opts.disputeSec : null;
  const set = (key: string, state: asks.StepState, extra: Partial<asks.AskStep> = {}) => (s: asks.AskStep) => (s.key === key ? { ...s, state, ...extra } : s);
  let steps = a.steps;
  const job = { status: d.status, expiredAt: d.expiredAt ?? null, submittedAt: d.submittedAt ?? null, submitTx, settleTx, verified: d.sellerVerified ?? null, deliverableUrl: d.deliverableUrl ?? null, disputeSec: opts.disputeSec, outside: opts.outside };
  if (refunded) {
    steps = steps.map(set("work", "failed", { note: "It did not deliver in time." })).map(set("payout", "done", { label: "Refunded to your wallet", tx: settleTx }));
    return { steps, job, status: "failed", error: `${a.agentName} did not deliver.`, money: `Your ${price} came back to your wallet.`, retryable: false, stop: true };
  }
  if (overdue) {
    steps = steps.map(set("work", "failed", { note: "Past its deadline without delivering." }));
    return { steps, job, status: "failed", error: `${a.agentName} did not deliver in time.`, money: `Your ${price} is still in escrow, and yours to take back now.`, retryable: false, stop: true };
  }
  if (!delivered) return { job, stop: false };
  steps = steps.map(set("work", "done", { note: null })).map(set("answer", answerReady ? "done" : "now", { tx: submitTx, note: answerReady ? null : "Delivered on chain; reading its answer." }));
  steps = steps.map(
    d.status === "COMPLETED"
      ? set("payout", "done", { label: `Paid out to ${a.agentName}`, tx: settleTx, note: null })
      : set("payout", "todo", { label: releaseAt ? `Paid out to ${a.agentName} on ${when(releaseAt)}` : `Paid out to ${a.agentName} when the dispute window closes`, note: "Until then you can dispute it from your desk: the escrow's reviewers decide." }),
  );
  const money = d.status === "COMPLETED" ? `Paid ${price} to ${a.agentName}.` : `Your ${price} is in escrow until ${releaseAt ? when(releaseAt) : "the dispute window closes"}, then goes to ${a.agentName}. Until then you can dispute it from your desk; the escrow's own reviewers decide.`;
  if (!answerReady) return { steps, job, money, stop: false };
  // The answer is in: the payout follows on its own date, which the step already says.
  return { steps, job, money, status: "answered", answer: d.answer ?? null, stop: true };
}

/**
 * `recordBody` is what told our server of the funded job: sent again every
 * half minute while the job is not on our books, since our node can be a
 * block behind the buyer's wallet, and a job we never hear about is one a
 * buyer paid for and waits on until it lapses.
 */
export function watchJob(id: string, jobId: string, opts: { outside: boolean; disputeSec: number | null; recordBody?: string | null; tokenId?: string }): void {
  if (watching.has(id)) return;
  watching.add(id);
  void (async () => {
    try {
      for (let i = 0; i < 300; i++) {
        const a = asks.get(id);
        if (!a) return;
        const r = (await fetch(`/api/escrow/jobs/${jobId}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null)) as { data?: JobRead } | null;
        const d = r?.data;
        if (d && !d.ours && opts.recordBody && opts.tokenId && i % 6 === 5) void recordJob(opts.recordBody, opts.tokenId);
        if (d) {
          const { stop, ...next } = readingOf(a, d, { outside: opts.outside, disputeSec: opts.disputeSec, tries: i, now: Date.now() });
          asks.patch(id, next);
          // Answered, or refunded, or overdue: nothing more the person waits on will change.
          if (stop) return;
        }
        await new Promise((ok) => setTimeout(ok, i < 60 ? 5_000 : 30_000));
      }
    } finally {
      watching.delete(id);
    }
  })();
}
