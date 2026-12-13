import { describe, expect, it } from "vitest";
import { FREE_TRY_FALLBACK, RECENT_MINUTES, pickFreeTry, type FreeTryCandidate } from "../market/judge-try";

const c = (o: Partial<FreeTryCandidate> & { tokenId: string }): FreeTryCandidate => ({ name: `Agent ${o.tokenId}`, ours: false, kind: "sdk", answeredMinutesAgo: 5, latencyMs: 400, ...o });

describe("the agent the judge walk's free try sends a visitor to (13 Dec)", () => {
  it("never sends a judge to an agent whose latest call went unanswered, or that answered over an hour ago", () => {
    // Muster: the hire law gives no free try to an agent whose latest call went unanswered, and no answer time.
    const muster = c({ tokenId: "342377", name: "Muster", kind: null, answeredMinutesAgo: null });
    const stale = c({ tokenId: "342379", kind: "sponsored", answeredMinutesAgo: RECENT_MINUTES + 1 });
    const p = pickFreeTry([muster, stale, c({ tokenId: "302257", answeredMinutesAgo: 16 })]);
    expect(p.fallback).toBe(false);
    expect(p.pick.tokenId).toBe("302257");
  });

  it("prefers a call Mandate pays for to a free answer, then the latest answer, then the quickest", () => {
    const p = pickFreeTry([c({ tokenId: "1", kind: "sdk", answeredMinutesAgo: 1 }), c({ tokenId: "2", kind: "sponsored", answeredMinutesAgo: 12 })]);
    expect(p.pick.tokenId).toBe("2");
    expect(pickFreeTry([c({ tokenId: "3", answeredMinutesAgo: 9 }), c({ tokenId: "4", answeredMinutesAgo: 2 })]).pick.tokenId).toBe("4");
    expect(pickFreeTry([c({ tokenId: "5", latencyMs: 900 }), c({ tokenId: "6", latencyMs: 120 })]).pick.tokenId).toBe("6");
  });

  it("passes over ours and anything with no free try while an agent we do not run qualifies", () => {
    const p = pickFreeTry([c({ tokenId: FREE_TRY_FALLBACK, name: "Range-1", ours: true, kind: "house", answeredMinutesAgo: 1 }), c({ tokenId: "7", kind: null, answeredMinutesAgo: 1 }), c({ tokenId: "8", answeredMinutesAgo: 59 })]);
    expect(p).toMatchObject({ fallback: false, pick: { tokenId: "8" } });
  });

  it("falls back to Range-1, ours, when none qualifies, and says it is a fallback", () => {
    const range = c({ tokenId: FREE_TRY_FALLBACK, name: "Mandate Range-1", ours: true, kind: "house", answeredMinutesAgo: 3 });
    expect(pickFreeTry([range, c({ tokenId: "9", answeredMinutesAgo: 61 }), c({ tokenId: "10", answeredMinutesAgo: null })])).toEqual({ pick: range, fallback: true });
    // Even when Range-1 itself is not listed, the beat still names it rather than nobody.
    expect(pickFreeTry([])).toMatchObject({ fallback: true, pick: { tokenId: FREE_TRY_FALLBACK, kind: null } });
  });
});
