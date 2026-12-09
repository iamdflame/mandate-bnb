import { describe, expect, it } from "vitest";
import { carryAnswers } from "../census/run";
import { hotSet } from "../census/refresh";
import type { ProbeResult } from "../probe";

const r = (over: Partial<ProbeResult>): ProbeResult => ({ tokenId: "1", endpoint: "https://a.example", answered: true, status: 200, latencyMs: 120, error: null, at: "2026-12-09T04:00:00.000Z", ...over });

describe("what the calls remember", () => {
  it("resets the misses when it answers", () => {
    expect(carryAnswers(r({}), r({ answered: false, misses: 3 }))).toEqual({ lastAnsweredAt: "2026-12-09T04:00:00.000Z", misses: 0 });
  });

  it("keeps when it last answered across a miss, and counts the misses", () => {
    const prev = r({ at: "2026-12-09T03:55:00.000Z" });
    const one = carryAnswers(r({ answered: false, at: "2026-12-09T04:00:00.000Z" }), prev);
    expect(one).toEqual({ lastAnsweredAt: "2026-12-09T03:55:00.000Z", misses: 1 });
    const two = carryAnswers(r({ answered: false, at: "2026-12-09T04:05:00.000Z" }), { ...prev, answered: false, ...one });
    expect(two).toEqual({ lastAnsweredAt: "2026-12-09T03:55:00.000Z", misses: 2 });
  });

  it("does not invent an answer for an agent that never gave one", () => {
    expect(carryAnswers(r({ answered: false }), undefined)).toEqual({ misses: 1 });
    expect(carryAnswers(r({ answered: false }), r({ answered: false }))).toEqual({ misses: 2 });
  });
});

describe("the hot set", () => {
  const now = Date.parse("2026-12-09T04:00:00.000Z");
  it("holds every agent that answered in the last day, including one that just missed a call", () => {
    const ids = hotSet(
      [
        r({ tokenId: "a" }),
        r({ tokenId: "b", answered: false, lastAnsweredAt: "2026-12-08T20:00:00.000Z" }),
        r({ tokenId: "c", answered: false, lastAnsweredAt: "2026-12-07T20:00:00.000Z" }),
        r({ tokenId: "d", answered: false }),
        r({ tokenId: "e", at: "2026-12-07T04:00:00.000Z" }),
      ],
      now,
    );
    expect(ids).toEqual(["a", "b"]);
  });
});

describe("a reply rate, from a record big enough to mean it", () => {
  it("uses the week when it holds twenty calls or more, else the month, else nothing", async () => {
    const { replyRate } = await import("../census/days");
    expect(replyRate({ calls7: 2016, answers7: 2004, calls30: 8000, answers30: 7900 })).toMatchObject({ window: 7, calls: 2016, answers: 2004 });
    expect(replyRate({ calls7: 12, answers7: 12, calls30: 40, answers30: 30 })).toMatchObject({ window: 30, pct: 75 });
    expect(replyRate({ calls7: 3, answers7: 3, calls30: 9, answers30: 9 })).toBeNull();
    expect(replyRate(null)).toBeNull();
  });
});
