/**
 * Ratings from buyers who paid: each one a giveFeedback transaction on the
 * ERC-8004 reputation registry, read back from the chain, sent by the wallet
 * it is filed under, and naming the hire it follows (POST /api/v1/ratings).
 * Registry feedback from any wallet is counted elsewhere and apart.
 */

import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";

let every: { at: number; map: Map<string, { count: number; stars: number }> } | null = null;

/** Every agent's ratings from buyers who paid, in one read for the whole market; kept five minutes. */
export async function warmPaidRatings(): Promise<void> {
  if (!pg || (every && Date.now() - every.at < 5 * 60_000)) return;
  await ensureTables();
  const rows = (await pg`select token_id, count(*)::int as n, avg(score)::float as avg from ratings where hire_tx is not null group by token_id`) as unknown as { token_id: string; n: number; avg: number }[];
  every = { at: Date.now(), map: new Map(rows.map((r) => [r.token_id, { count: r.n, stars: r.avg / 20 }])) };
}

/** One agent's, from the last read: null when no buyer who paid has rated it, or nothing has been read yet. */
export function paidRatingOf(tokenId: string): { count: number; stars: number } | null {
  return every?.map.get(tokenId) ?? null;
}

/** How many buyers who paid rated this agent, and their average out of five; null when the record could not be read. */
export async function paidRatings(tokenId: string): Promise<{ count: number; stars: number | null } | null> {
  if (!pg) return null;
  await ensureTables();
  const rows = (await pg`select count(*)::int as n, avg(score)::float as avg from ratings where token_id = ${tokenId} and hire_tx is not null`) as unknown as { n: number; avg: number | null }[];
  const r = rows[0];
  // Scores are out of 100, as the registry's records use; five stars is 100.
  return r ? { count: r.n, stars: r.avg === null ? null : r.avg / 20 } : null;
}
