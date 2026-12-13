/**
 * A seller's record on BNB Chain's escrow kernel, in words: pure, so a card in
 * the browser and the API share them. The numbers come from
 * lib/escrow/kernel-record, read from the chain for every marketplace's jobs.
 */

/**
 * Counted for buyers outside MANDATE only: never the seller's own wallet, and
 * never ours. Jobs our trial pool paid a seller to test it sit in `tests`,
 * apart; jobs our wallets opened with our own agents count nowhere.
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
  /** Our own paid tests of this seller: how many it delivered, of how many decided. */
  tests: { delivered: number; decided: number };
  /** How many listed agents are paid at this wallet; above one, the record is the operator's, across them. */
  agents: number;
  /** When the kernel index begins (ISO): the record counts jobs from then on, not before. */
  since: string | null;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** "Delivered 12 of 17 jobs for 5 outside buyers since 26 Sept"; with none, says so and gives our tests instead. */
export function recordLine(r: KernelRecord): string {
  const since = r.since ? ` since ${day(r.since)}` : "";
  if (r.decided === 0) {
    return r.tests.decided ? `No outside buyer yet; it delivered ${r.tests.delivered} of our ${r.tests.decided} paid ${r.tests.decided === 1 ? "test" : "tests"}${since}` : `No paid job on record${since}`;
  }
  /*
    Jobs taken and none delivered, said as that: "Delivered 0 of 1 jobs for 0 outside buyers" was
    Bound's card (13 Dec), because `buyers` counts the buyers it delivered to. A rejected job may have
    had a submission, so "nothing" is said only when every one of them ran out.
  */
  if (r.delivered === 0) {
    const jobs = `${r.decided} ${r.decided === 1 ? "job" : "jobs"}`;
    if (!r.rejected) return `Took ${jobs}${since} and delivered ${r.decided === 1 ? "nothing" : "none of them"}`;
    return `Took ${jobs}${since}: ${[r.expired ? `${r.expired} let expire` : null, `${r.rejected} rejected`].filter(Boolean).join(", ")}`;
  }
  const who = `${r.buyers} outside ${r.buyers === 1 ? "buyer" : "buyers"}`;
  const head = r.delivered === r.decided ? (r.decided === 1 ? "Delivered its 1 job" : `Delivered all ${r.decided} jobs`) : `Delivered ${r.delivered} of ${r.decided} jobs`;
  return `${head} for ${who}${since}`;
}

/** The record in full, for a title or a page: what counts, from where, and for how many buyers. */
export function recordDetail(r: KernelRecord): string {
  const parts = [`${r.delivered} delivered`, `${r.expired} let expire, its buyers' money returned`];
  if (r.rejected) parts.push(`${r.rejected} rejected`);
  const buyers = r.buyers === 1 ? "1 buyer" : `${r.buyers} buyers`;
  const tests = r.tests.decided ? ` Apart from these, our own paid tests: ${r.tests.delivered} of ${r.tests.decided} delivered.` : "";
  const whose = r.agents > 1 ? ` The wallet it is paid at is shared by ${r.agents} agents of one operator, so this is their record together.` : "";
  return `On BNB Chain's escrow kernel, jobs from every marketplace${r.since ? ` since ${day(r.since)}` : ""}, for buyers that are neither the seller nor MANDATE: ${parts.join(", ")}; delivered for ${buyers}. Read from the chain.${tests}${whose}`;
}
