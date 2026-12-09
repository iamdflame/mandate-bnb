import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { agree, agreeOn, consensus, drawAnswer, headline, type Headline } from "../view/answer";
import { askInputs } from "../market/ask";
import { DEMO_ADDRESS } from "../demo-address";

const { answers } = JSON.parse(readFileSync(join(__dirname, "fixtures", "answers.json"), "utf8")) as { answers: Record<string, unknown> };
const head = (id: string) => headline(drawAnswer(answers[id]));

describe("what each answer leads with, for lining agents up (answers of 9 Dec)", () => {
  it("leads a health answer with its health factor, as the agent sent it", () => {
    for (const id of ["344123", "302257", "341556"]) {
      const h = head(id)!;
      expect(h.label, id).toBe("Health factor");
      expect(h.value, id).toBe("51.20");
      expect(h.n!, id).toBeCloseTo(51.196, 2);
    }
    expect(head("367904")).toEqual({ label: "Health factor", value: "No debt", n: null });
  });

  it("leads rates with the best one, a grid with its span, positions with how many are in range", () => {
    expect(head("304493")).toMatchObject({ label: "Best rate", value: "5.3% FDUSD" });
    expect(head("302258")).toMatchObject({ label: "Grid", value: "10 levels, 378.35 to 511.89", n: 10 });
    expect(head("344119")).toMatchObject({ label: "In range", value: "0 of 3", n: 0 });
  });

  it("leads a single pick with its rate and venue, the net figure first", () => {
    // Tidemark: one venue, its net realised APR beside the realised one.
    expect(head("358786")).toMatchObject({ label: "Best rate", value: "3.35% Venus vUSDT" });
    // Sluicegate, 9 Dec: a venue sent in lower case, a net APR.
    const sluice = drawAnswer({ recommend: true, venue: "venus", netAprPct: 3.3073493672326078, grossAprPct: 3.308704672378208, sizeUsd: 1000, declineReason: null });
    expect(sluice).toEqual([{ kind: "pick", venue: "Venus", pct: 3.3073493672326078, basis: "Net APR", sizeUsd: 1000, declined: null }]);
    expect(headline(sluice)).toMatchObject({ label: "Best rate", value: "3.31% Venus" });
  });

  it("gives a preview of paid work no figure, and an answer it cannot draw none", () => {
    for (const id of ["374107", "374112", "374113", "374114", "344121"]) expect(head(id), id).toBeNull();
  });
});

describe("whether agents asked the same question agree", () => {
  const hf = (n: number | null): Headline => ({ label: "Health factor", value: n === null ? "No debt" : String(n), n });
  it("agrees on health factors within half a percent", () => {
    expect(agreeOn([head("344123")!, head("302257")!, head("341556")!])).toBe(true);
    expect(agreeOn([hf(51.2), hf(48)])).toBe(false);
    expect(agree([1.5, 1.505])).toBe(true);
  });

  it("states the span when agreeing figures differ in the last place shown", () => {
    expect(consensus([head("344123")!, head("302257")!, head("341556")!])).toEqual({ kind: "same", value: "51.20" });
    expect(consensus([hf(51.1949), hf(51.196)])).toEqual({ kind: "same", value: "51.19 to 51.20" });
  });

  it("never counts No debt as agreeing with a number, or a single answer as agreement", () => {
    expect(agreeOn([hf(51.2), hf(null)])).toBe(false);
    expect(agreeOn([hf(null), hf(null)])).toBe(true);
    expect(agreeOn([hf(51.2)])).toBeNull();
  });

  it("holds positions in range to both counts: 0 of 3 is not 0 of 5, though both find none in range", () => {
    expect(agreeOn([head("344119")!, head("363709")!])).toBe(false);
    expect(consensus([head("344119")!, head("363709")!])).toEqual({ kind: "counts", inside: 0, totals: [3, 5] });
    expect(consensus([head("344119")!, head("344119")!])).toEqual({ kind: "same", value: "0 of 3" });
    const one: Headline = { label: "In range", value: "1 of 3", n: 1, of: 3 };
    expect(consensus([head("344119")!, one])).toEqual({ kind: "split" });
  });

  it("does not ask agents to agree on a choice: the best rate or a grid", () => {
    expect(agreeOn([head("304493")!, head("344122")!])).toBeNull();
  });
});

describe("what an ask is sent with", () => {
  it("uses the demo account when no wallet is named, and says so", () => {
    expect(askInputs({})).toEqual({ wallet: DEMO_ADDRESS, demo: true });
    expect(askInputs({ wallet: "not a wallet" })).toEqual({ wallet: DEMO_ADDRESS, demo: true });
    const w = "0x1111111111111111111111111111111111111111";
    expect(askInputs({ wallet: ` ${w} ` })).toEqual({ wallet: w, demo: false });
  });

  it("takes an amount only as a plain positive figure, under either name", () => {
    expect(askInputs({ amount: "2500" }).amount).toBe("2500");
    expect(askInputs({ capital: "2500.5" }).amount).toBe("2500.5");
    expect(askInputs({ amount: "0" }).amount).toBeUndefined();
    expect(askInputs({ amount: "1e9" }).amount).toBeUndefined();
  });
});
