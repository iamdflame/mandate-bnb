/**
 * The site-wide funnel (18 Dec): where a visit landed and came from, filed the
 * same way in every browser, and the week's rows summed without counting a
 * new tab from our own pages, or a testnet step, as something it is not.
 */

import { describe, expect, it } from "vitest";
import { landingPath, weekIndex } from "../ops/source";
import { siteFunnel, type ArrivalRow } from "../ops/site-funnel";

describe("the landing page a visit is filed under", () => {
  it("groups every agent's page, and every deeper page, under its first part", () => {
    expect(landingPath("/")).toBe("/");
    expect(landingPath("/check")).toBe("/check");
    expect(landingPath("/agents/344123")).toBe("/agents/*");
    expect(landingPath("/lab/front/a")).toBe("/lab/*");
    expect(landingPath("/Agents/344123?ref=x#top")).toBe("/agents/*");
  });
  it("keeps only plain characters, so a crafted address files as nothing odd", () => {
    expect(landingPath("/<script>alert(1)</script>")).toBe("/scriptalert1/*");
    expect(landingPath("//")).toBe("/");
    // What it gives always passes the counter's own check.
    for (const p of ["/", "/check", "/agents/1", "/a b/c", "/%00/x", `/${"x".repeat(80)}`])
      expect(landingPath(p)).toMatch(/^\/([a-z0-9._-]{1,30}(\/\*)?)?$/);
  });
});

describe("the week a visit falls in", () => {
  it("is one number from Monday to Sunday, UTC, and the next on the Monday after", () => {
    const mon = Date.UTC(2026, 11, 14);
    const sun = Date.UTC(2026, 11, 20, 23, 59);
    expect(weekIndex(mon)).toBe(weekIndex(sun));
    expect(weekIndex(Date.UTC(2026, 11, 21))).toBe(weekIndex(mon) + 1);
    expect(weekIndex(mon)).toBeGreaterThan(0);
  });
});

describe("a week's funnel from the arrivals rows", () => {
  const rows: ArrivalRow[] = [
    { day: "2026-12-14", path: "visit:/", source: "x.com", n: 10 },
    { day: "2026-12-15", path: "visit:/agents/*", source: "x.com", n: 4 },
    { day: "2026-12-15", path: "back:/agents/*", source: "x.com", n: 2 },
    { day: "2026-12-15", path: "visit:/check", source: "bnbchain.org", n: 6 },
    { day: "2026-12-15", path: "visit:/agents/*", source: "internal", n: 3 },
    { day: "2026-12-15", path: "back:/agents/*", source: "internal", n: 1 },
    { day: "2026-12-16", path: "connect", source: "x.com", n: 3 },
    { day: "2026-12-16", path: "hire:open:344119", source: "x.com", n: 5 },
    { day: "2026-12-16", path: "hire:try:344119", source: "x.com", n: 2 },
    { day: "2026-12-16", path: "hire:funded:344119", source: "bnbchain.org", n: 1 },
    { day: "2026-12-16", path: "hire:paid:344123", source: "x.com", n: 1 },
    { day: "2026-12-16", path: "hire:open:97:1234", source: "direct", n: 2 },
    { day: "2026-12-16", path: "hire:funded:97:1234", source: "direct", n: 1 },
    // Counted on the server before 18 Dec; not visits in this sense, so left to the old columns.
    { day: "2026-12-16", path: "/check", source: "direct", n: 7 },
  ];
  const f = siteFunnel(rows);

  it("sums each step once, with new tabs from our own pages and testnet steps apart", () => {
    expect([f.visits, f.back, f.connects, f.open, f.tried, f.funded, f.paid]).toEqual([20, 2, 3, 5, 2, 1, 1]);
    expect(f.internal).toBe(3);
    expect(f.testnet).toEqual({ open: 2, funded: 1 });
  });

  it("files every step under the source the visit came from, most visits first", () => {
    expect(f.bySource.map((r) => r.source)).toEqual(["x.com", "bnbchain.org"]);
    expect(f.bySource[0]).toEqual({ source: "x.com", visits: 14, back: 2, connects: 3, open: 5, tried: 2, funded: 0, paid: 1 });
    expect(f.bySource[1]).toMatchObject({ visits: 6, funded: 1 });
  });

  it("lists landing pages by visits", () => {
    expect(f.byLanding).toEqual([
      { path: "/", visits: 10 },
      { path: "/check", visits: 6 },
      { path: "/agents/*", visits: 4 },
    ]);
  });

  it("gives zeros and no rows when nothing was counted", () => {
    const empty = siteFunnel([]);
    expect(empty.visits).toBe(0);
    expect(empty.bySource).toEqual([]);
  });
});
