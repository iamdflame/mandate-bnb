import { describe, expect, it } from "vitest";
import { FLAG, newestRound, pulseOf, type PulseAgentIn } from "@/lib/view/pulse";

const t = (s: number) => Date.UTC(2026, 11, 13, 14, 56, 0) / 1000 + s;
const agent = (id: string, over: Partial<PulseAgentIn> = {}): PulseAgentIn => ({
  tokenId: id,
  category: "grid-trading",
  ours: false,
  hireable: false,
  liveness: "live",
  at: null,
  answered: null,
  lastAnsweredAt: null,
  misses: null,
  latencyMs: null,
  priceUsd: null,
  ...over,
});

describe("newestRound: the census is a burst every five minutes, not a steady beat", () => {
  it("takes the burst of calls at the end and leaves the round before it", () => {
    const calls = [
      // the round before, five minutes earlier
      ...[0, 2, 4].map((s) => ({ at: t(s - 300), answered: true })),
      // the newest round: six seconds, one silent
      ...[0, 1, 3, 6].map((s) => ({ at: t(s), answered: s !== 3 })),
    ];
    expect(newestRound(calls)).toEqual({
      start: new Date(t(0) * 1000).toISOString(),
      end: new Date(t(6) * 1000).toISOString(),
      calls: 4,
      answered: 3,
    });
  });

  it("has no round before any call", () => {
    expect(newestRound([])).toBeNull();
  });
});

describe("pulseOf: the round shown is the round of agents that answer", () => {
  it("skips a newer sweep of agents that never answered", () => {
    const iso = (s: number) => new Date(t(s) * 1000).toISOString();
    const agents = [
      // the warm round: answered within the day, called at +0..+4
      agent("1", { at: iso(0), answered: true, lastAnsweredAt: iso(0) }),
      agent("2", { at: iso(4), answered: false, lastAnsweredAt: iso(-600) }),
      // the cold sweep, two minutes later: never answered
      agent("3", { at: iso(120), answered: false }),
      agent("4", { at: iso(121), answered: false }),
    ];
    const p = pulseOf({ now: new Date(t(130) * 1000), agents, crew: null, graves: null });
    expect(p.round).toEqual({ start: iso(0), end: iso(4), calls: 2, answered: 1 });
  });

  it("falls back to every call when no agent has answered", () => {
    const iso = (s: number) => new Date(t(s) * 1000).toISOString();
    const p = pulseOf({ now: new Date(t(130) * 1000), agents: [agent("3", { at: iso(120), answered: false })], crew: null, graves: null });
    expect(p.round?.calls).toBe(1);
  });
});

describe("pulseOf: compact rows, unknown kept as null", () => {
  it("never turns a call that was never made into a time of 0", () => {
    const p = pulseOf({ now: new Date(t(10) * 1000), agents: [agent("1")], crew: null, graves: null });
    expect(p.agents[0]).toEqual(["1", 3, FLAG.live, null, null, null, null]);
    expect(p.round).toBeNull();
  });

  it("numbers the job, sets the flags and keeps each call's own time", () => {
    const at = new Date(t(2) * 1000).toISOString();
    const p = pulseOf({
      now: new Date(t(10) * 1000),
      agents: [
        agent("344123", { category: "health-factor", ours: true, hireable: true, answered: true, at, lastAnsweredAt: at, misses: 0, latencyMs: 174, priceUsd: 0.01 }),
        agent("9", { category: null, liveness: "silent", answered: false, at, misses: 4 }),
      ],
      crew: null,
      graves: { took: 21, refused: 30, ours: 82 },
    });
    expect(p.agents[0]).toEqual(["344123", 0, FLAG.ours | FLAG.hireable | FLAG.answered | FLAG.live, t(2), t(2), 0, 174]);
    expect(p.agents[1]).toEqual(["9", -1, 0, t(2), null, 4, null]);
    expect(p.hireable).toBe(1);
    expect(p.prices).toEqual({ "344123": 0.01 });
    expect(p.round?.calls).toBe(2);
    expect(p.round?.answered).toBe(1);
  });
});
