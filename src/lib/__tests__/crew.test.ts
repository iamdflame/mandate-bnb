import { describe, expect, it } from "vitest";
import { alarmOf, beatOf, crewState, type CrewRun } from "../live/crew";

const NOW = Date.parse("2026-12-13T05:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const run = (o: Partial<CrewRun>): CrewRun => ({ at: ago(5), mode: "live", outcome: "nothing", reason: "Health factor 51.19 is above its 3.00 trigger, so there is nothing to do.", readings: { healthFactor: 51.19, trigger: 3 }, txs: [], ...o });
const live = { expiry: Math.floor(NOW / 1000) + 86_400 };

describe("our agents on duty, as poses read from their own record (13 Dec)", () => {
  it("is on duty when it looked on its clock and there is nothing to do", () => {
    const s = crewState({ slug: "guard-1", cadenceMin: 10, paused: null, session: live, runs: [run({})], now: NOW });
    expect(s).toMatchObject({ pose: "on-duty", late: false, lastAt: ago(5), nextDue: ago(-5) });
    expect(s.why).toMatch(/nothing to do/);
  });

  it("is alarmed when what it watches is in trouble at its last look", () => {
    const s = crewState({ slug: "guard-1", cadenceMin: 10, paused: null, session: live, runs: [run({ readings: { healthFactor: 1.4, trigger: 3 } })], now: NOW });
    expect(s.pose).toBe("alarmed");
    expect(s.why).toBe("The loan it guards is at a health factor of 1.40, under its 3.00 trigger.");
    const range = crewState({ slug: "range-1", cadenceMin: 15, paused: null, session: live, runs: [run({ readings: { tick: -61239, range: [-66760, -66550] } })], now: NOW });
    expect(range.pose).toBe("alarmed");
    // In prices, as /diagnose words it (13 Dec): BNB at about 453 USDT, below a range near 777 to 793.
    expect(range.why).toMatch(/^The position it keeps is out of range: BNB is at 45\d\.\d USDT, below its range of 77\d\.\d to 79\d\.\d USDT\.$/);
  });

  it("is not alarmed by an old alarm its latest look has seen clear", () => {
    const s = crewState({ slug: "guard-1", cadenceMin: 10, paused: null, session: live, runs: [run({}), run({ at: ago(15), readings: { healthFactor: 1.2, trigger: 3 } })], now: NOW });
    expect(s.pose).toBe("on-duty");
  });

  it("is failed when its last live attempt did not land, skipped turns aside", () => {
    const runs = [run({ outcome: "skipped", reason: "Paused" }), run({ at: ago(8), outcome: "failed", reason: "A transaction did not land: repayBorrow reverted" })];
    expect(crewState({ slug: "guard-1", cadenceMin: 10, paused: null, session: live, runs, now: NOW })).toMatchObject({ pose: "failed", why: "A transaction did not land: repayBorrow reverted" });
  });

  it("sleeps, and says why, when paused, unleashed, revoked or lapsed, and is never drawn working then", () => {
    expect(crewState({ slug: "grid-1", cadenceMin: null, paused: { reason: "Paused by us: lost to holding." }, runs: [], now: NOW })).toMatchObject({ pose: "asleep", why: "Paused by us: lost to holding.", nextDue: null });
    expect(crewState({ slug: "yield-1", cadenceMin: 360, paused: null, session: null, runs: [run({})], now: NOW }).why).toMatch(/holds no session/);
    expect(crewState({ slug: "yield-1", cadenceMin: 360, paused: null, session: { ...live, revokedAt: ago(1) }, runs: [run({})], now: NOW }).why).toMatch(/revoked/);
    expect(crewState({ slug: "yield-1", cadenceMin: 360, paused: null, session: { expiry: Math.floor(NOW / 1000) - 60 }, runs: [run({})], now: NOW }).why).toMatch(/lapsed on 2026-12-13/);
    expect(crewState({ slug: "guard-1", cadenceMin: 10, paused: null, session: live, runs: [], now: NOW })).toMatchObject({ pose: "asleep", why: "No turn on record yet." });
  });

  it("reads a recorded skip for what it says: a lapse sleeps, a stop fails, neither is late", () => {
    const lapsed = run({ at: ago(300), outcome: "skipped", reason: "Its leash lapsed on 2026-12-15, so it cannot act. Renewal is the leases job's, not the agent's." });
    expect(crewState({ slug: "yield-1", cadenceMin: 10, paused: null, session: undefined, runs: [lapsed], now: NOW })).toMatchObject({ pose: "asleep", late: false });
    const stopped = run({ outcome: "skipped", reason: "Stopped after 3 failed attempts in a row, so a failing transaction is not paid for every run." });
    expect(crewState({ slug: "guard-1", cadenceMin: 10, paused: null, session: live, runs: [stopped], now: NOW }).pose).toBe("failed");
  });

  it("says late, asleep, after two cadences with no turn", () => {
    const s = crewState({ slug: "guard-1", cadenceMin: 10, paused: null, session: live, runs: [run({ at: ago(26) })], now: NOW });
    expect(s).toMatchObject({ pose: "asleep", late: true });
    expect(s.why).toBe("Late: its clock gives it a turn every 10 min, and its last was 26 min ago.");
  });

  it("does not decide on a session it has not read", () => {
    expect(crewState({ slug: "guard-1", cadenceMin: 10, paused: null, session: undefined, runs: [run({})], now: NOW }).pose).toBe("on-duty");
  });

  it("keeps its last action, with its transactions", () => {
    const acted = run({ at: ago(40), outcome: "acted", reason: "Repaid 0.02 USDT", txs: [{ step: "repayBorrow", tx: "0xabc" }] });
    expect(crewState({ slug: "guard-1", cadenceMin: 10, paused: null, session: live, runs: [run({}), acted], now: NOW }).lastAction).toEqual({ at: ago(40), txs: [{ step: "repayBorrow", tx: "0xabc" }] });
  });
});

describe("the beat a new run plays", () => {
  it("checks on a look, celebrates a verified act, fails a failure, and stays still for a skip", () => {
    expect(beatOf(run({}))).toBe("checking");
    expect(beatOf(run({ outcome: "acted" }))).toBe("celebrating");
    expect(beatOf(run({ outcome: "partial" }))).toBe("acting");
    expect(beatOf(run({ outcome: "failed" }))).toBe("failing");
    expect(beatOf(run({ outcome: "skipped" }))).toBeNull();
  });

  it("reads alarms only from what the run recorded", () => {
    expect(alarmOf(run({ readings: { healthFactor: "2.5", trigger: "3" } }))).toMatch(/2\.50, under its 3\.00/);
    expect(alarmOf(run({ readings: {} }))).toBeNull();
    expect(alarmOf(run({ readings: { tick: -66600, range: [-66760, -66550] } }))).toBeNull();
  });
});
