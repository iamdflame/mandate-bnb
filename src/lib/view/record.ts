/**
 * A seller's record on BNB Chain's escrow kernel, in words: pure, so a card in
 * the browser and the API share them. The numbers come from
 * lib/escrow/kernel-record, read from the chain for every marketplace's jobs.
 */

export interface KernelRecord {
  /** Jobs whose outcome is known: delivered, expired or rejected. */
  decided: number;
  /** Submitted or completed: the work arrived. */
  delivered: number;
  /** Past its expiry with nothing submitted: the buyer's money comes back. */
  expired: number;
  rejected: number;
  /** Distinct buyers it delivered to. */
  buyers: number;
  /** Jobs still open: funded, and before their expiry. */
  open: number;
  /** How many listed agents are paid at this wallet; above one, the record is the operator's, across them. */
  agents: number;
  /** When the kernel index begins (ISO): the record counts jobs from then on, not before. */
  since: string | null;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** "12 of 17 paid jobs delivered since 25 Sep", or "All 4 paid jobs delivered since 25 Sep". */
export function recordLine(r: KernelRecord): string {
  const jobs = r.decided === 1 ? "paid job" : "paid jobs";
  const head = r.delivered === r.decided ? (r.decided === 1 ? `Its 1 ${jobs} delivered` : `All ${r.decided} ${jobs} delivered`) : `${r.delivered} of ${r.decided} ${jobs} delivered`;
  return r.since ? `${head} since ${day(r.since)}` : head;
}

/** The record in full, for a title or a page: what counts, from where, and for how many buyers. */
export function recordDetail(r: KernelRecord): string {
  const parts = [`${r.delivered} delivered`, `${r.expired} let expire, its buyers' money returned`];
  if (r.rejected) parts.push(`${r.rejected} rejected`);
  const buyers = r.buyers === 1 ? "1 buyer" : `${r.buyers} buyers`;
  const whose = r.agents > 1 ? ` The wallet it is paid at is shared by ${r.agents} agents of one operator, so this is their record together.` : "";
  return `On BNB Chain's escrow kernel, jobs from every marketplace${r.since ? ` since ${day(r.since)}` : ""}: ${parts.join(", ")}; delivered for ${buyers}. Read from the chain.${whose}`;
}
