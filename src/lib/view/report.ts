/**
 * The state of agents on BNB Smart Chain, from what this site measures.
 *
 * Every figure comes from a reading someone can repeat: the ERC-8004 registry's
 * own counter, our census (every agent under the four jobs, called), the hire
 * law that decides what can be hired here, BNB Chain's ERC-8183 escrow for
 * jobs and deliveries, and the record of every call kept by day. Nothing here
 * is a score, and a reading that failed is reported as unread, never as zero.
 */

import { CATEGORIES, type Category } from "@/lib/config";
import { withTimeout } from "@/lib/cache";
import { snapshot, warm } from "@/lib/data/snapshots";
import { getProbes } from "@/lib/data/probes";
import { hotSet } from "@/lib/census/hot";
import { replyRate, type ReplyStats } from "@/lib/census/days";
import { listings } from "@/lib/market/listing";
import { hirePath } from "@/lib/market/hire-law";
import { hireCounts } from "@/lib/market/hires";
import { outsideBuyers, outsideByWeek, type WeekRow } from "@/lib/market/weekly";
import { registeredCount } from "@/lib/registry/count";
import { testnetListings } from "@/lib/testnet/sellers";
import { viewGraveCounts } from "@/lib/view/trust";
import { isTeam } from "@/lib/team";
import { readPaidWork } from "@/lib/market/paid-work";
import type { PaidWork } from "@/lib/view/paid-work";

export interface StateReport {
  at: string;
  /** The registry's own counter, and the block it was read at; null when the read failed. */
  registered: { count: number; block: string } | null;
  listed: Record<Category, number>;
  answering: number;
  hireable: Record<Category, number>;
  /**
   * Agents a buyer can hire here whose own words file them under none of the four jobs. Left out
   * until 18 Dec, so this report said 26 while /api/v1/pulse and the market said 33.
   */
  hireableOther: number;
  /** Every agent a buyer can hire here now: the four jobs and the rest, the same count as the pulse's. */
  hireableTotal: number;
  /**
   * Distinct owner wallets of the agents that can be hired now, ours left out. Not a count of builders:
   * one operator can register agents from several wallets (Marque's references did), and nothing we read
   * ties those wallets together (13 Dec), so the page says owner wallets.
   */
  ownerWallets: number;
  /** The old name of `ownerWallets`, kept for readers of /api/v1/report. */
  builders: number;
  testnetHireable: number;
  /** Why agents that answered in the last day cannot be hired, most common first. */
  why: { reason: string; agents: number }[];
  /** Escrowed jobs from buyers outside our own wallets, by week, newest first; null when the record could not be read. */
  weeks: WeekRow[] | null;
  totals: { jobs: number; delivered: number; buyers: number } | null;
  /** The middle of the reply records of agents hireable now, from twenty calls or more. */
  replies: { agents: number; medianPct: number | null; medianMs: number | null };
  /** The record of failures: totals with ours inside them, and the sellers' own apart (`theirs`), so figures beside `ours` never overlap. */
  kept: { took: number; refused: number; ours: number; theirs: { took: number; refused: number } | null } | null;
  /**
   * Paid agent work over 24 hours, 7 days, 30 days and all time, here and on every marketplace using
   * BNB Chain's ERC-8183 escrow (lib/view/paid-work); null when the books could not be read (18 Dec).
   */
  paid: PaidWork | null;
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

export async function stateReport(): Promise<StateReport> {
  await withTimeout(warm(["testnet-sellers"]).catch(() => undefined), 4_000);
  const [count, hc, weekly, buyers, graves, paid] = await Promise.all([
    withTimeout(registeredCount().catch(() => null), 8_000),
    hireCounts(),
    withTimeout(outsideByWeek().catch(() => null), 8_000),
    withTimeout(outsideBuyers().catch(() => null), 8_000),
    withTimeout(viewGraveCounts().catch(() => null), 6_000),
    withTimeout(readPaidWork().catch(() => null), 8_000),
  ]);
  const all = listings(hc.byTokenId, hc.settled, hc.delivery);
  const hot = new Set(hotSet(getProbes().results));
  const listed = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  const hireable = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  const owners = new Set<string>();
  const why = new Map<string, number>();
  let hireableOther = 0;
  const stats = snapshot<Record<string, ReplyStats>>("reply-stats")?.payload ?? {};
  const rates: number[] = [];
  const times: number[] = [];
  for (const l of all) {
    const v = hirePath(l);
    if (!l.category) {
      if (v.ok) {
        hireableOther += 1;
        if (l.owner && !v.ours && !isTeam(l.owner)) owners.add(l.owner.toLowerCase());
      }
      continue;
    }
    listed[l.category] += 1;
    if (v.ok) {
      hireable[l.category] += 1;
      // Our own agents are listed and counted as hireable, never as somebody else's wallet.
      if (l.owner && !v.ours && !isTeam(l.owner)) owners.add(l.owner.toLowerCase());
      // The rate and the time from the same agents: those with twenty calls or more on record.
      const r = replyRate(stats[l.tokenId]);
      if (r) {
        rates.push(r.pct);
        const ms = stats[l.tokenId]?.p50Ms;
        if (typeof ms === "number") times.push(ms);
      }
    } else if (hot.has(l.tokenId)) {
      const k = v.short ?? "Other";
      why.set(k, (why.get(k) ?? 0) + 1);
    }
  }
  const weeks = weekly?.mainnet ?? null;
  const totals =
    weeks && typeof buyers === "number"
      ? { jobs: weeks.reduce((n, w) => n + w.jobs, 0), delivered: weeks.reduce((n, w) => n + w.delivered, 0), buyers }
      : null;
  return {
    at: new Date().toISOString(),
    registered: count ? { count: count.count, block: String(count.block) } : null,
    listed,
    answering: hot.size,
    hireable,
    hireableOther,
    hireableTotal: Object.values(hireable).reduce((a, b) => a + b, 0) + hireableOther,
    ownerWallets: owners.size,
    builders: owners.size,
    testnetHireable: testnetListings().filter((a) => a.hireable).length,
    why: [...why.entries()].map(([reason, agents]) => ({ reason, agents })).sort((a, b) => b.agents - a.agents),
    weeks: weeks ? weeks.slice(0, 12) : null,
    totals,
    replies: { agents: rates.length, medianPct: median(rates), medianMs: median(times) },
    kept: graves ? { took: graves.took, refused: graves.refused, ours: graves.ours, theirs: graves.theirs } : null,
    paid: paid ?? null,
  };
}
