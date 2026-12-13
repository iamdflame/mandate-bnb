/**
 * Real data for the design lab: one read, written to `design/lab-data/`.
 *
 *   npx tsx --env-file=.env --env-file-if-exists=.env.local src/scripts/lab-data.ts
 *
 * The concept prototypes on /lab run on this, never on invented numbers. It
 * reads only: the market's listings and census calls, our four agents' last
 * hundred turns, the graveyard's counts and the demo wallet's address. Nothing
 * is written anywhere but the folder above.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { live } from "@/lib/data/live";
import { listings, censusAge } from "@/lib/market/listing";
import { PRED, cardPriceUsd } from "@/lib/market/catalogue";
import { runsOf, lastAction, type HouseSlug } from "@/lib/house/runs";
import { viewGraveCounts } from "@/lib/view/trust";
import { FOUNDERS } from "@/components/builders/house";
import { toJson } from "@/lib/house/runs";

const OUT = join(process.cwd(), "design/lab-data");
mkdirSync(OUT, { recursive: true });

await live([], { market: true });

const all = listings();
const market = all.map((l) => ({
  id: l.tokenId,
  name: l.name,
  job: l.category,
  ours: FOUNDERS.some((f) => f.id === l.tokenId),
  hireable: PRED.hireable(l),
  priceUsd: cardPriceUsd(l),
  liveness: l.liveness,
  at: l.probe?.at ?? null,
  answered: l.probe?.answered ?? null,
  latencyMs: l.probe?.latencyMs ?? null,
  lastAnsweredAt: (l.probe as { lastAnsweredAt?: string } | null)?.lastAnsweredAt ?? null,
  misses: (l.probe as { misses?: number } | null)?.misses ?? null,
  checked: l.checked ? { verdict: l.checked.verdict } : null,
}));

const slugs: HouseSlug[] = ["guard-1", "range-1", "yield-1", "grid-1"];
const turns: Record<string, unknown> = {};
for (const s of slugs) turns[s] = await runsOf(s, 100).catch(() => null);
// Real actions are rare (the last hundred turns are often all "nothing to do"), so each agent's last one is kept beside them.
const actions: Record<string, unknown> = {};
for (const s of slugs) actions[s] = await lastAction(s).catch(() => null);

const graves = await viewGraveCounts();

const summary = {
  readAt: new Date().toISOString(),
  census: censusAge(),
  listed: market.length,
  hireable: market.filter((m) => m.hireable).length,
  byJob: market.reduce<Record<string, number>>((a, m) => ((a[m.job ?? "none"] = (a[m.job ?? "none"] ?? 0) + 1), a), {}),
  answeredLastDay: market.filter((m) => m.lastAnsweredAt && Date.now() - Date.parse(m.lastAnsweredAt) < 86_400_000).length,
  turns: Object.fromEntries(Object.entries(turns).map(([k, v]) => [k, Array.isArray(v) ? v.length : null])),
  graves,
};

writeFileSync(join(OUT, "market.json"), toJson(market));
writeFileSync(join(OUT, "turns.json"), toJson(turns));
writeFileSync(join(OUT, "actions.json"), toJson(actions));
writeFileSync(join(OUT, "summary.json"), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
process.exit(0);
