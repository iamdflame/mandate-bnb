/**
 * What both front-door directions read on the server: the market's pulse
 * (lib/live/pulse-now, the same read the poll serves), our three agents'
 * recent looks for their trails, the board's rows, and every listed agent's
 * name for the field's hover. A read that fails is null or empty and the page
 * says so; it is never drawn as zero.
 */

import { pulseNow } from "@/lib/live/pulse-now";
import { runsOf, type HouseRun } from "@/lib/house/runs";
import { viewMarket } from "@/lib/view/market";
import { viewHome } from "@/lib/view/home";
import { viewGraveCounts, type GraveCounts } from "@/lib/view/trust";
import { recentLeashes, type LeashWithAct } from "@/lib/leash/store";
import { isTeam } from "@/lib/team";
import type { Receipt } from "@/lib/market/receipt";
import { listings } from "@/lib/market/listing";
import { withTimeout } from "@/lib/cache";
import { bnbAtTick } from "@/lib/house/range-words";
import { boardRows, type BoardRow } from "./rows";
import type { Trails } from "./Live";
import type { Pulse } from "@/lib/view/pulse";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

function trail(runs: HouseRun[], pick: (r: HouseRun) => number | null): [number, number][] {
  return runs
    .filter((r) => r.mode === "live" && r.outcome !== "skipped")
    .map((r) => [Math.floor(Date.parse(r.at) / 1000), pick(r)] as const)
    .filter((p): p is readonly [number, number] => p[1] !== null && Number.isFinite(p[0]))
    .map(([a, b]) => [a, b] as [number, number])
    .reverse();
}

const lowest = (xs: number[]): number | null => (xs.length ? Math.min(...xs) : null);

export interface FrontData {
  pulse: Pulse | null;
  trails: Trails;
  rows: BoardRow[];
  /** True when the market could not be read: the board then says so, with no count. */
  failed: boolean;
  /** The lowest price among the agents ready to hire, in dollars; null when unknown. */
  fromUsd: number | null;
  /** "2 min ago": how old the census reading behind the board is; null when unknown. */
  checked: string | null;
  names: Record<string, string>;
  /** The latest escrowed hire, of any age: its transactions show how a hire runs. Null when none could be read. */
  receipt: Receipt | null;
  /** What the record of failures holds; null when it could not be read. */
  graves: GraveCounts | null;
  /** The latest leash a wallet we do not run granted, used and took back; null when none, or unread. */
  leash: LeashWithAct | null;
}

export async function frontData(): Promise<FrontData> {
  const [pulse, market, home, g, r, y, graves, leashes] = await Promise.all([
    withTimeout(pulseNow(), 12_000).catch(() => null),
    viewMarket({ view: "ready", limit: 50 }).catch(() => null),
    viewHome().catch(() => null),
    withTimeout(runsOf("guard-1", 60), 6_000).catch(() => null),
    withTimeout(runsOf("range-1", 60), 6_000).catch(() => null),
    withTimeout(runsOf("yield-1", 30), 6_000).catch(() => null),
    withTimeout(viewGraveCounts(), 6_000).catch(() => null),
    withTimeout(recentLeashes(20), 4_000).catch(() => null),
  ]);
  // A leash's proof is one a wallet we do not run granted, used and took back; Guard-1's first, as the section is about it.
  const outside = (leashes ?? []).filter((l) => !isTeam(l.wallet) && !(l.owner && isTeam(l.owner)) && l.firstActTx && l.revokeTx);
  /*
    A failed read is never a page. Rendered as one, ISR cached it: "Ready to
    hire 0", or 18 from an older read, between two good copies (detail review
    S1, 16 Dec). Outside the build, a missing pulse or market throws, so the
    edge keeps serving the last good page and the next request tries again.
  */
  if ((!pulse || !market) && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error(`The front door's ${!pulse ? "pulse" : "market"} could not be read; keeping the last good page.`);
  }
  const trails: Trails = {
    "guard-1": g ? trail(g, (x) => num(x.readings.healthFactor)) : undefined,
    "range-1": r ? trail(r, (x) => (num(x.readings.tick) !== null ? bnbAtTick(num(x.readings.tick)!) : null)) : undefined,
    "yield-1": y ? trail(y, (x) => num(x.readings.venusApr)) : undefined,
  };
  const m = home?.censusMinutes ?? null;
  const names: Record<string, string> = {};
  if (pulse) for (const l of listings()) names[l.tokenId] = l.name;
  return {
    pulse,
    trails,
    rows: market ? boardRows(market.agents) : [],
    failed: !market,
    fromUsd: lowest(market?.agents.flatMap((a) => (a.hireable && typeof a.priceUsd === "number" && a.priceUsd > 0 ? [a.priceUsd] : [])) ?? []),
    checked: m === null ? null : m < 60 ? `${Math.max(1, m)} min ago` : `${Math.round(m / 60)} h ago`,
    names,
    receipt: home?.receipt ?? null,
    graves: graves ?? null,
    leash: outside.find((l) => l.slug === "guard-1") ?? outside[0] ?? null,
  };
}
