import { describe, expect, it } from "vitest";
import type { CrewRun } from "@/lib/live/crew";
import { beatLength, needOf, restingState, sceneMoment, stepsOf, stillOfRun, SCENE_STATES } from "@/lib/scenes/state";
import { bnbAtTick, courierInputsOf, guardInputsOf, keeperInputsOf } from "@/lib/scenes/inputs";
import { guardBand, guardSays, keeperSays, courierSays, STATE_WORD } from "@/lib/scenes/words";
import { slotBudget } from "@/components/characters/clock";
import { riveInputsOf } from "@/components/scenes/contract";

const AT = "2026-12-13T06:35:44.230Z";
const run = (o: Partial<CrewRun>): CrewRun => ({ at: AT, mode: "live", outcome: "nothing", reason: "Health factor 51.19 is above its 3.00 trigger, so there is nothing to do.", readings: {}, txs: [], ...o });

// Guard-1's latest run as /api/v1/agents/guard-1/runs served it (13 Dec, 06:35 UTC).
const GUARD_LIVE = run({ readings: { debt: "0.060779067456253994", usdt: "0.1", trigger: 3, borrowUsd: 0.060748, repaidToday: "0", healthFactor: 51.18718640942912, collateralUsd: 3.886899 } });
// Range-1's, the same morning: out of range, and its contract's lifetime USDT cap is spent.
const RANGE_LIVE = run({
  reason: "Position #7546488 is out of range (tick -61231 is above [-66760, -66550)), but a new range could not be opened: RecipientBound's lifetime USDT cap is spent (0.05 of 0.05). It does not start a recenter it cannot finish.",
  readings: { tick: -61231, range: [-66760, -66550], capsLeft: { usdt: "0", wbnb: "0.0493" }, position: "7546488", liquidity: "281247250708581348" },
});

describe("scene states, from the crew's poses and beats (13 Dec)", () => {
  it("holds each pose as a resting state, and needs-you outranks every one", () => {
    expect(restingState("on-duty")).toBe("idle");
    expect(restingState("asleep")).toBe("asleep");
    expect(restingState("alarmed")).toBe("alarmed");
    expect(restingState("failed")).toBe("failing");
    for (const pose of ["on-duty", "asleep", "alarmed", "failed"] as const) expect(restingState(pose, { limit: "x" })).toBe("needs-you");
    expect(SCENE_STATES).toHaveLength(8);
  });

  it("plays an acted run as acting, then celebrating; the other beats once each", () => {
    expect(stepsOf("celebrating").map((s) => s.state)).toEqual(["acting", "celebrating"]);
    expect(stepsOf("acting").map((s) => s.state)).toEqual(["acting"]);
    expect(stepsOf("checking").map((s) => s.state)).toEqual(["checking"]);
    expect(stepsOf("failing").map((s) => s.state)).toEqual(["failing"]);
    expect(beatLength("celebrating")).toBe(2400 + 1600);
  });

  it("walks a beat's steps by elapsed time, each with its own play key, then holds the pose", () => {
    const beat = { beat: "celebrating" as const, id: 41 };
    expect(sceneMoment({ pose: "on-duty", beat, elapsedMs: 0 })).toEqual({ state: "acting", play: "41:0", next: 2400 });
    expect(sceneMoment({ pose: "on-duty", beat, elapsedMs: 2500 })).toEqual({ state: "celebrating", play: "41:1", next: 1500 });
    expect(sceneMoment({ pose: "on-duty", beat, elapsedMs: 4000 })).toEqual({ state: "idle", play: null, next: null });
    expect(sceneMoment({ pose: "on-duty" })).toEqual({ state: "idle", play: null, next: null });
  });

  it("holds a failure's end frame once its beat is over: failing with no play key", () => {
    const beat = { beat: "failing" as const, id: 7 };
    expect(sceneMoment({ pose: "failed", beat, elapsedMs: 100 })).toMatchObject({ state: "failing", play: "7:0" });
    expect(sceneMoment({ pose: "failed", beat, elapsedMs: 1700 })).toEqual({ state: "failing", play: null, next: null });
  });

  it("lets needs-you outrank a beat that lands while it waits", () => {
    expect(sceneMoment({ pose: "alarmed", need: { limit: "cap" }, beat: { beat: "checking", id: 3 }, elapsedMs: 10 })).toEqual({ state: "needs-you", play: null, next: null });
  });

  it("draws a replayed run in the state it ended in", () => {
    expect(stillOfRun(run({ outcome: "acted", txs: [{ step: "mint", tx: "0xa3f0" }] }))).toBe("celebrating");
    expect(stillOfRun(run({ outcome: "partial" }))).toBe("acting");
    expect(stillOfRun(run({ outcome: "failed", reason: "A transaction did not land: reverted" }))).toBe("failing");
    expect(stillOfRun(GUARD_LIVE)).toBe("idle");
    expect(stillOfRun(run({ readings: { healthFactor: 1.4, trigger: 3 } }))).toBe("alarmed");
    expect(stillOfRun(run({ outcome: "skipped", reason: "Its leash lapsed on 2026-12-15, so it cannot act." }))).toBe("asleep");
    expect(stillOfRun(RANGE_LIVE, needOf(RANGE_LIVE))).toBe("needs-you");
  });

  it("reads the limit an agent stopped at from its own words, and invents none", () => {
    expect(needOf(RANGE_LIVE)).toEqual({ limit: "RecipientBound's lifetime USDT cap is spent (0.05 of 0.05)" });
    expect(needOf(run({ reason: "Health factor 2.10 is under its 3.00 trigger, but it has already repaid its 0.05 USDT for today." }))).toEqual({ limit: "Its 0.05 USDT daily repay cap is used" });
    expect(needOf(run({ reason: "Health factor 2.10 is under its 3.00 trigger, but the account holds no USDT to repay with." }))).toEqual({ limit: "The account holds no USDT to repay with" });
    // An agent on a person's leash, blocked on the approval only its owner can give (lib/leash/run).
    expect(needOf(run({ reason: "The wallet has not approved Venus to take USDT for repayment. Its owner approves the budget once, from /leash." }))).toEqual({ limit: "The wallet has not approved Venus to take USDT for repayment" });
    expect(needOf(run({ reason: "The wallet has not approved Venus to take its USDT, so there is nothing it may supply. Its owner approves the budget once, from /leash." }))).toEqual({ limit: "The wallet has not approved Venus to take its USDT" });
    expect(needOf(GUARD_LIVE)).toBeNull();
    expect(needOf(run({ reason: "Only 0 USDT is idle above the 0.1 it keeps for Guard-1's repayments, under its 0.01 minimum move." }))).toBeNull();
  });
});

describe("scene inputs, from what a run recorded", () => {
  it("reads Guard-1's health factor, and tells no debt from not read", () => {
    expect(guardInputsOf(GUARD_LIVE)).toMatchObject({ hf: 51.18718640942912, trigger: 3, liquidation: 1, repaid: null });
    expect(guardInputsOf(run({ readings: { healthFactor: null, debt: "0", trigger: 3 } })).hf).toBeNull();
    expect(guardInputsOf(run({ readings: { healthFactor: null, debt: "0.06", trigger: 3 } })).hf).toBeUndefined();
    expect(guardInputsOf(run({ readings: {} })).hf).toBeUndefined();
    expect(guardInputsOf(null)).toMatchObject({ hf: undefined, trigger: null });
    const acted = guardInputsOf(run({ outcome: "acted", readings: { healthFactor: 2.6, trigger: 3, amount: "0.02", healthFactorAfter: 3.4, debt: "0.06" } }));
    expect(acted).toMatchObject({ hf: 2.6, hfAfter: 3.4, repaid: "0.02" });
  });

  it("prices Range-1's ticks as BNB in USDT, its range low to high", () => {
    expect(bnbAtTick(0)).toBe(1);
    const k = keeperInputsOf(RANGE_LIVE);
    expect(k.price!).toBeCloseTo(456.14, 1);
    expect(k.lower!).toBeCloseTo(776.4, 1);
    expect(k.upper!).toBeCloseTo(792.88, 1);
    expect(k.lower!).toBeLessThan(k.upper!);
    expect(k.recenterTo).toBeNull();
    expect(keeperInputsOf(run({ readings: {} }))).toMatchObject({ price: null, lower: null, upper: null });
  });

  it("reads a recenter as the old range, the price it found and the range it opened", () => {
    const acted = run({
      outcome: "acted",
      readings: { tick: -64180, range: [-64330, -64120], before: { tokenId: "1", range: [-66760, -66550], tick: -64180 }, after: { tokenId: "2", range: [-64330, -64120], tick: -64180 } },
      txs: [{ step: "withdraw", tx: "0x1" }, { step: "collect", tx: "0x2" }, { step: "mint", tx: "0x3" }],
    });
    const k = keeperInputsOf(acted);
    expect(k.lower!).toBeCloseTo(776.4, 1);
    expect(k.recenterTo![0]).toBeCloseTo(bnbAtTick(-64120), 6);
    expect(k.recenterTo![1]).toBeCloseTo(bnbAtTick(-64330), 6);
    expect(k.price!).toBeCloseTo(bnbAtTick(-64180), 6);
  });

  it("reads Yield-1's rate, its idle cash and the receipt of a supply", () => {
    const yesterday = run({ readings: { usdt: "0.1", block: 139047659, aaveApr: 0.014811042138086736, reserve: "0.1", venusApr: 0.02731085979866504, suppliedToday: "0" } });
    expect(courierInputsOf(yesterday)).toMatchObject({ amount: null, apr: 0.02731085979866504, destination: "Venus", receiptTx: null, idle: "0", elsewhere: { name: "Aave" } });
    const supplied = courierInputsOf(run({ outcome: "acted", readings: { usdt: "0.25", reserve: "0.1", venusApr: 0.03, amount: "0.1" }, txs: [{ step: "mint", tx: "0xa3f0eebb" }] }));
    expect(supplied).toMatchObject({ amount: "0.1", receiptTx: "0xa3f0eebb", idle: "0.15" });
    expect(courierInputsOf(run({ readings: { usdt: "0.1" } })).idle).toBeNull();
    // A supply that landed but did nothing gets no receipt.
    expect(courierInputsOf(run({ outcome: "failed", readings: { venusApr: 0.03 }, txs: [{ step: "mint", tx: "0xdead" }] })).receiptTx).toBeNull();
  });
});

describe("the moving budget and the Rive seam", () => {
  it("lets four stages move on a desktop, two on a tablet, one on a phone", () => {
    expect([1440, 1024, 1023, 900, 768, 767, 390].map(slotBudget)).toEqual([4, 4, 2, 2, 2, 1, 1]);
  });

  it("names a Rive state machine's inputs as the scene contract does, and never sends an unknown as 0", () => {
    expect(riveInputsOf("guard", "idle", guardInputsOf(GUARD_LIVE), SCENE_STATES)).toEqual({ state: 0, hf: 51.18718640942912, trigger: 3, liquidation: 1, noDebt: false });
    const unread = riveInputsOf("guard", "asleep", { hf: undefined, trigger: null, liquidation: 1 }, SCENE_STATES);
    expect(unread).toEqual({ state: 1, liquidation: 1, noDebt: false });
    const keeper = riveInputsOf("keeper", "acting", { price: 590, lower: 598, upper: 632, recenterTo: [581, 600], pair: "BNB/USDT" }, SCENE_STATES);
    expect(keeper).toEqual({ state: 5, price: 590, lower: 598, upper: 632, recenterToLower: 581, recenterToUpper: 600 });
    expect(riveInputsOf("courier", "celebrating", { amount: "0.1", apr: 0.0273, destination: "Venus", receiptTx: "0xa3f0" }, SCENE_STATES)).toEqual({ state: 6, amount: 0.1, apr: 0.0273 });
    expect(riveInputsOf("grid", "needs-you", { price: 603, levels: [596, 602], filled: [1, 0] }, SCENE_STATES)).toEqual({ state: 7, price: 603, levelsCount: 2, filledCount: 2, lastFilled: 0 });
  });
});

describe("what a scene says", () => {
  it("speaks Guard-1's real reading, and says not read when it was not", () => {
    const i = guardInputsOf(GUARD_LIVE);
    expect(guardBand(i)).toBe("calm");
    expect(guardSays({ name: "Guard-1", ours: true }, "idle", i)).toBe("Guard-1, ours, on duty. The loan's health factor is 51.19, against its 3.00 trigger; Venus liquidates at 1.00.");
    expect(guardSays({ name: "Guard-1" }, "idle", { hf: undefined, trigger: 3, liquidation: 1 })).toContain("was not read");
    expect(guardBand({ hf: 2.9, trigger: 3, liquidation: 1 })).toBe("under");
    expect(guardBand({ hf: 3.5, trigger: 3, liquidation: 1 })).toBe("near");
    expect(guardBand({ hf: 0.98, trigger: 3, liquidation: 1 })).toBe("liquidation");
    expect(guardBand({ hf: null, trigger: 3, liquidation: 1 })).toBe("no-debt");
  });

  it("speaks Range-1 out of range with the limit it stopped at", () => {
    const s = keeperSays({ name: "Range-1", ours: true }, "needs-you", keeperInputsOf(RANGE_LIVE), needOf(RANGE_LIVE)!.limit);
    expect(s).toBe("Range-1, ours, needs you. BNB is at 456 USDT, below its range of 776 to 793. It stopped at a limit. RecipientBound's lifetime USDT cap is spent (0.05 of 0.05).");
  });

  it("speaks a supply with its receipt", () => {
    const s = courierSays({ name: "Yield-1" }, "celebrating", { amount: "0.1", apr: 0.0273, destination: "Venus", receiptTx: "0xa3f0eebb1234567890", idle: "0" });
    expect(s).toBe("Yield-1, done. Venus pays 2.73% a year on USDT. 0 USDT is idle above the reserve it keeps. It supplied 0.1 USDT to Venus in 0xa3f0…7890.");
  });

  it("has a word for every state, and none uses a dash or a dot", () => {
    for (const w of Object.values(STATE_WORD)) expect(w).not.toMatch(/[—·]/);
  });
});
