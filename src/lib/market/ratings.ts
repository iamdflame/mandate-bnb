/**
 * Ratings from buyers who paid: each one a giveFeedback transaction on the
 * ERC-8004 reputation registry, read back from the chain, sent by the wallet
 * it is filed under, and naming the hire it follows (POST /api/v1/ratings).
 * Registry feedback from any wallet is counted elsewhere and apart.
 *
 * A rating from one of our own wallets never counts, whoever it rates: our
 * test wallet rated an outside agent after a test hire on 25 Sep, and a star
 * we give is not a buyer's reason to hire.
 */

import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";
import { isTeam } from "@/lib/team";

type Row = { token_id: string; wallet: string; score: number };

/** Count and average out of five, from buyers outside MANDATE; scores are out of 100, as the registry's records use. */
function tally(rows: Row[]): Map<string, { count: number; stars: number }> {
  const sum = new Map<string, { n: number; total: number }>();
  for (const r of rows) {
    if (isTeam(r.wallet)) continue;
    const s = sum.get(r.token_id) ?? { n: 0, total: 0 };
    sum.set(r.token_id, { n: s.n + 1, total: s.total + Number(r.score) });
  }
  return new Map([...sum].map(([id, s]) => [id, { count: s.n, stars: s.total / s.n / 20 }]));
}

let every: { at: number; map: Map<string, { count: number; stars: number }> } | null = null;

/** Every agent's ratings from buyers who paid, in one read for the whole market; kept five minutes. */
export async function warmPaidRatings(): Promise<void> {
  if (!pg || (every && Date.now() - every.at < 5 * 60_000)) return;
  await ensureTables();
  const rows = (await pg`select token_id, wallet, score from ratings where hire_tx is not null`) as unknown as Row[];
  every = { at: Date.now(), map: tally(rows) };
}

/** One agent's, from the last read: null when no buyer who paid has rated it, or nothing has been read yet. */
export function paidRatingOf(tokenId: string): { count: number; stars: number } | null {
  return every?.map.get(tokenId) ?? null;
}

/** How many buyers who paid rated this agent, and their average out of five; null when the record could not be read. */
export async function paidRatings(tokenId: string): Promise<{ count: number; stars: number | null } | null> {
  if (!pg) return null;
  await ensureTables();
  const rows = (await pg`select token_id, wallet, score from ratings where token_id = ${tokenId} and hire_tx is not null`) as unknown as Row[];
  const r = tally(rows).get(tokenId);
  return { count: r?.count ?? 0, stars: r ? r.stars : null };
}
