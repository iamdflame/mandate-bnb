import { describe, expect, it } from "vitest";
import { actPct, beatOf, countsOf, cushionAt, plainOf, wholePct, workLook, type Beat } from "@/components/front/plain";
import { proofOf } from "@/components/front/rows";
import type { PulseCrewIn } from "@/lib/view/pulse";

/** The three agents' cards in plain words: what they say must follow from the look, and a late look is not a stopped agent. */
const at = "2026-12-16T03:00:00.000Z";
const s = (m: number) => Date.parse(at) / 1000 + m * 60;
const guard: PulseCrewIn = {
  slug: "guard-1",
  pose: "on-duty",
  why: "Health factor 51.18 is above its 3.00 trigger",
  late: false,
  nextDue: "2026-12-16T03:10:00.000Z",
  lastAction: null,
  latest: { at, outcome: "nothing", reason: "Health factor 51.18 is above its 3.00 trigger", readings: { healthFactor: 51.18, trigger: 3, collateralUsd: 10, borrowUsd: 0.16 }, txs: [] },
};

describe("our agents in plain words", () => {
  it("says how far a loan's collateral could fall, never more than is true", () => {
    expect(cushionAt(51.18)).toBeCloseTo(0.9805, 3);
    expect(wholePct(cushionAt(51.18))).toBe("98%");
    expect(actPct(cushionAt(3))).toBe("67%");
    const p = plainOf(workLook("guard-1", guard, s(4)), s(4));
    expect(p.status).toBe("Safe");
    expect(p.sentence).toBe("What secures this loan could lose 98% of its value before the lender could sell it. If that cushion ever falls to 67%, Guard-1 pays part of the loan back.");
    // The term of art is kept, one tap away.
    expect(p.sentence).not.toMatch(/health factor/i);
    expect(p.details.map((d) => d.k)).toContain("Health factor");
  });

  it("keeps a late agent's last reading, and says it stopped only after three hours", () => {
    const late = { ...guard, pose: "asleep", late: true, why: "Late: its clock gives it a turn every 10 min, and its last was 21 min ago." };
    expect(plainOf(workLook("guard-1", late, s(21)), s(21)).status).toBe("Safe");
    expect(plainOf(workLook("guard-1", late, s(200)), s(200)).status).toBe("Not looking");
  });

  it("never wakes an agent that is asleep for a reason", () => {
    const revoked = { ...guard, pose: "asleep", late: false, why: "Its session was revoked, so it cannot act." };
    const p = plainOf(workLook("guard-1", revoked, s(4)), s(4));
    expect(p.status).toBe("Not looking");
    expect(p.sentence).toMatch(/revoked/);
    expect(plainOf(workLook("guard-1", null, s(4)), s(4)).sentence).toMatch(/could not be read/);
  });

  it("reads each turn as fine, moved, held by its limit or failed, and leaves a skipped one out", () => {
    expect(beatOf("nothing", guard.latest!.reason)).toBe("n");
    expect(beatOf("acted", "")).toBe("a");
    expect(beatOf("would-act", "")).toBe("h");
    expect(beatOf("failed", "")).toBe("f");
    expect(beatOf("skipped", "")).toBeNull();
  });

  it("counts only the last day, and says unread as unread", () => {
    const beats: Beat[] = [[s(-1500), "a"], [s(-30), "n"], [s(-10), "h"]];
    expect(countsOf(beats, s(0))).toEqual({ looks: 2, moved: 0, held: 1, failed: 0 });
    expect(countsOf(undefined, s(0))).toBeNull();
  });
});

describe("what an agent has delivered, in a few words", () => {
  const w = (state: string, delivered: number | null, decided: number | null, line = "") => ({ state, delivered, decided, line }) as Parameters<typeof proofOf>[0];
  it("says the operator's shared record is the operator's, and an unread one is unread", () => {
    expect(proofOf(w("proven", 57, 57), false)).toEqual({ text: "57 paid jobs delivered", tone: "good" });
    expect(proofOf(w("proven", 16, 17), true)).toEqual({ text: "Its operator delivered 16 of 17 paid jobs", tone: "good" });
    expect(proofOf(w("failing", 0, 1), false)).toEqual({ text: "Delivered none of 1 paid job", tone: "bad" });
    expect(proofOf(w("unread", null, null), false).tone).toBe("unread");
    expect(proofOf(w("tests", 1, 1, "Delivered 1 of our 1 paid tests".toLowerCase()), false).text).toBe("No buyers yet, passed our paid test");
    expect(proofOf(w("none", 0, 0), false)).toEqual({ text: "No paid work yet", tone: "new" });
  });
});
