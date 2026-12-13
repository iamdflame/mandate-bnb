/**
 * /diagnose does not recommend one of ours for a wallet its own record says it
 * cannot act on.
 *
 * 13 Dec: with the demo account, /diagnose said "Hire Mandate Range-1" for its
 * out-of-range positions while Range-1's own latest run said a new range
 * could not be opened there, RecipientBound's lifetime USDT cap being spent.
 */

import { describe, expect, it } from "vitest";
import { cannotAct, heldOn } from "@/lib/diagnose/held";
import { referenceRegistrations } from "@/lib/house";

const DEMO = "0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90";
const run = (over: Partial<Parameters<typeof cannotAct>[0] & object> = {}) => ({ at: "2026-12-13T10:00:44Z", mode: "live" as const, outcome: "nothing" as const, reason: "", readings: {}, txs: [], ...over });

const SPENT =
  "Position #7546488 is out of range (tick -61159 is above [-66760, -66550)), but a new range could not be opened: RecipientBound's lifetime USDT cap is spent (0.05 of 0.05). It does not start a recenter it cannot finish.";

describe("what an agent's newest run says about acting", () => {
  it("reads the limit it stopped at, in its record's own words", () => {
    expect(cannotAct(run({ reason: SPENT }))).toBe("RecipientBound's lifetime USDT cap is spent (0.05 of 0.05)");
  });

  it("reads a last attempt that did not land, and a leash it cannot act through", () => {
    expect(cannotAct(run({ outcome: "failed", reason: "A transaction did not land: repayBorrow reverted" }))).toMatch(/^its last attempt did not land: A transaction did not land/);
    expect(cannotAct(run({ outcome: "skipped", reason: "Its leash lapsed on 2026-10-09, so it cannot act. Renewal is the leases job's, not the agent's." }))).toMatch(/lapsed/);
    expect(cannotAct(run({ outcome: "skipped", reason: "Stopped after 3 failed attempts in a row, so a failing transaction is not paid for every run." }))).toMatch(/^Stopped after/);
  });

  it("holds nothing against an agent that can act, or one whose read merely failed", () => {
    expect(cannotAct(run({ reason: "Health factor 51.19 is above its 3.00 trigger, so there is nothing to do." }))).toBeNull();
    expect(cannotAct(run({ outcome: "acted", reason: "Repaid 0.05 USDT." }))).toBeNull();
    expect(cannotAct(run({ outcome: "skipped", reason: "Could not finish reading the chain: timeout" }))).toBeNull();
    expect(cannotAct(run({ mode: "dry", outcome: "failed", reason: "a dry run sends nothing" }))).toBeNull();
    expect(cannotAct(null)).toBeNull();
  });
});

describe("our agents held on a wallet", () => {
  const range1 = referenceRegistrations()["range-1"]!.tokenId;
  const guard1 = referenceRegistrations()["guard-1"]!.tokenId;
  const runs = async () => ({
    "range-1": { last: run({ reason: SPENT }) },
    "guard-1": { last: run({ reason: "Health factor 51.19 is above its 3.00 trigger, so there is nothing to do." }) },
  });

  it("holds Range-1 on the account it acts on, while its cap is spent, and nothing that can act", async () => {
    const held = await heldOn(DEMO, runs);
    expect([...held.keys()]).toEqual([range1]);
    expect(held.get(range1)).toMatch(/cap is spent/);
    expect(held.has(guard1)).toBe(false);
    expect((await heldOn(DEMO.toLowerCase(), runs)).has(range1)).toBe(true);
  });

  it("holds nothing on any other wallet: our agents are not at work there", async () => {
    expect((await heldOn("0x00000000000000000000000000000000000000aa", runs)).size).toBe(0);
    expect((await heldOn("7546488", runs)).size).toBe(0);
  });

  it("puts it back once a newer run can act", async () => {
    const recovered = async () => ({ "range-1": { last: run({ outcome: "acted", reason: "Recentered position #7546488 into #7600001." }) } });
    expect((await heldOn(DEMO, recovered)).size).toBe(0);
  });

  it("recommends as before when the runs cannot be read", async () => {
    expect((await heldOn(DEMO, async () => Promise.reject(new Error("database timed out")))).size).toBe(0);
  });
});
