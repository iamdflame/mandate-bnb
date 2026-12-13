/**
 * Grid-1's result against holding, and the day we paused it, come from one
 * function, and every page reads it.
 *
 * 13 Dec: its page said it "lost $0.057 to simply holding" and, a few lines
 * down, "Against holding +$0.1006, it beat simply holding"; /judges said
 * "+$0.1005"; three pages gave three pause dates (23 Sept, 9 Oct, 11 Sept).
 * The window it was paused on closed on 11 Sep with 5 fills; marked at each
 * day's pool price, the same five fills read as a loss then and a gain in
 * December, on BNB's move alone.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { atClose, build, type GridWindow } from "@/lib/grid/window";
import { gridRecord, holdingUsd, performanceOf } from "@/lib/market/performance";
import { PAUSED, pauseForSlug, pausedOn } from "@/lib/market/paused";
import { referenceRegistrations } from "@/lib/house";

// The reading committed on 11 Sep, marked at that day's price.
const SEPT = JSON.parse(readFileSync(join(process.cwd(), "src/data/grid-window.json"), "utf8")) as GridWindow;
// The same five fills as stored on 13 Dec, marked at that day's pool price: "+$0.1014, beat holding".
const DEC: GridWindow = { ...SEPT, toBlock: 139_086_971, readAt: "2026-12-13T10:05:44.171Z", markPrice: 452.0795365690329, unrealisedUsd: 0.15700858024309494, pnlUsd: 0.10139577077444352, maxDrawdownUsd: 0.056797899731310324 };

describe("the window's result, at the window's close", () => {
  it("marks open lots at its last fill, so a closed window reads the same on any day", () => {
    const w = build(SEPT.fills, SEPT.toBlock);
    expect(w.markPrice).toBe(SEPT.fills[SEPT.fills.length - 1]!.price);
    expect(w.pnlUsd).toBeLessThan(0);
    expect(w.pnlUsd).toBeCloseTo(-0.0568, 4);
    // Gas is most of it: the trades themselves nearly broke even.
    expect(w.gasUsd).toBeCloseTo(0.0555, 4);
    expect(atClose(DEC).pnlUsd).toBe(w.pnlUsd);
    expect(atClose(SEPT).pnlUsd).toBe(w.pnlUsd);
    expect(atClose(DEC).maxDrawdownUsd).toBe(w.maxDrawdownUsd);
    // A stored reading keeps its own read time and block.
    expect(atClose(DEC).readAt).toBe(DEC.readAt);
    expect(atClose(DEC).toBlock).toBe(DEC.toBlock);
  });

  it("moves only when a new fill lands", () => {
    const last = SEPT.fills[SEPT.fills.length - 1]!;
    const next = { ...last, tx: "0x01" as const, block: last.block + 10, side: "buy" as const, price: 700, usdt: 0.14, wbnb: 0.0002 };
    expect(build([...SEPT.fills, next], last.block + 10).pnlUsd).not.toBe(build(SEPT.fills, SEPT.toBlock).pnlUsd);
    expect(build([], 1)).toMatchObject({ pnlUsd: 0, markPrice: null, winRate: null });
  });
});

describe("one record, read by every page", () => {
  it("states the result one way, from the stored reading whatever price it was marked at", () => {
    const r = gridRecord(DEC)!;
    expect(r.againstHoldingUsd).toBeCloseTo(-0.0568, 4);
    expect(r.againstHolding).toBe("−$0.0568");
    expect(gridRecord(SEPT)!.againstHolding).toBe(r.againstHolding);
    expect(r.gas).toBe("$0.0555");
    // With nothing passed in, the committed reading until the database's is read.
    expect(gridRecord()!.againstHolding).toBe("−$0.0568");
  });

  it("dates the pause one way, from the pause record", () => {
    const p = pauseForSlug("grid-1")!;
    expect(p.since).toBe("2026-09-23");
    expect(pausedOn(p)).toMatch(/^23 Sept? 2026$/);
    expect(gridRecord(DEC)!.paused).toEqual({ since: "2026-09-23", on: pausedOn(p), why: p.why });
    // The reason is its date and its why: no figure and no other date of its own to disagree with.
    expect(p.reason).toBe(`Paused by us on ${pausedOn(p)}: ${p.why}`);
    for (const x of PAUSED) {
      expect(x.reason).not.toMatch(/\$\d/);
      expect(x.reason.match(/\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*/g)).toEqual([pausedOn(x).replace(/ \d{4}$/, "")]);
    }
  });

  it("gives Grid-1's page the record's figure, and a summary that agrees with it", () => {
    const perf = performanceOf(referenceRegistrations()["grid-1"]!.tokenId, 0);
    expect(perf.kind).toBe("grid");
    const against = perf.figures.find((f) => f.label === "Against holding")!;
    expect(against).toEqual({ label: "Against holding", value: gridRecord()!.againstHolding, tone: "down" });
    expect(perf.summary).toMatch(/^It lost to simply holding over this window/);
    expect(perf.summary).not.toMatch(/It beat simply holding/);
    expect(perf.summary).toContain(`Paused by us on ${pausedOn(pauseForSlug("grid-1")!)}`);
  });

  it("writes a result against holding with its sign and four places, as every page shows it", () => {
    expect(holdingUsd(-0.056798)).toBe("−$0.0568");
    expect(holdingUsd(0.10139)).toBe("+$0.1014");
    expect(holdingUsd(0)).toBe("$0.0000");
  });
});
