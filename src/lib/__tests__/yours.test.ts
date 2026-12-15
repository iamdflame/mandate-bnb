import { describe, expect, it } from "vitest";
import { activityOf, agentsOf, crewRunOf, needsOf, type HireIn, type LeashIn } from "../view/yours";

const NOW = Date.parse("2026-12-13T08:00:00Z");
const W = "0x003911A1dd39d21de18a4a54a8af8692cb62a301";
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const leash = (o: Partial<LeashIn>): LeashIn => ({
  id: "l1",
  wallet: W,
  slug: "guard-1",
  owner: null,
  dailyUsdt: "0.5",
  expiry: Math.floor(NOW / 1000) + 10 * 86_400,
  grantedAt: ago(600),
  revokedAt: null,
  runs: [{ at: ago(4), outcome: "nothing", reason: "Health factor 6.10 is above its 3.00 trigger, so there is nothing to do.", readings: { healthFactor: 6.1, trigger: 3 }, txs: [] }],
  ...o,
});

describe("your agents, from your own records (13 Dec)", () => {
  it("puts a leashed agent at work in the working group, with its pose from its runs", () => {
    const [a] = agentsOf({ leashes: [leash({})], hires: [], now: NOW });
    expect(a).toMatchObject({ ref: `leash.guard-1.${W.toLowerCase()}`, name: "Guard-1", tokenId: "344123", ours: true, group: "working", pose: "on-duty", poseWord: "On duty" });
  });

  it("moves an agent that failed to act to Needs you, and a revoked one to Stopped", () => {
    const failed = leash({ runs: [{ at: ago(4), outcome: "failed", reason: "A transaction did not land: repayBorrow reverted", readings: {}, txs: [] }] });
    expect(agentsOf({ leashes: [failed], hires: [], now: NOW })[0]).toMatchObject({ group: "needs", pose: "needs-you" });
    const revoked = leash({ revokedAt: ago(30) });
    expect(agentsOf({ leashes: [revoked], hires: [], now: NOW })[0]).toMatchObject({ group: "stopped", poseWord: "Revoked", nextDue: null });
  });

  it("draws a revoked agent asleep, says when it was revoked, and keeps the revoke and the budget on its leash (14 Dec: on duty after a revoke)", () => {
    const acted = { at: ago(40), outcome: "acted", reason: "Supplied 0.5 USDT to Venus.", readings: {}, txs: [{ step: "supply", tx: "0xabc" }] };
    const [a] = agentsOf({ leashes: [leash({ slug: "yield-1", revokedAt: "2026-12-13T07:30:00Z", revokeTx: "0x208eff", budgetUsdt: "5", runs: [acted] })], hires: [], now: NOW });
    expect(a).toMatchObject({ group: "stopped", pose: "asleep", poseWord: "Revoked", nextDue: null, state: { pose: "asleep", nextDue: null } });
    expect(a.why).toBe("You revoked its leash on 13 Dec, 07:30 UTC. It can no longer act on this wallet.");
    expect(a.leash).toMatchObject({ budgetUsdt: "5", revokedAt: "2026-12-13T07:30:00Z", revokeTx: "0x208eff", revoked: true });
    const ended = agentsOf({ leashes: [leash({ expiry: Math.floor(NOW / 1000) - 60 })], hires: [], now: NOW })[0];
    expect(ended).toMatchObject({ group: "stopped", pose: "asleep", poseWord: "Ended" });
    expect(ended.why).toBe("Its leash ended. It can no longer act on this wallet.");
  });

  it("groups hires by agent, newest first, names each as the rest of the site does, and leaves sponsored calls out", () => {
    const hires = [
      { kind: "paid-call", agentId: "344119", agentName: "Mandate Range-1", category: "rebalancing", tx: "0x1", amount: "0.05", asset: "USD1", completed: true, onChain: true, at: ago(100), sponsored: false },
      { kind: "escrow", agentId: "344119", agentName: null, category: "rebalancing", tx: "0x2", amount: "0.01", asset: "$U", completed: true, onChain: true, at: ago(50), sponsored: false },
      { kind: "escrow", agentId: "269704", agentName: null, category: "health-factor", tx: "0x3", amount: "0.1", asset: "$U", completed: false, onChain: true, at: ago(500), sponsored: false },
      { kind: "paid-call", agentId: "999", agentName: "Free", category: null, tx: null, amount: null, asset: null, completed: true, onChain: false, at: ago(5), sponsored: true },
    ];
    const list = agentsOf({ leashes: [], hires, now: NOW });
    expect(list.map((a) => a.tokenId)).toEqual(["344119", "269704"]);
    expect(list[0]).toMatchObject({ name: "Range-1", ours: true, group: "idle", why: "Hired 2 times, and it delivered." });
    expect(list[1]).toMatchObject({ name: "Agent #269704", ours: false, why: "Hired once." });
  });

  it("reads a would-act run as a dry one", () => {
    expect(crewRunOf({ at: ago(1), outcome: "would-act", reason: "r", readings: {}, txs: [] }).mode).toBe("dry");
    expect(crewRunOf({ at: ago(1), outcome: "weird", reason: "r", readings: {}, txs: [] }).outcome).toBe("nothing");
  });
});

describe("what needs you, most urgent first", () => {
  it("puts a loan that can be liquidated first, and offers protection only where none is on", () => {
    const n = needsOf({ leashes: [], venus: { healthFactor: 1.02 }, now: NOW });
    expect(n[0]).toMatchObject({ id: "venus.hf", tone: "danger", action: { href: "/leash?agent=guard-1" } });
    const guarded = needsOf({ leashes: [leash({})], venus: { healthFactor: 1.3 }, now: NOW });
    expect(guarded[0]).toMatchObject({ tone: "warn", action: { href: "/app/funds" } });
  });

  it("says nothing about a healthy loan, a loan it could not read, or no loan", () => {
    expect(needsOf({ leashes: [], venus: { healthFactor: 4 }, now: NOW })).toEqual([]);
    expect(needsOf({ leashes: [], venus: null, now: NOW })).toEqual([]);
    expect(needsOf({ leashes: [], venus: { healthFactor: null }, now: NOW })).toEqual([]);
  });

  it("names a failed action, an agent blocked on an approval, and a leash about to end", () => {
    const failed = leash({ id: "a", runs: [{ at: ago(2), outcome: "failed", reason: "repay reverted", readings: {}, txs: [] }] });
    const blocked = leash({ id: "b", slug: "yield-1", runs: [{ at: ago(2), outcome: "skipped", reason: "No allowance for vUSDT", readings: { blocked: "allowance" }, txs: [] }] });
    const ending = leash({ id: "c", expiry: Math.floor(NOW / 1000) + 30 * 3600 });
    const n = needsOf({ leashes: [ending, blocked, failed], venus: null, now: NOW });
    expect(n.map((x) => x.id)).toEqual(["failed.a", "blocked.b", "ending.c"]);
    expect(n[2]!.title).toBe("Guard-1's leash ends in 30 h");
  });
});

describe("your activity, newest first", () => {
  it("lists every turn and every hire you paid for, in time order, in plain words", () => {
    const runs: LeashIn["runs"] = [
      { at: ago(4), outcome: "nothing", reason: "Health factor 6.10 is above its 3.00 trigger, so there is nothing to do.", readings: {}, txs: [] },
      { at: ago(70), outcome: "acted", reason: "Repaid 0.40 USDT.", readings: {}, txs: [{ step: "repay", tx: "0xabc" }] },
      { at: ago(130), outcome: "would-act", reason: "Would repay 0.40 USDT.", readings: {}, txs: [] },
    ];
    const hires: HireIn[] = [
      { kind: "escrow-job", agentId: "344119", agentName: null, category: "rebalancing", tx: "0x2", amount: "10000000000000000", asset: "0xcE24439F2D9C6a2289F741120FE202248B666666", completed: false, onChain: true, at: ago(30), sponsored: false },
      { kind: "paid-call", agentId: "999", agentName: "Free", category: null, tx: null, amount: null, asset: null, completed: true, onChain: false, at: ago(1), sponsored: true },
    ];
    const rows = activityOf({ leashes: [leash({ runs })], hires });
    expect(rows.map((r) => r.word)).toEqual(["Checked", "Escrowed job", "Acted", "Would have acted", "Leash granted"]);
    expect(rows[1]).toMatchObject({ kind: "hire", agentName: "Range-1", text: "Not delivered.", tone: "hired", txs: [{ step: "payment", tx: "0x2" }] });
    expect(rows[2]).toMatchObject({ tone: "acted", agentName: "Guard-1", txs: [{ step: "repay", tx: "0xabc" }] });
    expect(rows[3].tone).toBe("dry");
  });
});

describe("the agent stays on duty while only its leash is ending", () => {
  it("lists the ending leash under Needs you without calling the agent itself in need", () => {
    const ending = leash({ expiry: Math.floor(NOW / 1000) + 40 * 3600 });
    expect(agentsOf({ leashes: [ending], hires: [], now: NOW })[0]).toMatchObject({ group: "working", pose: "on-duty" });
    expect(needsOf({ leashes: [ending], venus: null, now: NOW }).map((n) => n.id)).toEqual([`ending.${ending.id}`]);
  });
});

describe("checks in a row read as one line", () => {
  it("folds an agent's consecutive nothing-to-do checks, and keeps actions apart", async () => {
    const { foldChecks } = await import("../view/yours");
    const runs: LeashIn["runs"] = [
      { at: ago(4), outcome: "nothing", reason: "HF 1.42, nothing to do.", readings: {}, txs: [] },
      { at: ago(14), outcome: "nothing", reason: "HF 1.41, nothing to do.", readings: {}, txs: [] },
      { at: ago(24), outcome: "nothing", reason: "HF 1.40, nothing to do.", readings: {}, txs: [] },
      { at: ago(34), outcome: "acted", reason: "Repaid.", readings: {}, txs: [{ step: "repay", tx: "0x1" }] },
      { at: ago(44), outcome: "nothing", reason: "HF 1.21, nothing to do.", readings: {}, txs: [] },
    ];
    const folded = foldChecks(activityOf({ leashes: [leash({ runs })], hires: [] }));
    expect(folded.map((r) => [r.word, r.repeats ?? 1])).toEqual([["Checked", 3], ["Acted", 1], ["Checked", 1], ["Leash granted", 1]]);
    expect(folded[0].text).toBe("HF 1.42, nothing to do.");
  });
});

describe("a refund the escrow holds for you", () => {
  it("comes after a failed or blocked agent and before a leash that is ending, with the amount in dollars", () => {
    const ending = leash({ id: "c", expiry: Math.floor(NOW / 1000) + 3600 });
    const failed = leash({ id: "a", slug: "yield-1", runs: [{ at: ago(4), outcome: "failed", reason: "It reverted.", readings: {}, txs: [] }] });
    const refunds = [{ jobId: "1452", agentId: "344119", agentName: "Mandate Range-1", budget: "50000000000000000", asset: "0xcE24439F2D9C6a2289F741120FE202248B666666" }];
    const n = needsOf({ leashes: [ending, failed], venus: null, refunds, now: NOW });
    expect(n.map((x) => x.id)).toEqual(["failed.a", "refund.1452", "ending.c"]);
    expect(n[1]).toMatchObject({ tone: "warn", title: "A refund is yours to claim: $0.05 $U from Range-1", action: { label: "Claim it", href: "/app/agents#hires" } });
  });
});

describe("one agent, one row", () => {
  it("folds the hires of an agent that is also on your leash into its leash row, and finds it by either ref", async () => {
    const { agentByRef, rowIsOf } = await import("../view/yours");
    const hires: HireIn[] = [{ kind: "paid-call", agentId: "344122", agentName: "Mandate Yield-1", category: "yield-optimisation", tx: "0x9", amount: "1", asset: "USD1", completed: true, onChain: true, at: ago(90), sponsored: false }];
    const agents = agentsOf({ leashes: [leash({ slug: "yield-1" })], hires, now: NOW });
    expect(agents.map((a) => [a.ref, a.name])).toEqual([[`leash.yield-1.${W.toLowerCase()}`, "Yield-1"]]);
    expect(agents[0].hires?.count).toBe(1);
    expect(agentByRef(agents, "hire.344122")?.ref).toBe(agents[0].ref);
    const rows = activityOf({ leashes: [leash({ slug: "yield-1" })], hires });
    // Its turn, its hire, and the leash you gave it.
    expect(rows.filter((r) => rowIsOf(agents[0], r)).map((r) => r.kind).sort()).toEqual(["hire", "leash", "run"]);
  });
});

describe("our agents at work on the demo account", () => {
  const house = async () => import("../view/yours");
  const crew = (slug: string, runs: LeashIn["runs"], paused: { reason: string } | null = null) => {
    const who = { "guard-1": ["344123", "Guard-1", "health-factor"], "range-1": ["344119", "Range-1", "rebalancing"], "grid-1": ["344121", "Grid-1", "grid-trading"] }[slug]!;
    return { slug, tokenId: who[0], name: who[1], job: who[2], cadenceMin: slug === "range-1" ? 15 : 10, paused, runs: runs.map(crewRunOf) };
  };

  it("draws each as its record stands: on duty, needing its owner, or paused", async () => {
    const { houseAgentsOf, houseNeedsOf } = await house();
    const list = houseAgentsOf(
      [
        crew("guard-1", [{ at: ago(4), outcome: "nothing", reason: "Health factor 51.19 is above its 3.00 trigger, so there is nothing to do.", readings: { healthFactor: 51.19, trigger: 3 }, txs: [] }]),
        crew("range-1", [{ at: ago(6), outcome: "nothing", reason: "Position #7546488 is out of range (tick -61232 is above [-66760, -66550]), but a new range could not be opened: RecipientBound's lifetime USDT cap is spent (0.05 of 0.05). It does not start a recenter it cannot finish.", readings: { tick: -61232, range: [-66760, -66550] }, txs: [] }]),
        crew("grid-1", [], { reason: "Paused by us: over its trading window it lost to holding." }),
      ],
      NOW,
    );
    expect(list.map((a) => [a.ref, a.kind, a.group, a.pose, a.poseWord])).toEqual([
      ["house.guard-1", "house", "working", "on-duty", "On duty"],
      ["house.range-1", "house", "needs", "needs-you", "Needs you"],
      ["house.grid-1", "house", "stopped", "asleep", "Paused"],
    ]);
    // In its owner's words; the record's own sentence stays behind "Details" (13 Dec jury).
    expect(houseNeedsOf(list)).toEqual([expect.objectContaining({ id: "house.range-1.need", title: "Range-1 has used its whole USDT spending cap (0.05 of 0.05)", more: expect.stringContaining("RecipientBound's lifetime USDT cap is spent") })]);
  });

  it("folds the account's hires of one of ours into its row, and lists its turns as the account's activity", async () => {
    const { agentsOf, activityOf, foldChecks } = await house();
    const turns: LeashIn["runs"] = [
      { at: ago(4), outcome: "nothing", reason: "HF fine.", readings: {}, txs: [] },
      { at: ago(14), outcome: "nothing", reason: "HF fine.", readings: {}, txs: [] },
    ];
    const g = crew("guard-1", turns);
    const r = crew("range-1", [{ at: ago(9), outcome: "nothing", reason: "In range.", readings: {}, txs: [] }]);
    const hires: HireIn[] = [{ kind: "escrow-job", agentId: "344123", agentName: "Mandate Guard-1", category: "health-factor", tx: "0x7", amount: "10000000000000000", asset: "0xcE24439F2D9C6a2289F741120FE202248B666666", completed: true, onChain: true, at: ago(3000), sponsored: false }];
    const agents = agentsOf({ leashes: [], hires, house: [g, r], now: NOW });
    expect(agents.map((a) => a.ref)).toEqual(["house.guard-1", "house.range-1"]);
    expect(agents[0].hires?.count).toBe(1);
    // Two agents looking in turn still fold, each into its own line.
    const rows = foldChecks(activityOf({ leashes: [], hires: [], house: [g, r] }));
    expect(rows.map((x) => [x.agentRef, x.repeats ?? 1])).toEqual([["house.guard-1", 2], ["house.range-1", 1]]);
  });
});
