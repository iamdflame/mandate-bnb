import { describe, expect, it } from "vitest";
import { actsOf, placeTags, type FieldTag } from "@/components/front/tags";
import type { Layout, Seat } from "@/components/lab/core/scene";
import type { FrontLook } from "@/lib/view/front";
import type { Pulse, PulseRow } from "@/lib/view/pulse";
import type { Receipt } from "@/lib/market/receipt";

// The ring as the front door lays it out at 1440 by 760: R 353 round (720, 386).
const W = 1440;
const H = 760;
const CX = 720;
const CY = 386;
const R = 353;
const deg = (d: number) => (d * Math.PI) / 180;
function seat(id: string, d: number): Seat {
  const ang = deg(d);
  return { id, job: null, kind: "recent", ours: false, x: CX + R * Math.cos(ang), y: CY + R * Math.sin(ang), ang, rad: R, sz: 1, lastAns: null, land: null, ans: null, answered: true, latencyMs: null };
}
function layout(seats: Seat[], w = W, phone = false): Layout {
  return { w, h: H, cx: w / 2, cy: CY, R, rIn: R - 60, seats, byId: new Map(seats.map((s) => [s.id, s])), roundSpan: 0, closeAt: 0, playEnd: 0, stars: [], phone };
}
const tag = (id: string, fill = false): FieldTag => ({ id, node: null, fill });

describe("placeTags", () => {
  // Where production's lights sat on 16 Dec: ours side by side at 168 and 170 degrees, the outside agents for hire up and to the right and down to the left.
  const seats = [seat("344122", 168), seat("344123", 170), seat("265876", -49), seat("302257", -37), seat("341554", 159), seat("374112", 207), seat("382582", 267)];

  it("labels ours first, lets their neighbouring labels stack, and fills the empty side with outside agents", () => {
    const placed = placeTags(layout(seats), [tag("344123"), tag("344122"), tag("341554", true), tag("374112", true), tag("265876", true), tag("302257", true)], 4)!;
    // The left side is full with ours. On the right, 265876 and 302257 sit 12 degrees apart, too close for two labels, so one is placed.
    expect(placed.filter((p) => p.side === -1).map((p) => p.tag.id).sort()).toEqual(["344122", "344123"]);
    expect(placed.filter((p) => p.side === 1)).toHaveLength(1);
    expect(["265876", "302257"]).toContain(placed.find((p) => p.side === 1)!.tag.id);
  });

  it("passes over a light at the top of the ring, whose line would cross it", () => {
    const placed = placeTags(layout(seats), [tag("382582", true), tag("265876", true)], 4)!;
    expect(placed.map((p) => p.tag.id)).toEqual(["265876"]);
  });

  it("keeps two labels on one side a full step apart", () => {
    const placed = placeTags(layout(seats), [tag("344123"), tag("344122")], 4)!;
    const [a, b] = placed.map((p) => p.y).sort((x, y) => x - y);
    expect(b! - a!).toBeGreaterThanOrEqual(100);
  });

  it("gives up on a phone or a narrow screen, where the page lists the agents instead", () => {
    expect(placeTags(layout(seats, W, true), [tag("344123")], 4)).toBeNull();
    expect(placeTags(layout(seats, 1000), [tag("344123")], 4)).toBeNull();
  });
});

describe("actsOf", () => {
  const now = Date.parse("2026-12-16T02:05:00Z") / 1000;
  const iso = (s: number) => new Date(s * 1000).toISOString();
  const look = (o: Partial<FrontLook>): FrontLook => ({ slug: "guard-1", at: null, tone: "calm", visor: null, gauge: null, read: [], decision: "", nextDue: null, lastAction: null, ...o });
  const row = (id: string, flags: number, la: number | null, lat: number | null): PulseRow => [id, 0, flags, la, la, 0, lat];
  const pulse = (agents: PulseRow[], prices: Record<string, number> = {}): Pulse => ({ readAt: iso(now), round: null, listed: agents.length, hireable: 0, agents, prices, crew: null, graves: null });

  it("says what Guard-1 found, and says it is late when its look is overdue", () => {
    const onTime = actsOf(pulse([]), [look({ at: iso(now - 480), nextDue: iso(now + 120) })], {}, null, now);
    expect(onTime[0]).toMatchObject({ who: "Guard-1", what: "Checked our demo account's Venus loan: safe, nothing to repay.", when: "8 min ago" });
    const late = actsOf(pulse([]), [look({ at: iso(now - 2400), nextDue: iso(now - 1800) })], {}, null, now);
    expect(late[0]!.when).toBe("Late: it last looked 40 min ago");
  });

  it("gives an agent that is not looking no label at all", () => {
    expect(actsOf(pulse([]), [look({ at: iso(now - 9000), tone: "asleep" })], {}, null, now)).toEqual([]);
  });

  it("labels outside agents for hire that answered within the hour, with their time and price, and no other", () => {
    const acts = actsOf(
      pulse([row("367904", 2 | 4, now - 300, 27), row("111", 2 | 4, now - 7200, 40), row("222", 4, now - 60, 30), row("344123", 1 | 2 | 4, now - 60, 30)], { "367904": 0.01 }),
      [],
      { "367904": "Vitals" },
      null,
      now,
    );
    expect(acts).toEqual([{ id: "367904", who: "Vitals", ours: false, fill: true, what: "Answered our call in 27 ms. For hire at $0.01.", when: "5 min ago" }]);
  });

  it("names a buyer's paid job, never one of our own test hires", () => {
    const r: Receipt = { jobId: "57298", tokenId: "363709", agent: "Brain on BNB", category: null, budget: "1", steps: [], deliveredInSeconds: 4, team: false, outside: false, verified: null, at: "2026-12-14T10:00:00Z" };
    expect(actsOf(pulse([]), [], {}, r, now)).toEqual([{ id: "363709", who: "Brain on BNB", ours: false, what: "Delivered a job a buyer paid for, through escrow.", when: "14 Dec" }]);
    expect(actsOf(pulse([]), [], {}, { ...r, team: true }, now)).toEqual([]);
  });
});
