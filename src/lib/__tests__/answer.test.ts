import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { drawAnswer, type Drawn, type DrawnGrid, type DrawnHealth, type DrawnRanges, type DrawnRanking } from "../view/answer";

const { answers } = JSON.parse(readFileSync(join(__dirname, "fixtures", "answers.json"), "utf8")) as { answers: Record<string, unknown> };
const kinds = (id: string) => drawAnswer(answers[id]).map((d) => d.kind);
const first = <T extends Drawn>(id: string, kind: T["kind"]) => drawAnswer(answers[id]).find((d) => d.kind === kind) as T | undefined;

describe("answers drawn from what the agents sent (9 Dec)", () => {
  it("draws every health factor answer as a gauge, wherever the agent put the number", () => {
    for (const id of ["344123", "302257", "341556"]) expect(kinds(id), id).toContain("health");
    const guard = first<DrawnHealth>("344123", "health")!;
    expect(guard.hf).toBeCloseTo(51.2, 1);
    expect(guard.collateralUsd).toBeCloseTo(3.88, 2);
    expect(guard.debtUsd).toBeCloseTo(0.06, 2);
    // Brain on BNB nests it under free_reading.position; Keel names the liquidation price.
    const brain = first<DrawnHealth>("302257", "health")!;
    expect(brain.hf).toBeCloseTo(51.2, 1);
    expect(brain.collateralUsd).toBeCloseTo(3.88, 2);
    expect(brain.verdict).toBe("Comfortable.");
    expect(first<DrawnHealth>("341556", "health")!.liquidationPriceUsd).toBeCloseTo(0.0195, 3);
  });

  it("says a loan with no debt has none, rather than drawing a zero", () => {
    const v = first<DrawnHealth>("367904", "health")!;
    expect(v.hf).toBeNull();
    expect(v.noDebt).toBe(true);
  });

  it("ranks rates, from a map or a list, highest first", () => {
    const brain = first<DrawnRanking>("304493", "ranking")!;
    expect(brain.rows[0]!.label).toMatch(/FDUSD/);
    expect(brain.rows[0]!.pct).toBeCloseTo(5.3, 1);
    const tidemark = first<DrawnRanking>("358786", "ranking");
    // One venue is not a ranking; Tidemark ranked one, so its answer stays as rows.
    expect(tidemark).toBeUndefined();
    // Yield-1 sends fractions under names that are rates, and a block count beside them that is not.
    const yld = first<DrawnRanking>("344122", "ranking")!;
    expect(yld.rows.map((r) => r.label)).toEqual(["Venus USDT", "Aave USDT"]);
    expect(yld.rows[0]!.pct).toBeCloseTo(3.28, 1);
  });

  it("draws a grid's levels top to bottom with their sides", () => {
    const g = first<DrawnGrid>("302258", "grid")!;
    expect(g.levels).toHaveLength(10);
    expect(g.levels[0]!.price).toBeGreaterThan(g.levels[9]!.price);
    expect(g.levels.filter((l) => l.side === "buy")).toHaveLength(5);
  });

  it("draws positions against their ranges, in or out as the agent said", () => {
    const r = first<DrawnRanges>("344119", "ranges")!;
    expect(r.rows.length).toBeGreaterThanOrEqual(3);
    expect(r.rows.every((x) => x.inRange === false)).toBe(true);
    const brain = first<DrawnRanges>("363709", "ranges")!;
    expect(brain.rows[0]!.offPct).toBeCloseTo(46, 0);
  });

  it("shows a preview as what a paid job returns, not as an answer", () => {
    expect(kinds("374107")).toEqual(["preview"]);
  });

  it("draws nothing it cannot find", () => {
    expect(drawAnswer("plain words")).toEqual([]);
    expect(drawAnswer({ ok: true })).toEqual([]);
    expect(drawAnswer(null)).toEqual([]);
  });
});
