import { describe, expect, it } from "vitest";
import { capSpent, censusOf, funnelOf, hfAt, lookOf, rangeWindow, stepWords, tickerLine } from "@/lib/view/front";
import type { PulseCrewIn } from "@/lib/view/pulse";

// The crew rows as production's pulse returned them on 15 Dec 2026, 23:01 UTC.
const guard: PulseCrewIn = {
  slug: "guard-1",
  pose: "on-duty",
  why: "Health factor 51.18 is above its 3.00 trigger, so there is nothing to do.",
  late: false,
  nextDue: "2026-12-15T23:05:44.085Z",
  lastAction: null,
  latest: {
    at: "2026-12-15T22:55:44.085Z",
    outcome: "nothing",
    reason: "Health factor 51.18 is above its 3.00 trigger, so there is nothing to do.",
    readings: { debt: "0.0607", usdt: "0.1", trigger: 3, borrowUsd: 0.060717, repaidToday: "0", healthFactor: 51.17993313240114, collateralUsd: 3.884365 },
    txs: [],
  },
};
const range: PulseCrewIn = {
  slug: "range-1",
  pose: "alarmed",
  why: "The position it keeps is out of range: BNB is at 436.3 USDT, below its range of 776.4 to 792.9 USDT.",
  late: false,
  nextDue: "2026-12-15T23:15:47.951Z",
  lastAction: { at: "2026-09-23T12:13:08.002Z", txs: [{ tx: "0x3d59", step: "withdraw" }, { tx: "0xa00a", step: "collect" }, { tx: "0x9a66", step: "mint" }] },
  latest: {
    at: "2026-12-15T23:00:47.951Z",
    outcome: "nothing",
    reason:
      "Position #7546488 is out of range (tick -60787 is above [-66760, -66550)), but a new range could not be opened: RecipientBound's lifetime USDT cap is spent (0.05 of 0.05). It does not start a recenter it cannot finish.",
    readings: { tick: -60787, range: [-66760, -66550], position: "7546488", capsLeft: { usdt: "0" } },
    txs: [],
  },
};
const yieldRow: PulseCrewIn = {
  slug: "yield-1",
  pose: "on-duty",
  why: "Only 0 USDT is idle above the 0.1 it keeps for Guard-1's repayments, under its 0.01 minimum move.",
  late: false,
  nextDue: "2026-12-15T23:50:49.820Z",
  lastAction: { at: "2026-11-09T15:45:49.384Z", txs: [{ tx: "0xf798", step: "mint" }] },
  latest: { at: "2026-12-15T17:50:49.820Z", outcome: "nothing", reason: "Only 0 USDT is idle…", readings: { usdt: "0.1", reserve: "0.1", venusApr: 0.02592458163044995, aaveApr: 0.014648711835513176 }, txs: [] },
};

describe("the front door's live panel", () => {
  it("reads Guard-1's loan from its own readings", () => {
    const l = lookOf("guard-1", guard);
    expect(l.tone).toBe("calm");
    expect(l.read).toEqual([
      { k: "Collateral", v: "$3.88" },
      { k: "Borrowed", v: "$0.06" },
      { k: "Health factor", v: "51.18" },
    ]);
    expect(l.gauge).toEqual({ kind: "hf", hf: 51.17993313240114, trigger: 3 });
    expect(l.decision).toBe("Health factor 51.18 is above its 3.00 trigger. Nothing to repay.");
    expect(l.lastAction).toBeNull();
  });

  it("says Range-1 was held by its leash cap, not that it failed", () => {
    const l = lookOf("range-1", range);
    expect(l.tone).toBe("held");
    expect(l.read.map((r) => r.k)).toEqual(["Position", "BNB price", "Its range"]);
    expect(l.read.find((r) => r.k === "BNB price")?.v).toBe("436.3 USDT");
    expect(l.decision).toMatch(/its leash allows 0\.05 USDT in all and that is spent/);
    expect(l.gauge?.kind).toBe("range");
    expect(tickerLine(l)?.what).toMatch(/held: its leash cap is spent/);
  });

  it("lists Yield-1's money once and draws the rates", () => {
    const l = lookOf("yield-1", yieldRow);
    expect(l.read.map((r) => r.k)).toEqual(["USDT held", "Kept back", "Idle"]);
    expect(l.gauge).toEqual({ kind: "rates", venus: 0.02592458163044995, aave: 0.014648711835513176 });
    expect(l.visor).toBe("2.59%");
    expect(l.decision).toMatch(/^Nothing idle to move/);
    expect(stepWords("mint", "yield-1")).toBe("Supplied to Venus");
    expect(stepWords("mint", "range-1")).toBe("Opened the new position");
  });

  it("never invents a reading or a look", () => {
    expect(lookOf("guard-1", null).decision).toBe("Its record could not be read just now.");
    const bare = lookOf("guard-1", { ...guard, latest: { ...guard.latest!, readings: {} } });
    expect(bare.read).toEqual([]);
    expect(bare.gauge).toBeNull();
    const asleep = lookOf("range-1", { ...range, pose: "asleep", why: "Paused by us." });
    expect(asleep.tone).toBe("asleep");
    expect(tickerLine(asleep)).toBeNull();
  });

  it("finds a cap only where the agent said its cap stopped it", () => {
    expect(capSpent(range.latest!.reason)).toEqual({ used: "0.05", of: "0.05" });
    expect(capSpent("Health factor 51.18 is above its 3.00 trigger")).toBeNull();
  });

  it("keeps a far-off price and a narrow band both visible on the gauge", () => {
    const w = rangeWindow({ price: 436.3, low: 776.4, high: 792.9 });
    expect(w.from).toBeLessThan(436.3);
    expect(w.to).toBeGreaterThan(792.9);
    expect(hfAt(1)).toBe(0);
    expect(hfAt(100)).toBe(1);
    expect(hfAt(1000)).toBe(1);
  });

  it("counts the census from the last call, and says when that was", () => {
    // [id, job, flags, last call, last answer, misses, ms]; flag 4 = answered.
    const rows: [string, number, number, number | null, number | null, number | null, number | null][] = [
      ["1", 0, 4 | 2, 1_000, 1_000, 0, 300],
      ["2", 0, 0, 2_000, null, 3, null],
      ["3", 1, 4, 1_500, 1_500, 0, 200],
      ["4", 1, 0, null, null, null, null],
    ];
    expect(censusOf(rows)).toEqual({ answered: 2, lastCallAt: new Date(2_000_000).toISOString() });
    expect(censusOf([])).toEqual({ answered: 0, lastCallAt: null });
  });

  it("narrows the listed agents to the ones that answered in a day and the ones for hire", () => {
    const readAt = new Date(200_000 * 1000).toISOString();
    const rows: { 4: number | null }[] = [{ 4: 200_000 - 60 }, { 4: 200_000 - 86_399 }, { 4: 200_000 - 86_400 }, { 4: null }];
    expect(funnelOf({ readAt, listed: 840, hireable: 28, agents: rows })).toEqual({ listed: 840, inDay: 2, hireable: 28 });
  });
});
