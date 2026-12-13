/**
 * An agent's paid work bought on MANDATE, counted one way for every surface.
 *
 * The card, the agent page and /compare each counted it from a different
 * source, and one of them counted our own paid tests as work for buyers:
 * Guard-1 read 16 paid jobs on its page and 20 on /compare (13 Dec). This is
 * the one tally they all read now, so an agent shows the same record wherever
 * it is met.
 *
 * Outside buyers only. A purchase from a wallet we operate, a call we paid on
 * a visitor's behalf, and the September hires we made of other builders'
 * agents (src/data/hires.json) are real paid work that proves an agent
 * delivers, so they are kept, but as our tests, never as customers.
 *
 * Pure, so it is tested without a database (lib/__tests__/work.test.ts).
 */

import { isTeam } from "@/lib/team";

/** One escrowed job opened here, past OPEN, as escrow_jobs holds it. */
export interface WorkJob {
  tokenId: string;
  jobId: string;
  client: string;
  status: string;
}

/** One paid call, as the paid-call record holds it. */
export interface WorkCall {
  tokenId: string;
  payer: string;
  paid: boolean;
  delivered: boolean;
  sponsored: boolean;
  fault?: "ours" | "seller" | null;
}

/** One of the September hires we filed: we were the buyer. */
export interface WorkFiled {
  tokenId: string;
  jobId: string;
  delivered: boolean;
}

export interface WorkHere {
  /** Escrowed jobs whose outcome is known: delivered, refunded or disputed. */
  jobs: { decided: number; delivered: number; refunded: number; disputed: number; open: number };
  /** Paid answers (x402): paid, and how many came back with the work. A failure is the seller's, never ours. */
  answers: { paid: number; delivered: number; failed: number };
  /** Distinct outside wallets that paid it for either. */
  buyers: number;
  /** Our own paid tests of it, by kind: real money, said apart. */
  tests: { jobs: { paid: number; delivered: number }; answers: { paid: number; delivered: number } };
}

const DONE = new Set(["SUBMITTED", "COMPLETED"]);

const empty = (): WorkHere & { buyerSet: Set<string> } => ({
  jobs: { decided: 0, delivered: 0, refunded: 0, disputed: 0, open: 0 },
  answers: { paid: 0, delivered: 0, failed: 0 },
  buyers: 0,
  tests: { jobs: { paid: 0, delivered: 0 }, answers: { paid: 0, delivered: 0 } },
  buyerSet: new Set<string>(),
});

export function tallyWork(input: { jobs: WorkJob[]; calls: WorkCall[]; filed: WorkFiled[]; team?: (wallet: string) => boolean }): Map<string, WorkHere> {
  const team = input.team ?? isTeam;
  const by = new Map<string, ReturnType<typeof empty>>();
  const of = (tokenId: string) => by.get(tokenId) ?? by.set(tokenId, empty()).get(tokenId)!;
  const filedIds = new Set(input.filed.map((f) => f.jobId));

  for (const f of input.filed) {
    const w = of(f.tokenId);
    w.tests.jobs.paid += 1;
    if (f.delivered) w.tests.jobs.delivered += 1;
  }
  for (const j of input.jobs) {
    if (j.status === "OPEN" || filedIds.has(j.jobId)) continue;
    const w = of(j.tokenId);
    if (team(j.client)) {
      // A test still waiting on its work is not yet a test of anything.
      if (j.status === "FUNDED") continue;
      w.tests.jobs.paid += 1;
      if (DONE.has(j.status)) w.tests.jobs.delivered += 1;
      continue;
    }
    w.buyerSet.add(j.client.toLowerCase());
    if (j.status === "FUNDED") {
      w.jobs.open += 1;
      continue;
    }
    w.jobs.decided += 1;
    if (DONE.has(j.status)) w.jobs.delivered += 1;
    else if (j.status === "EXPIRED") w.jobs.refunded += 1;
    else if (j.status === "REJECTED") w.jobs.disputed += 1;
  }
  for (const c of input.calls) {
    if (!c.paid) continue;
    const w = of(c.tokenId);
    if (c.sponsored || team(c.payer)) {
      w.tests.answers.paid += 1;
      if (c.delivered) w.tests.answers.delivered += 1;
      continue;
    }
    w.buyerSet.add(c.payer.toLowerCase());
    w.answers.paid += 1;
    if (c.delivered) w.answers.delivered += 1;
    else if (c.fault !== "ours") w.answers.failed += 1;
  }

  const out = new Map<string, WorkHere>();
  for (const [tokenId, w] of by) {
    const { buyerSet, ...rest } = w;
    out.set(tokenId, { ...rest, buyers: buyerSet.size });
  }
  return out;
}

/** Paid work bought here that came back delivered, for outside buyers: escrowed jobs and paid answers together. */
export const deliveredHere = (w: WorkHere | null | undefined): number => (w ? w.jobs.delivered + w.answers.delivered : 0);
/** Paid work bought here whose outcome is known, for outside buyers. */
export const decidedHere = (w: WorkHere | null | undefined): number => (w ? w.jobs.decided + w.answers.paid : 0);

/*
  The latest tally, as hireCounts() last read it: a listing reads it the way
  it reads the kernel record, so every caller of listings() carries it
  without passing another map. Null until it has been read in this
  instance, and a listing then says its work is not read, never zero.
*/
let latest: { at: number; map: Map<string, WorkHere> } | null = null;

export function rememberWork(map: Map<string, WorkHere>): void {
  latest = { at: Date.now(), map };
}

/** This agent's work bought here, or null when the tally has not been read in this instance. An agent with none reads as empty, not null. */
export function workFor(tokenId: string): WorkHere | null {
  if (!latest) return null;
  const w = latest.map.get(tokenId);
  if (w) return w;
  return { jobs: { decided: 0, delivered: 0, refunded: 0, disputed: 0, open: 0 }, answers: { paid: 0, delivered: 0, failed: 0 }, buyers: 0, tests: { jobs: { paid: 0, delivered: 0 }, answers: { paid: 0, delivered: 0 } } };
}
