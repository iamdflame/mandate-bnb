import type { Metadata } from "next";
import { labSeed, snapshotNames, type CrewSlug, type LabTurn } from "@/lib/lab/fixture";
import { bnbAtTick } from "@/lib/lab/kit";
import { Core, type CoreSeed, type TurnCell } from "@/components/lab/core/Core";
import "@/components/lab/core/core.css";

/*
  The core, a lab page: every listed agent round Mandate's seal, the census
  round sweeping it at its real offsets, our four agents at work inside, and
  the panels under it. Real data only: the snapshot read at 15:40 UTC on
  13 Dec 2026, then the live pulse. ?snap=1 keeps the snapshot; &freeze=<ms>
  holds one moment.
*/
export const metadata: Metadata = { title: "The core | MANDATE", robots: { index: false, follow: false } };

const num = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

function series(turns: LabTurn[], pick: (r: LabTurn) => number | null): [number, number][] {
  return turns
    .map((r) => [Date.parse(r.at) / 1000, pick(r)] as const)
    .filter((p): p is readonly [number, number] => p[1] !== null)
    .map(([a, b]) => [a, b] as [number, number])
    .reverse();
}
function cells(turns: LabTurn[]): TurnCell[] {
  return turns.slice(0, 96).reverse().map((r) => ({
    at: r.at,
    outcome: r.outcome,
    needs: /cap is spent|cap spent|only you|owner/i.test(r.reason),
    reason: r.reason,
  }));
}

export default function Page() {
  const seed = labSeed(100);
  const names = snapshotNames();
  const keep = new Set<string>();
  for (const a of seed.pulse.agents) if (a[2] & (1 | 2 | 4)) keep.add(a[0]);
  const someNames: Record<string, string> = {};
  for (const id of keep) if (names[id]) someNames[id] = names[id];
  const t = seed.turns;
  const core: CoreSeed = {
    pulse: seed.pulse,
    names: someNames,
    series: {
      "guard-1": series(t["guard-1"], (r) => num(r.readings.healthFactor)),
      "range-1": series(t["range-1"], (r) => (typeof r.readings.tick === "number" ? bnbAtTick(r.readings.tick) : null)),
      "yield-1": series(t["yield-1"], (r) => { const v = num(r.readings.venusApr); return v === null ? null : v * 100; }),
      "grid-1": [],
    },
    turns: {
      "guard-1": cells(t["guard-1"]),
      "range-1": cells(t["range-1"]),
      "yield-1": cells(t["yield-1"]),
      "grid-1": [],
    } as Record<CrewSlug, TurnCell[]>,
    actions: { "range-1": seed.actions["range-1"], "yield-1": seed.actions["yield-1"] },
  };
  return <Core seed={core} />;
}
