import { describe, expect, it } from "vitest";
import checkEnvelope from "../../../design/lab-data/check.json";
import { snapshotAction, snapshotTurns } from "@/lib/lab/fixture";
import { houseAgentsOf, type HireIn, type YourAgent } from "@/lib/view/yours";
import { accountOf, agentsOn, eventOfHire, eventsOf, pointOf, poolOf, positionAmounts, shortAmount, timelapse, venusOf, type CheckIn } from "@/lib/core/wallet";
import { bnbAtTick } from "@/lib/scenes/inputs";

/** The demo account's chain check, as /api/v1/diagnose answered it at 22:00 UTC, 13 Dec 2026. */
const CHECK = (checkEnvelope as unknown as { data: CheckIn }).data;
const NOW = Date.parse("2026-12-13T15:40:22Z");

/** Our four on the demo account, from the turns saved on 13 Dec (Grid-1 paused, no turns). */
function house(): YourAgent[] {
  const runs = (slug: "guard-1" | "range-1" | "yield-1" | "grid-1") => snapshotTurns(slug).map((r) => ({ at: r.at, mode: r.mode, outcome: r.outcome, reason: r.reason, readings: r.readings ?? {}, txs: r.txs ?? [] }));
  const last = (slug: "guard-1" | "range-1" | "yield-1" | "grid-1") => {
    const a = snapshotAction(slug);
    return a ? { at: a.at, mode: a.mode, outcome: a.outcome, reason: a.reason, readings: a.readings ?? {}, txs: a.txs ?? [] } : null;
  };
  return houseAgentsOf(
    [
      { slug: "guard-1", tokenId: "344123", name: "Guard-1", job: "health-factor", cadenceMin: 10, paused: null, runs: runs("guard-1"), lastAction: last("guard-1") },
      { slug: "range-1", tokenId: "344119", name: "Range-1", job: "rebalancing", cadenceMin: 15, paused: null, runs: runs("range-1"), lastAction: last("range-1") },
      { slug: "yield-1", tokenId: "344122", name: "Yield-1", job: "yield-optimisation", cadenceMin: 360, paused: null, runs: runs("yield-1"), lastAction: last("yield-1") },
      { slug: "grid-1", tokenId: "344121", name: "Grid-1", job: "grid-trading", cadenceMin: null, paused: { reason: "Paused by us." }, runs: [], lastAction: null },
    ],
    NOW,
  );
}

describe("positionAmounts", () => {
  it("holds only token1 above its range and only token0 below it", () => {
    const L = 1e18;
    const above = positionAmounts(L, -61121, -66760, -66550);
    expect(above.a0).toBe(0);
    expect(above.a1).toBeCloseTo(L * (Math.pow(1.0001, -66550 / 2) - Math.pow(1.0001, -66760 / 2)), 0);
    const below = positionAmounts(L, -70000, -66760, -66550);
    expect(below.a1).toBe(0);
    expect(below.a0).toBeGreaterThan(0);
    const inside = positionAmounts(L, -66650, -66760, -66550);
    expect(inside.a0).toBeGreaterThan(0);
    expect(inside.a1).toBeGreaterThan(0);
  });
});

describe("the demo account's money", () => {
  it("prices its open USDT/WBNB positions at the pool's tick", () => {
    const pool = poolOf(CHECK)!;
    expect(pool.price).toBeCloseTo(bnbAtTick(-61121), 6);
    expect(pool.price!).toBeGreaterThan(400);
    expect(pool.positions.map((p) => p.id).sort()).toEqual(["7408923", "7408925", "7546488"]);
    for (const p of pool.positions) {
      expect(p.lo).toBeLessThan(p.hi);
      expect(p.inRange).toBe(false);
      expect(p.usd!).toBeGreaterThan(0);
      expect(p.usd!).toBeLessThan(1);
    }
  });

  it("adds idle cash, collateral less debt, and positions into one value", () => {
    const a = accountOf(CHECK)!;
    expect(a.idleUsd).toBeCloseTo(0.9235619787243519, 9);
    expect(a.collateralUsd).toBeCloseTo(3.886207, 6);
    expect(a.borrowUsd).toBeCloseTo(0.06074, 6);
    expect(a.valueUsd!).toBeCloseTo(a.idleUsd! + a.collateralUsd! - a.borrowUsd! + a.poolUsd!, 9);
    expect(a.block).toBe("139182207");
  });

  it("has no total when a part was not read, never a sum with a hole", () => {
    const a = accountOf({ ...CHECK, idle: null })!;
    expect(a.idleUsd).toBeNull();
    expect(a.valueUsd).toBeNull();
    expect(accountOf(null)).toBeNull();
  });

  it("reads no loan as no health factor", () => {
    expect(venusOf(CHECK)!.hf).toBeCloseTo(51.18481396114587, 9);
    expect(venusOf({ ...CHECK, venus: { collateralUsd: 2, borrowUsd: 0, healthFactor: null } })!.hf).toBeNull();
  });
});

describe("our agents on the demo account", () => {
  const agents = house();
  const core = agentsOn(agents, {}, NOW);
  const by = (n: string) => core.find((c) => c.name === n)!;

  it("puts each at the place it works", () => {
    expect(by("Guard-1").node).toBe("venus");
    expect(by("Yield-1").node).toBe("venus");
    expect(by("Range-1").node).toBe("pool");
    expect(by("Grid-1").node).toBe("pool");
  });

  it("says Guard-1's reading and the trigger it acts under, from its last turn", () => {
    const g = by("Guard-1");
    expect(g.figure).toBe("hf 51.19");
    expect(g.line).toEqual({ value: 3, label: "acts under 3.00" });
    expect(g.state).toBe("awake");
    expect(g.series.length).toBe(100);
    expect(g.series[0]!.t).toBeLessThan(g.series[99]!.t);
  });

  it("shows Range-1 as needing its owner, with its spent cap in its own words", () => {
    const r = by("Range-1");
    expect(r.state).toBe("needs");
    expect(r.word).toBe("needs you");
    expect(r.need).toMatch(/lifetime USDT cap is spent/);
    expect(r.figure).toMatch(/^bnb \d+\.\d$/);
    expect(r.cap).toEqual({ label: "USDT it may still put in", left: 0, of: null, unit: "USDT" });
    const p = r.series[r.series.length - 1]!;
    expect(p.lo).toBeLessThan(p.hi!);
    expect(p.v).toBeLessThan(p.lo!);
    expect(r.lastAction?.txs.length).toBe(3);
  });

  it("keeps Grid-1 paused, with nothing to draw", () => {
    const g = by("Grid-1");
    expect(g.state).toBe("paused");
    expect(g.series).toEqual([]);
    expect(g.figure).toBeNull();
  });

  it("counts only the turns in the last day", () => {
    const g = by("Guard-1");
    expect(g.day.turns).toBeGreaterThan(0);
    expect(g.day.turns).toBeLessThanOrEqual(144);
    expect(g.day.acted).toBe(0);
  });

  it("plays every turn as an event, oldest first, in its own words", () => {
    const events = eventsOf(core, {}, agents, []);
    expect(events.length).toBe(300);
    for (let i = 1; i < events.length; i++) expect(events[i]!.t).toBeGreaterThanOrEqual(events[i - 1]!.t);
    const look = events.find((e) => e.name === "Guard-1")!;
    expect(look.kind).toBe("look");
    expect(look.text).toMatch(/Health factor/);
    expect(look.amount).toBeNull();
  });

  it("labels what a turn read, and marks a look its owner must unblock", () => {
    const events = eventsOf(core, {}, agents, []);
    const g = [...events].reverse().find((e) => e.name === "Guard-1")!;
    expect(g.read[0]).toEqual(["Health factor", "51.19"]);
    expect(g.read).toContainEqual(["It repays under", "3.00"]);
    expect(g.blocked).toBe(false);
    const r = [...events].reverse().find((e) => e.name === "Range-1")!;
    expect(r.read.map(([k]) => k)).toEqual(["BNB at the pool", "Its range", "Position", "USDT it may still put in"]);
    expect(r.read[1]![1]).toMatch(/^776\.\d to 792\.\d USDT$/);
    expect(r.blocked).toBe(true);
    const y = [...events].reverse().find((e) => e.name === "Yield-1")!;
    expect(y.read).toContainEqual(["Kept for repayments", "0.1 USDT"]);
  });

  it("reads a recenter as money out and back, with its first transaction", () => {
    const r = by("Range-1");
    const e = eventsOf([{ ...r }], { [r.ref]: [r.lastAction!] }, agents, [])[0]!;
    expect(e.kind).toBe("act");
    expect(e.flow).toBe("both");
    expect(e.tx).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("reads a Yield-1 supply as money out, with its amount", () => {
    const y = by("Yield-1");
    const p = pointOf("yield", y.lastAction!);
    expect(p?.acted).toBe(true);
    const e = eventsOf([y], { [y.ref]: [y.lastAction!] }, agents, [])[0]!;
    expect(e.flow).toBe("out");
    expect(e.amount?.token).toBe("USDT");
    expect(Number(e.amount?.value)).toBeGreaterThan(0);
  });

  it("compresses a window into a time-lapse and says its speed", () => {
    const events = eventsOf(core, {}, agents, []);
    const from = NOW - 86_400_000;
    const tl = timelapse(events, from, NOW, 48_000);
    expect(tl.speed).toBe(1800);
    expect(tl.every((x) => x.at >= 0 && x.at <= 48_000)).toBe(true);
    expect(tl.every((x) => x.e.kind !== "skip")).toBe(true);
  });
});

describe("a hire", () => {
  const hire: HireIn = { kind: "paid-call", agentId: "363709", agentName: "Some Agent", category: null, tx: "0x" + "a".repeat(64), amount: "10000000000000000", asset: "USDT", completed: true, onChain: true, at: "2026-12-13T12:00:00Z", sponsored: false };
  it("is money out of the wallet to the agent hired, in whole tokens", () => {
    const e = eventOfHire({ ref: "hire.363709", name: "Some Agent", job: null }, hire)!;
    expect(e.kind).toBe("hire");
    expect(e.flow).toBe("out");
    expect(e.amount).toEqual({ value: "0.01", token: "USDT" });
    expect(e.text).toBe("Paid call: it answered.");
  });
  it("is left out when its time is not on record", () => {
    expect(eventOfHire({ ref: "hire.1", name: "x", job: null }, { ...hire, at: null })).toBeNull();
  });
});

describe("shortAmount", () => {
  it("keeps three significant figures under one", () => {
    expect(shortAmount("0.064775720916622458")).toBe("0.0648");
    expect(shortAmount("1.23456")).toBe("1.23");
    expect(shortAmount("0")).toBe("0");
  });
});
