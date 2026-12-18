import { describe, expect, it } from "vitest";
import { badgeSvg, badgeWords, textWidth } from "@/lib/view/badge";

describe("an agent's live badge", () => {
  it("says a ready agent can be hired, with its paid record", () => {
    expect(badgeWords({ tone: "ready", kernel: { delivered: 17, decided: 17, agents: 1 } })).toEqual({ state: "Ready to hire", record: "17 of 17 paid jobs delivered" });
  });

  it("says when the record is its operator's agents' together", () => {
    expect(badgeWords({ tone: "ready", kernel: { delivered: 16, decided: 17, agents: 4 } }).record).toBe("16 of 17 paid jobs delivered by its operator");
  });

  it("shows no record when none is decided, and never a zero for an unread one", () => {
    expect(badgeWords({ tone: "warn", kernel: { delivered: 0, decided: 0, agents: 1 } })).toEqual({ state: "Not ready to hire", record: null });
    expect(badgeWords({ tone: "ready", kernel: null }).record).toBeNull();
    expect(badgeWords({ tone: null, kernel: null })).toEqual({ state: "Not listed", record: null });
  });

  it("is an SVG whose segments add up to its width, with a label a screen reader can read", () => {
    const s = badgeSvg({ tone: "ready", kernel: { delivered: 1, decided: 1, agents: 1 } });
    expect(s.startsWith("<svg")).toBe(true);
    const W = Number(/width="(\d+)"/.exec(s)![1]);
    const rects = [...s.matchAll(/<rect (?:x="\d+" )?width="(\d+)" height="22" fill=/g)].map((m) => Number(m[1]));
    expect(rects.reduce((a, b) => a + b, 0)).toBe(W);
    expect(s).toContain('aria-label="Mandate: Ready to hire. 1 of 1 paid job delivered."');
    expect(s).not.toMatch(/[—·]/);
  });

  it("measures wide letters wider than narrow ones", () => {
    expect(textWidth("mm")).toBeGreaterThan(textWidth("ii"));
  });
});
