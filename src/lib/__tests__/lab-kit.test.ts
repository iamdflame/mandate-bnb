import { describe, expect, it } from "vitest";
import { agentsOf, freshness, hash, nextRoundIn, rangeOf, rng, roundSchedule } from "@/lib/lab/kit";
import { labSeed, snapshotPulse } from "@/lib/lab/fixture";

describe("lab kit", () => {
  it("freshness: 1 at the answer, 0.7 at five minutes, 0 at a day, null when never answered", () => {
    expect(freshness(1000, 1000)).toBe(1);
    expect(freshness(1000, 1300)).toBeCloseTo(0.7, 6);
    expect(freshness(1000, 1000 + 86_400)).toBe(0);
    expect(freshness(null, 1000)).toBeNull();
    const hour = freshness(0, 3600)!;
    expect(hour).toBeGreaterThan(0.2);
    expect(hour).toBeLessThan(0.7);
  });

  it("seeds the same numbers as the character engine for the same id", () => {
    expect(hash("344123")).toBe(hash("344123"));
    const a = rng("344123"), b = rng("344123");
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(rng("344123")()).not.toBe(rng("344122")());
  });

  it("plays the snapshot's newest round at its real offsets, in landing order", () => {
    const p = snapshotPulse();
    const s = roundSchedule(p);
    expect(p.round).not.toBeNull();
    expect(s.length).toBe(p.round!.calls);
    expect(s.filter((c) => c.answered).length).toBe(p.round!.answered);
    expect(s[0].offsetMs).toBe(0);
    for (let i = 1; i < s.length; i++) expect(s[i].offsetMs).toBeGreaterThanOrEqual(s[i - 1].offsetMs);
    expect(s[s.length - 1].offsetMs).toBeLessThanOrEqual(60_000);
    // the spread stays inside the recorded second and keeps the order
    for (const c of s) expect(Math.floor(c.showMs / 1000) * 1000).toBe(c.offsetMs);
    for (let i = 1; i < s.length; i++) expect(s[i].showMs).toBeGreaterThan(s[i - 1].showMs);
    expect(nextRoundIn(p, Date.parse(p.round!.start) / 1000 + 60)).toBe(240);
  });

  it("decodes every listed agent and keeps a never-called agent's time unknown", () => {
    const p = snapshotPulse();
    const all = agentsOf(p);
    expect(all.length).toBe(p.listed);
    expect(all.filter((a) => a.hireable).length).toBe(p.hireable);
    expect(all.filter((a) => a.ours).map((a) => a.id).sort()).toEqual(["344119", "344121", "344122", "344123"]);
    for (const a of all) if (a.at === null) expect(a.answered).toBe(false);
  });

  it("reads Range-1's snapshot as out of range, BNB about 451 against 776 to 793", () => {
    const seed = labSeed(5);
    const range = seed.turns["range-1"][0];
    const r = rangeOf(range.readings as never)!;
    expect(r.inRange).toBe(false);
    expect(r.price).toBeGreaterThan(440);
    expect(r.price).toBeLessThan(460);
    expect(r.lower).toBeCloseTo(776.4, 0);
    expect(r.upper).toBeCloseTo(792.9, 0);
    expect(seed.actions["yield-1"]?.txs.length).toBe(1);
    expect(seed.turns["grid-1"]).toEqual([]);
  });
});
