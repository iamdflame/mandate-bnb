/**
 * Paid agent work on BNB Smart Chain, in the terms BNB Chain reads it by.
 *
 * BNB Chain's Q3 2026 report names the test for Agent Studio as "whether
 * deployments turn into paid agent activity", and its dapp rankings count
 * unique wallets over 24 hours, 7 days and 30 days. So each figure here is a
 * wallet that paid, a paid hire, a delivery or a dollar, over those same
 * windows, for MANDATE and for every marketplace on BNB Chain's ERC-8183
 * escrow. Pure, so the page, the API and the tests read one arithmetic.
 *
 * What is never counted: a wallet we operate (lib/team), a call our trial pool
 * paid for (`sponsored`), and an escrow job a seller opened with itself. What
 * cannot be seen here: who funded each wallet, so jobs between wallets one
 * person controls may still be inside the chain-wide figures. The page says so.
 */

import { weekOf } from "@/lib/market/weekly";

export const WINDOWS = [
  { key: "day", label: "Last 24 hours", ms: 86_400_000 },
  { key: "week", label: "Last 7 days", ms: 7 * 86_400_000 },
  { key: "month", label: "Last 30 days", ms: 30 * 86_400_000 },
  { key: "all", label: "Since the record began", ms: null },
] as const;
export type WindowKey = (typeof WINDOWS)[number]["key"];

/** An escrowed job opened through MANDATE (escrow_jobs). `amount` is the budget in $U's smallest unit (18 decimals). */
export interface JobIn {
  jobId: string;
  client: string;
  status: string;
  amount: string;
  at: string;
}

/** A paid x402 call made through MANDATE (paid_calls). `amount` is in the asset's smallest unit. */
export interface CallIn {
  payer: string;
  paid: boolean;
  sponsored: boolean;
  delivered: boolean;
  asset: string | null;
  amount: string | null;
  at: string;
}

/** A job funded on the ERC-8183 kernel by anyone, through any marketplace (kernel_jobs). */
export interface KernelJobIn {
  jobId: string;
  client: string;
  provider: string;
  amount: string;
  status: string | null;
  at: string;
}

export interface OurFigures {
  /** Different wallets that paid, ours left out. */
  wallets: number;
  /** Of those, wallets whose payments here fall in two or more separate weeks (Monday to Sunday, UTC). */
  back: number;
  /** Escrowed jobs funded plus x402 calls paid. */
  hires: number;
  jobs: number;
  calls: number;
  /** Escrowed jobs delivered (submitted or settled) plus paid calls that answered. */
  delivered: number;
  /** Dollars paid for that delivered work, in dollar stablecoins on BNB Smart Chain. */
  usd: number;
}

export interface ChainFigures {
  /** Jobs funded on the kernel, a seller's own and our wallets' left out. */
  jobs: number;
  buyers: number;
  delivered: number;
  usd: number;
  /** Of those jobs, the ones opened through MANDATE. */
  ours: number;
}

export interface PaidWork {
  at: string;
  /** When each record's first counted payment was made; null when there is none. */
  since: { ours: string | null; chain: string | null };
  ours: Record<WindowKey, OurFigures>;
  chain: Record<WindowKey, ChainFigures>;
}

/** Dollar stablecoins on BNB Smart Chain, all with 18 decimals: USDT, USD1, $U, USDC. */
const BSC_STABLE = new Set([
  "0x55d398326f99059ff775485246999027b3197955",
  "0x8d0d000ee44948fc98c9b98a4fa4921476f08b0d",
  "0xce24439f2d9c6a2289f741120fe202248b666666",
  "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d",
]);

const DELIVERED = new Set(["SUBMITTED", "COMPLETED"]);

/** An 18-decimal amount in dollars; 0 for anything unreadable. */
function dollars(amount: string | null | undefined): number {
  if (!amount || !/^\d+$/.test(amount)) return 0;
  return Number(BigInt(amount) / 10n ** 12n) / 1e6;
}

const cents = (x: number) => Math.round(x * 100) / 100;

interface Paid {
  wallet: string;
  at: number;
  kind: "job" | "call";
  delivered: boolean;
  usd: number;
}

export function paidWorkOf(input: { jobs: JobIn[]; calls: CallIn[]; kernel: KernelJobIn[]; now: number; team: (wallet: string) => boolean }): PaidWork {
  const { now, team } = input;
  const paid: Paid[] = [];
  for (const j of input.jobs) {
    if (j.status === "OPEN" || team(j.client)) continue;
    const delivered = DELIVERED.has(j.status);
    paid.push({ wallet: j.client.toLowerCase(), at: Date.parse(j.at), kind: "job", delivered, usd: delivered ? dollars(j.amount) : 0 });
  }
  for (const c of input.calls) {
    if (!c.paid || c.sponsored || team(c.payer)) continue;
    const stable = Boolean(c.asset && BSC_STABLE.has(c.asset.toLowerCase()));
    paid.push({ wallet: c.payer.toLowerCase(), at: Date.parse(c.at), kind: "call", delivered: c.delivered, usd: c.delivered && stable ? dollars(c.amount) : 0 });
  }
  const counted = paid.filter((p) => Number.isFinite(p.at) && p.at <= now);

  // The weeks each wallet paid in, over its whole record: "back" is two or more.
  const weeks = new Map<string, Set<string>>();
  for (const p of counted) weeks.set(p.wallet, (weeks.get(p.wallet) ?? new Set()).add(weekOf(new Date(p.at))));

  const ourJobIds = new Set(input.jobs.filter((j) => !team(j.client)).map((j) => j.jobId));
  const chainJobs = input.kernel
    .map((k) => ({ ...k, client: k.client.toLowerCase(), provider: k.provider.toLowerCase(), t: Date.parse(k.at) }))
    .filter((k) => k.client !== k.provider && !team(k.client) && Number.isFinite(k.t) && k.t <= now);

  const ours = {} as Record<WindowKey, OurFigures>;
  const chain = {} as Record<WindowKey, ChainFigures>;
  for (const w of WINDOWS) {
    const from = w.ms === null ? -Infinity : now - w.ms;
    const inW = counted.filter((p) => p.at > from);
    const wallets = new Set(inW.map((p) => p.wallet));
    ours[w.key] = {
      wallets: wallets.size,
      back: [...wallets].filter((x) => (weeks.get(x)?.size ?? 0) >= 2).length,
      hires: inW.length,
      jobs: inW.filter((p) => p.kind === "job").length,
      calls: inW.filter((p) => p.kind === "call").length,
      delivered: inW.filter((p) => p.delivered).length,
      usd: cents(inW.reduce((s, p) => s + p.usd, 0)),
    };
    const kW = chainJobs.filter((k) => k.t > from);
    const kDelivered = kW.filter((k) => k.status !== null && DELIVERED.has(k.status));
    chain[w.key] = {
      jobs: kW.length,
      buyers: new Set(kW.map((k) => k.client)).size,
      delivered: kDelivered.length,
      usd: cents(kDelivered.reduce((s, k) => s + dollars(k.amount), 0)),
      ours: kW.filter((k) => ourJobIds.has(k.jobId)).length,
    };
  }

  const first = (xs: number[]) => (xs.length ? new Date(Math.min(...xs)).toISOString() : null);
  return { at: new Date(now).toISOString(), since: { ours: first(counted.map((p) => p.at)), chain: first(chainJobs.map((k) => k.t)) }, ours, chain };
}
