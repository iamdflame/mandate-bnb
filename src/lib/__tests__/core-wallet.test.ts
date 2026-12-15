import { describe, expect, it } from "vitest";
import checkEnvelope from "../../../design/lab-data/check.json";
import { snapshotAction, snapshotTurns } from "@/lib/lab/fixture";
import { agentsOf, houseAgentsOf, type HireIn, type YourAgent } from "@/lib/view/yours";
import { accountOf, agentsOn, eventOfHire, eventsOf, pointOf, poolOf, positionAmounts, shortAmount, timelapse, venusOf, type CheckIn } from "@/lib/core/wallet";
import { bnbAtTick } from "@/lib/scenes/inputs";
import { mergeChecks, ownedWallets, type WalletCheck } from "@/lib/core/checks";
import type { LeashIn } from "@/lib/view/yours";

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
  it("names a token recorded by its contract address by its symbol (the founder's Guard-1 job in $U, 14 Dec)", () => {
    const e = eventOfHire({ ref: "hire.344123", name: "Guard-1", job: "guard" }, { ...hire, kind: "escrow-job", amount: "10000000000000000", asset: "0xcE24439F2D9C6a2289F741120FE202248B666666" })!;
    expect(e.amount).toEqual({ value: "0.01", token: "$U" });
  });
});

describe("shortAmount", () => {
  it("keeps three significant figures under one", () => {
    expect(shortAmount("0.064775720916622458")).toBe("0.0648");
    expect(shortAmount("1.23456")).toBe("1.23");
    expect(shortAmount("0")).toBe("0");
  });
});

/*
  The founder's desk on 14 Dec: their own wallet held $0.73 idle, and Yield-1,
  on its leash, supplied 0.999 USDT to Venus from the passkey wallet they own.
  The desk read only the first wallet, and the supply (not entered as
  collateral) was read as nothing: "loan not read" and a dollar short.
*/
describe("the person's wallets, read as one", () => {
  const ME = "0xf910fc2fd395128a894e9754be56479f05b54121";
  const AGENT = "0x9acce706b1e6f286b8d2b533f1ec5848b3746f09";
  const own: WalletCheck = {
    blockNumber: "139300000",
    venus: { active: false, collateralUsd: 0, borrowUsd: 0, healthFactor: null, liquidityUsd: 0, shortfallUsd: 0, markets: [], suppliedUsd: 0, supplies: [] },
    positions: [],
    idle: { holdings: [{ symbol: "BNB", amount: 0.001, usd: 0.6 }, { symbol: "USDT", amount: 0.13, usd: 0.13 }], totalUsd: 0.73, bnbUsd: 600 },
    unread: [],
  };
  const agentWallet: WalletCheck = {
    blockNumber: "139300002",
    venus: { active: true, collateralUsd: 0, borrowUsd: 0, healthFactor: null, liquidityUsd: 0, shortfallUsd: 0, markets: [], suppliedUsd: 0.999193, supplies: [{ vToken: "0xfD5840Cd36d94D7229439859C0112a4185BC0255", symbol: "USDT", suppliedUsd: 0.999193 }] },
    positions: [],
    idle: { holdings: [{ symbol: "USDT", amount: 0.000807, usd: 0.000807 }], totalUsd: 0.000807, bnbUsd: 600 },
    unread: [],
  };
  const leash = (over: Partial<LeashIn>): LeashIn => ({ id: "1", wallet: AGENT, slug: "yield-1", owner: ME, dailyUsdt: "1", expiry: Date.parse("2026-12-19T10:00:00Z") / 1000, grantedAt: "2026-12-12T10:00:00Z", revokedAt: null, agent: "Yield-1", runs: [], ...over });
  const at = "2026-12-14T09:00:00.000Z";

  it("counts a supply that is not collateral, on its own wallet", () => {
    const a = accountOf(agentWallet)!;
    expect(a.suppliedUsd).toBeCloseTo(0.999193, 6);
    expect(a.valueUsd!).toBeCloseTo(0.999193 + 0.000807, 6);
    expect(venusOf(agentWallet)).toEqual({ hf: null, collateralUsd: 0, borrowUsd: 0, suppliedUsd: 0.999193 });
  });

  it("finds the passkey wallets the person owns through their leashes, each once", () => {
    const now = Date.parse(at);
    expect(ownedWallets([leash({}), leash({ id: "2", slug: "guard-1", agent: "Guard-1" })], ME, {}, now)).toEqual([{ address: AGENT, label: "Passkey wallet", who: ["Yield-1", "Guard-1"] }]);
    // A leash on their own wallet, or one someone else granted, is not another wallet of theirs.
    expect(ownedWallets([leash({ wallet: ME })], ME)).toEqual([]);
    expect(ownedWallets([leash({ owner: "0x1111111111111111111111111111111111111111" })], ME)).toEqual([]);
    // A revoked or ended leash leaves the wallet theirs, with no agent working on it.
    expect(ownedWallets([leash({ revokedAt: "2026-12-13T10:00:00Z" }), leash({ id: "2", slug: "guard-1", agent: "Guard-1", expiry: now / 1000 - 60 })], ME, {}, now)).toEqual([{ address: AGENT, label: "Passkey wallet", who: [] }]);
  });

  it("says a stopped leash is revoked or ended on the stage, never asleep", () => {
    const now = Date.parse(at);
    const word = (l: LeashIn) => agentsOn(agentsOf({ leashes: [l], hires: [], now }), {}, now)[0]!.word;
    expect(word(leash({ revokedAt: "2026-12-14T05:27:45Z" }))).toBe("revoked");
    expect(word(leash({ expiry: now / 1000 - 60 }))).toBe("ended");
    // A live leash is neither; with no turn yet it is dozing (not answering), which is its true pose.
    expect(word(leash({}))).not.toMatch(/revoked|ended/);
  });

  it("adds both wallets into one account, and says which they are", () => {
    const m = mergeChecks({ state: "ok", data: own, at }, "Your wallet", [{ address: AGENT, label: "Passkey wallet", who: ["Yield-1"], read: { state: "ok", data: agentWallet, at } }], ME);
    expect(m.state).toBe("ok");
    const c = (m as { data: WalletCheck }).data;
    const a = accountOf(c)!;
    expect(a.valueUsd!).toBeCloseTo(0.73 + 0.000807 + 0.999193, 6);
    expect(a.suppliedUsd).toBeCloseTo(0.999193, 6);
    expect(c.venus!.healthFactor).toBeNull();
    expect(c.idle!.holdings.find((h) => h.symbol === "USDT")!.amount).toBeCloseTo(0.130807, 6);
    expect(c.blockNumber).toBe("139300002");
    expect(a.wallets.map((w) => [w.label, w.state, w.who])).toEqual([
      ["Your wallet", "ok", []],
      ["Passkey wallet", "ok", ["Yield-1"]],
    ]);
  });

  it("keeps the total a hole while a wallet is still coming or did not answer", () => {
    const loading = mergeChecks({ state: "ok", data: own, at }, "Your wallet", [{ address: AGENT, label: "Passkey wallet", who: ["Yield-1"], read: { state: "loading" } }], ME);
    const a = accountOf((loading as { data: WalletCheck }).data)!;
    expect(a.valueUsd).toBeNull();
    expect(a.reading).toBe(true);
    const failed = mergeChecks({ state: "ok", data: own, at }, "Your wallet", [{ address: AGENT, label: "Passkey wallet", who: ["Yield-1"], read: { state: "unread", why: "It answered 502." } }], ME);
    const b = accountOf((failed as { data: WalletCheck }).data)!;
    expect(b.valueUsd).toBeNull();
    expect(b.reading).toBe(false);
    expect(b.unread).toContain("passkey wallet");
  });

  it("leaves supply that Venus did not report as not read, never as none", () => {
    const a = accountOf({ ...agentWallet, venus: { ...agentWallet.venus!, suppliedUsd: undefined }, unread: ["Venus supply"] })!;
    expect(a.suppliedUsd).toBeNull();
    expect(a.valueUsd).toBeNull();
  });

  it("reads Venus markets entered but not priced as not read, never as $0", () => {
    const a = accountOf({ ...own, venus: { active: true } })!;
    expect(a.collateralUsd).toBeNull();
    expect(a.valueUsd).toBeNull();
  });

  it("watches the loan closest to liquidation when both wallets borrow", () => {
    const loan = (hf: number): WalletCheck => ({ ...own, venus: { active: true, collateralUsd: 4, borrowUsd: 1, healthFactor: hf, suppliedUsd: 0 } });
    const m = mergeChecks({ state: "ok", data: loan(3.2), at }, "Your wallet", [{ address: AGENT, label: "Passkey wallet", who: ["Guard-1"], read: { state: "ok", data: loan(1.4), at } }], ME);
    const v = (m as { data: WalletCheck }).data.venus!;
    expect(v.healthFactor).toBe(1.4);
    expect(v.borrowUsd).toBe(2);
    expect(v.collateralUsd).toBe(8);
  });
});
