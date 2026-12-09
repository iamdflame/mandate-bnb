/**
 * Ratings from buyers who paid: each one a giveFeedback transaction on the
 * ERC-8004 reputation registry, read back from the chain, sent by the wallet
 * it is filed under, and naming the hire it follows (POST /api/v1/ratings).
 * Registry feedback from any wallet is counted elsewhere and apart.
 */

import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";

/** How many buyers who paid rated this agent, and their average out of five; null when the record could not be read. */
export async function paidRatings(tokenId: string): Promise<{ count: number; stars: number | null } | null> {
  if (!pg) return null;
  await ensureTables();
  const rows = (await pg`select count(*)::int as n, avg(score)::float as avg from ratings where token_id = ${tokenId} and hire_tx is not null`) as unknown as { n: number; avg: number | null }[];
  const r = rows[0];
  // Scores are out of 100, as the registry's records use; five stars is 100.
  return r ? { count: r.n, stars: r.avg === null ? null : r.avg / 20 } : null;
}
