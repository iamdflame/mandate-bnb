/**
 * The search box finds the agent it is asked for, first.
 *
 * 13 Dec: "guard", "range" and "yield" never returned Guard-1, Range-1 or
 * Yield-1, Enter opened an unrelated agent, and "Mandate" returned none of
 * ours. The rows came back in index order, the first 48 whose words held the
 * text. These are the rows as the index held them that day, in that order.
 */

import { describe, expect, it } from "vitest";
import { matchTier, rankAgents, shortName, type Searchable } from "@/lib/market/search";

const a = (tokenId: string, name: string, category: Searchable["category"] = null, description: string | null = null): Searchable => ({ tokenId, name, category, description });

// Index order, as the old search returned them.
const INDEX: Searchable[] = [
  a("266933", "BNB Lending Guardian", "health-factor", "guards a Venus loan"),
  a("154180", "BORT Vault Guardian #10468", "yield-optimisation"),
  a("269706", "Agripinaa Ranger", "rebalancing", "a ranger that guards ranges"),
  a("124242", "QuantumVanguard"),
  a("45650", "V3 Pools powered by HeyAnon", "rebalancing", "rebalance a range"),
  a("259574", "RangeKeeper"),
  a("265876", "BNB Yield Optimizer", "yield-optimisation"),
  a("341555", "Sluicegate", "yield-optimisation", "places idle yield"),
  a("30849", "@0xbaobsc · Ensoul", null, "a mandate for the soul"),
  a("293902", "mandaterebalance-agent", "rebalancing"),
  a("337826", "MANDATE House Keeper A", "health-factor"),
  a("336161", "MANDATE Assay Office"),
  a("344119", "Mandate Range-1", "rebalancing"),
  a("344121", "Mandate Grid-1", "grid-trading"),
  a("344122", "Mandate Yield-1", "yield-optimisation"),
  a("344123", "Mandate Guard-1", "health-factor"),
];
const OURS: Record<string, string> = { "344119": "Range-1", "344121": "Grid-1", "344122": "Yield-1", "344123": "Guard-1" };
// Ready to hire that day: three of ours (Grid-1 is paused), and two outside agents.
const READY = new Set(["344119", "344122", "344123", "341555", "266933"]);
const facts = { short: (id: string) => OURS[id] ?? null, hireable: (id: string) => READY.has(id) };
const ids = (text: string, n = 8) => rankAgents(INDEX, text, facts).slice(0, n).map((h) => h.agent.tokenId);

describe("the agent asked for comes first", () => {
  it("finds our four by the short name a person types, first, so Enter opens it", () => {
    expect(ids("guard")[0]).toBe("344123");
    expect(ids("range")[0]).toBe("344119");
    expect(ids("yield")[0]).toBe("344122");
    expect(ids("Grid-1")[0]).toBe("344121");
  });

  it("answers Mandate with ours, ready to hire first, before our operating wallets", () => {
    const got = ids("Mandate");
    expect(got.slice(0, 3)).toEqual(["344119", "344122", "344123"]);
    expect(got.indexOf("344121")).toBeLessThan(got.indexOf("337826"));
    // A word that only appears in a description comes last.
    expect(got[got.length - 1]).toBe("30849");
  });

  it("finds one of ours by its short name even while it cannot be hired, before a stranger whose name starts the same", () => {
    const shelf = [a("269226", "Yield Allocator", "yield-optimisation"), a("344122", "Mandate Yield-1", "yield-optimisation"), a("259574", "RangeKeeper"), a("344119", "Mandate Range-1", "rebalancing")];
    const none = { short: facts.short, hireable: (id: string) => id === "269226" };
    expect(rankAgents(shelf, "yield", none).map((h) => h.agent.tokenId)).toEqual(["344122", "269226"]);
    expect(rankAgents(shelf, "range", none)[0]!.agent.tokenId).toBe("344119");
  });

  it("puts a job's agents next, ready to hire first, then other matches ready to hire, then the rest", () => {
    const got = ids("yield", 16);
    expect(got.slice(0, 4)).toEqual(["344122", "341555", "154180", "265876"]);
    const guard = ids("guard", 16);
    // After the exact and leading matches, the ready outside agent precedes the rest.
    expect(guard.indexOf("266933")).toBeLessThan(guard.indexOf("154180"));
  });
});

describe("how a match is graded", () => {
  it("grades exact, short name, name, job, word and anywhere", () => {
    expect(matchTier(a("344123", "Mandate Guard-1", "health-factor"), "guard-1", "Guard-1")).toBe(0);
    expect(matchTier(a("344123", "Mandate Guard-1", "health-factor"), "344123", "Guard-1")).toBe(0);
    expect(matchTier(a("344123", "Mandate Guard-1", "health-factor"), "guard", "Guard-1")).toBe(1);
    expect(matchTier(a("344123", "Mandate Guard-1", "health-factor"), "mandate", "Guard-1")).toBe(2);
    expect(matchTier(a("1", "Sluicegate", "yield-optimisation"), "yield", null)).toBe(3);
    expect(matchTier(a("1", "Sluicegate", "health-factor"), "health factor monitoring", null)).toBe(0);
    expect(matchTier(a("1", "BNB Lending Guardian", "health-factor"), "guard", null)).toBe(4);
    expect(matchTier(a("1", "QuantumVanguard"), "guard", null)).toBe(5);
    expect(matchTier(a("1", "Agent", null, "watches a range"), "range", null)).toBe(5);
    expect(matchTier(a("1", "Agent"), "nothing", null)).toBeNull();
    expect(matchTier(a("1", "Agent"), "  ", null)).toBeNull();
  });

  it("names our four by their short names, and nobody else", async () => {
    const { referenceRegistrations } = await import("@/lib/house");
    const regs = referenceRegistrations();
    expect(shortName(regs["guard-1"]!.tokenId)).toBe("Guard-1");
    expect(shortName(regs["range-1"]!.tokenId)).toBe("Range-1");
    expect(shortName("999999001")).toBeNull();
  });
});
