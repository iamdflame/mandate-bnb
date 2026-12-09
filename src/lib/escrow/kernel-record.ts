/**
 * Every seller's record on BNB Chain's ERC-8183 kernel, whichever marketplace
 * opened the job: how many paid jobs it delivered, let expire or had rejected,
 * and for how many buyers.
 *
 * kernel_jobs holds every job funded on the kernel (the watcher's JobFunded
 * events, lib/escrow/jobs indexKernelJobs). What became of each is read back
 * from the chain by the kernel-status job and kept beside its row, so a
 * record here is the chain's, not any marketplace's own count: a job opened
 * on Marque or Pokter counts the same as one opened here. A job a seller's
 * own wallet opened for itself is left out.
 */

import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";
import { readJob } from "./jobs";
import { marketClient } from "@/lib/chain/market";
import type { KernelRecord } from "@/lib/view/record";
import { escrowQuoteMap } from "@/lib/data/probes";
import { providerFor } from "./jobs";
import { houseSlug } from "@/lib/market/performance";
import { isTeam } from "@/lib/team";

export type { KernelRecord } from "@/lib/view/record";

const FINAL = ["COMPLETED", "REJECTED", "EXPIRED"] as const;

/**
 * Reads what became of the jobs not yet settled, newest first, six at a time,
 * until the budget runs out. A job the chain could not be asked about keeps
 * its last reading and is asked again next pass.
 */
export async function refreshKernelStatuses(opts: { budgetMs: number; limit?: number }): Promise<{ read: number; settled: number; failed: number; left: number }> {
  if (!pg) return { read: 0, settled: 0, failed: 0, left: 0 };
  await ensureTables();
  const started = Date.now();
  const rows = (await pg`
    select job_id from kernel_jobs
    where status is null or status not in ${pg([...FINAL])}
    order by status is not null, job_id::numeric desc
    limit ${opts.limit ?? 150}
  `) as { job_id: string }[];
  let read = 0;
  let settled = 0;
  let failed = 0;
  const queue = [...rows];
  const worker = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      if (Date.now() - started > opts.budgetMs) return;
      const j = await readJob(BigInt(r.job_id)).catch(() => null);
      if (!j) {
        failed += 1;
        continue;
      }
      read += 1;
      if ((FINAL as readonly string[]).includes(j.status)) settled += 1;
      await pg!`update kernel_jobs set status = ${j.status}, expires_at = ${Number(j.expiredAt)}, status_at = now() where job_id = ${r.job_id}`;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { read, settled, failed, left: queue.length };
}

let every: { at: number; map: Map<string, KernelRecord> } | null = null;
/** When the index begins: the timestamp of the earliest block it holds, read once per instance. */
let windowStart: { block: string; iso: string } | null = null;

export interface KernelRow {
  provider: string;
  client: string;
  status: string;
  expires_at: string | number | null;
}

/**
 * Each wallet's record from the kernel's rows, for buyers outside MANDATE.
 * A job a wallet opened with itself counts nowhere; nor does a job one of our
 * wallets opened with one of our own agents. A job our trial pool paid an
 * outside seller to test it is kept apart in `tests`: it shows the seller
 * delivers, but a buyer reading the card should not take it for demand.
 * Pure, for tests.
 */
export function aggregate(rows: KernelRow[], opts: { now: number; ours: ReadonlySet<string>; team: (wallet: string) => boolean; since: string | null }): Map<string, KernelRecord> {
  const out = new Map<string, KernelRecord & { buyerSet: Set<string> }>();
  const blank = (): KernelRecord & { buyerSet: Set<string> } => ({ decided: 0, delivered: 0, expired: 0, rejected: 0, buyers: 0, open: 0, tests: { delivered: 0, decided: 0 }, agents: 1, since: opts.since, buyerSet: new Set<string>() });
  for (const r of rows) {
    const provider = r.provider.toLowerCase();
    const client = r.client.toLowerCase();
    if (client === provider) continue;
    const ourTest = opts.team(client);
    if (ourTest && opts.ours.has(provider)) continue;
    const rec = out.get(provider) ?? blank();
    const expires = r.expires_at === null ? null : Number(r.expires_at);
    const delivered = r.status === "SUBMITTED" || r.status === "COMPLETED";
    const expired = r.status === "EXPIRED" || ((r.status === "OPEN" || r.status === "FUNDED") && expires !== null && expires < opts.now);
    if (ourTest) {
      if (delivered || expired || r.status === "REJECTED") rec.tests = { delivered: rec.tests.delivered + Number(delivered), decided: rec.tests.decided + 1 };
    } else if (delivered) {
      rec.delivered += 1;
      rec.buyerSet.add(client);
    } else if (r.status === "REJECTED") rec.rejected += 1;
    else if (expired) rec.expired += 1;
    else rec.open += 1;
    out.set(provider, rec);
  }
  return new Map(
    [...out].map(([k, { buyerSet, ...rec }]) => [k, { ...rec, decided: rec.delivered + rec.expired + rec.rejected, buyers: buyerSet.size }]),
  );
}

/** The wallet one of our four agents is paid at, without the hire law (which reads listings, which read this). */
const ourProvider = (tokenId: string): string | null => {
  const slug = houseSlug(tokenId);
  return slug ? (providerFor(slug)?.owner ?? null) : null;
};

/** Our four agents' paid-at wallets: their jobs opened by our own wallets are not counted for them. */
const OUR_IDS = ["344119", "344121", "344122", "344123"];

/** Every seller's record, from one read of the index; kept ten minutes. */
export async function warmKernelRecords(): Promise<void> {
  if (!pg || (every && Date.now() - every.at < 10 * 60_000)) return;
  await ensureTables();
  const rows = (await pg`select provider, client, status, expires_at from kernel_jobs where status is not null`) as unknown as KernelRow[];
  // The record counts from the index's first job, not the kernel's: say from when.
  const [first] = (await pg`select min(block)::text as block from kernel_jobs`) as { block: string | null }[];
  if (first?.block && windowStart?.block !== first.block) {
    const b = await marketClient.getBlock({ blockNumber: BigInt(first.block) }).catch(() => null);
    windowStart = b ? { block: first.block, iso: new Date(Number(b.timestamp) * 1000).toISOString() } : null;
  }
  const ours = new Set(OUR_IDS.map((id) => ourProvider(id)?.toLowerCase()).filter((w): w is string => Boolean(w)));
  every = { at: Date.now(), map: aggregate(rows, { now: Math.floor(Date.now() / 1000), ours, team: isTeam, since: windowStart?.iso ?? null }) };
}

/** How many listed agents are paid at each wallet, from the census's escrow quotes. */
function sharing(): Map<string, number> {
  const n = new Map<string, number>();
  for (const q of Object.values(escrowQuoteMap())) {
    const w = q.provider?.toLowerCase();
    if (w) n.set(w, (n.get(w) ?? 0) + 1);
  }
  return n;
}

/**
 * One seller's record by the wallet it is paid at, with how many listed agents
 * share that wallet (the kernel records a job against the wallet, not the
 * agent); null when the kernel has no decided job of it, or nothing has been read.
 */
export function kernelRecordOf(provider: string | null | undefined): KernelRecord | null {
  if (!provider) return null;
  const w = provider.toLowerCase();
  const r = every?.map.get(w);
  return r && (r.decided > 0 || r.tests.decided > 0) ? { ...r, agents: Math.max(1, sharing().get(w) ?? 1) } : null;
}

/** An agent's record: the wallet its escrow quote names, or ours for our own four. */
export function kernelRecordFor(tokenId: string, escrowProvider?: string | null): KernelRecord | null {
  return kernelRecordOf(escrowProvider ?? escrowQuoteMap()[tokenId]?.provider ?? ourProvider(tokenId));
}

/** How many jobs it delivered for buyers outside MANDATE, for ordering; 0 when none or unread. */
export const outsideDelivered = (r: KernelRecord | null | undefined) => (r ? r.delivered : 0);
