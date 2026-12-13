/**
 * Which agents are ours, by token id: our four, and every agent a wallet of
 * ours owns (the keepers, the assay office), so each is marked ours wherever
 * it appears. Read on the server (the agent index is a server snapshot) and
 * handed to the browser as a list. Moved here from /desk so the app (/app)
 * marks ours by the same rule.
 */

import { FOUNDERS } from "@/components/builders/house";
import { getAgentIndex } from "@/lib/data/agents";

export function ourAgentIds(team: Record<string, string>): string[] {
  const ids = new Set(FOUNDERS.map((f) => f.id));
  for (const a of getAgentIndex().agents) if (a.owner && team[a.owner.toLowerCase()]) ids.add(a.tokenId);
  return [...ids];
}
