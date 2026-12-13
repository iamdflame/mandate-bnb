/**
 * The search box's agents, ranked so the agent asked for comes first.
 *
 * It returned the first 48 rows of the index whose name or words held the
 * text, in index order: "guard", "range" and "yield" never reached Guard-1,
 * Range-1 or Yield-1, "Mandate" none of ours, and Enter opened whatever row
 * happened to be first (13 Dec). Now a name, short name or job the text is
 * (or starts) leads, then agents ready to hire, then the rest, each group in
 * the order the index holds them.
 */

import { CATEGORY_LABEL, type Category } from "@/lib/config";
import { getAgentIndex } from "@/lib/data/agents";
import { memo } from "@/lib/cache";
import { listings } from "@/lib/market/listing";
import { hirePath } from "@/lib/market/hire-law";
import { houseSlug } from "@/lib/market/performance";

export interface Searchable {
  tokenId: string;
  name: string | null;
  description: string | null;
  category: Category | null;
}

/** Our four's short names, by token id: "Guard-1" for Mandate Guard-1. */
export function shortName(tokenId: string): string | null {
  const slug = houseSlug(tokenId);
  return slug ? slug.replace(/^./, (c) => c.toUpperCase()) : null;
}

/**
 * How an agent matches the text, best first, or null when it does not:
 *   0  its name, short name, job or token id is the text
 *   1  its short name starts with it: "guard" is Guard-1, whoever else's name
 *      starts the same way, since a short name is a name only one agent has
 *   2  its name starts with it
 *   3  its job starts with it
 *   4  a word of its name starts with it
 *   5  its name, words or token id hold it anywhere
 * Pure, for tests.
 */
export function matchTier(a: Searchable, text: string, short: string | null): number | null {
  const n = text.trim().toLowerCase();
  if (!n) return null;
  const name = (a.name ?? "").trim().toLowerCase();
  const sh = short?.toLowerCase() ?? null;
  const jobs = a.category ? [a.category, CATEGORY_LABEL[a.category].toLowerCase()] : [];
  if (a.tokenId === n || name === n || sh === n || jobs.includes(n)) return 0;
  if (sh?.startsWith(n)) return 1;
  if (name.startsWith(n)) return 2;
  if (jobs.some((j) => j.startsWith(n))) return 3;
  if (name.split(/[^a-z0-9$]+/).some((w) => w && w.startsWith(n))) return 4;
  if (a.tokenId.includes(n) || name.includes(n) || (a.description ?? "").toLowerCase().includes(n)) return 5;
  return null;
}

export interface Hit<T extends Searchable> {
  agent: T;
  short: string | null;
  hireable: boolean;
}

/**
 * The matches in order: exact and leading matches on a name, short name or
 * job first (exact before leading, short names, then names, then jobs, ready
 * to hire before not, ours before an equal stranger), then the other matches
 * ready to hire, then the rest. Pure, for tests.
 */
export function rankAgents<T extends Searchable>(agents: readonly T[], text: string, facts: { short: (tokenId: string) => string | null; hireable: (tokenId: string) => boolean }, limit = 48): Hit<T>[] {
  const hits: (Hit<T> & { tier: number; at: number })[] = [];
  agents.forEach((agent, at) => {
    const short = facts.short(agent.tokenId);
    const tier = matchTier(agent, text, short);
    if (tier !== null) hits.push({ agent, short, hireable: facts.hireable(agent.tokenId), tier, at });
  });
  const leads = (h: { tier: number }) => (h.tier <= 3 ? 0 : 1);
  hits.sort(
    (a, b) =>
      leads(a) - leads(b) ||
      (leads(a) === 0 ? a.tier - b.tier : 0) ||
      Number(b.hireable) - Number(a.hireable) ||
      Number(b.short !== null) - Number(a.short !== null) ||
      a.tier - b.tier ||
      a.at - b.at,
  );
  return hits.slice(0, limit).map(({ agent, short, hireable }) => ({ agent, short, hireable }));
}

/** The agents ready to hire now, by the hire law, read at most once a minute: a search runs on every keystroke. */
function readyNow(): Promise<Set<string>> {
  return memo("search:ready", { freshMs: 60_000, staleMs: 5 * 60_000 }, async () => new Set(listings().filter((l) => hirePath(l).ok).map((l) => l.tokenId)));
}

/** The whole index searched and ranked. Call after the snapshots are warm (lib/data/live). */
export async function searchRanked(text: string, limit = 48): Promise<Hit<ReturnType<typeof getAgentIndex>["agents"][number]>[]> {
  const ready = await readyNow();
  return rankAgents(getAgentIndex().agents, text, { short: shortName, hireable: (id) => ready.has(id) }, limit);
}
