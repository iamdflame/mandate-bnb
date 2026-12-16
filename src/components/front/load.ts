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

export interface FrontData {
  pulse: Pulse | null;
  trails: Trails;
  rows: BoardRow[];
  /** "2 min ago": how old the census reading behind the board is; null when unknown. */
  checked: string | null;
  names: Record<string, string>;
}

export async function frontData(): Promise<FrontData> {
  const [pulse, market, home, g, r, y] = await Promise.all([
    withTimeout(pulseNow(), 12_000).catch(() => null),
    viewMarket({ view: "ready", limit: 50 }).catch(() => null),
    viewHome().catch(() => null),
    withTimeout(runsOf("guard-1", 60), 6_000).catch(() => null),
    withTimeout(runsOf("range-1", 60), 6_000).catch(() => null),
    withTimeout(runsOf("yield-1", 30), 6_000).catch(() => null),
  ]);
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
    checked: m === null ? null : m < 60 ? `${Math.max(1, m)} min ago` : `${Math.round(m / 60)} h ago`,
    names,
  };
}
