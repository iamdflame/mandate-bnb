import { describe, expect, it } from "vitest";
import { looksAtWallet, preCheck, repeatOf, walletOf, REPEAT_MS } from "@/lib/hire/precheck";
import { agoText } from "@/lib/hire/words";
import { WAYS } from "@/lib/hire/ways";
import { rowsOf } from "@/components/k/AnswerView";
import type { WalletCheck } from "@/lib/core/checks";
import type { Ask } from "@/lib/hire/asks";

const check = (p: Partial<WalletCheck>): WalletCheck => ({ blockNumber: "1", venus: null, positions: [], idle: null, unread: [], ...p });
const pos = (closed: boolean) => ({ tokenId: "1", symbol0: "WBNB", symbol1: "USDT", fee: 500, tickLower: 0, tickUpper: 10, tick: 5, inRange: true, ticksOut: 0, closed });

describe("a free look before paying (lib/hire/precheck)", () => {
  it("looks only for jobs about what one wallet holds", () => {
    expect(looksAtWallet("health-factor")).toBe(true);
    expect(looksAtWallet("rebalancing")).toBe(true);
    expect(looksAtWallet("yield-optimisation")).toBe(false);
    expect(looksAtWallet("grid-trading")).toBe(false);
    expect(looksAtWallet(null)).toBe(false);
  });

  it("says a wallet with no Venus loan gives Guard-1 nothing to read", () => {
    expect(preCheck("health-factor", "Guard-1", check({ venus: { active: false, liquidityUsd: 0, shortfallUsd: 0 } }))).toEqual({
      tone: "empty",
      text: "This wallet has no Venus loan, so Guard-1 has nothing to read. Its answer would say just that.",
    });
    // Supplied but borrowing nothing (Yield-1's own supply): nothing can be liquidated.
    expect(preCheck("health-factor", "Guard-1", check({ venus: { active: true, borrowUsd: 0, suppliedUsd: 1 } }))?.tone).toBe("empty");
    expect(preCheck("health-factor", "Guard-1", check({ venus: { active: true, borrowUsd: 0.08, healthFactor: 2.4 } }))?.tone).toBe("ok");
  });

  it("says nothing when the read failed: a failed read is never a fact", () => {
    expect(preCheck("health-factor", "Guard-1", check({ venus: null, unread: ["Venus borrowing"] }))).toBeNull();
    expect(preCheck("health-factor", "Guard-1", check({ venus: { active: false }, unread: ["Venus borrowing"] }))).toBeNull();
    // Active, but what it borrows was not read: no claim either way.
    expect(preCheck("health-factor", "Guard-1", check({ venus: { active: true } }))).toBeNull();
    expect(preCheck("rebalancing", "Range-1", check({ positions: [], unread: ["PancakeSwap positions"] }))).toBeNull();
  });

  it("says a wallet with no open PancakeSwap position gives Range-1 nothing to keep in range", () => {
    expect(preCheck("rebalancing", "Range-1", check({ positions: [] }))?.text).toBe("This wallet holds no PancakeSwap V3 position, so Range-1 has nothing to keep in range. Its answer would say just that.");
    expect(preCheck("rebalancing", "Range-1", check({ positions: [pos(true), pos(true)] }))?.tone).toBe("empty");
    expect(preCheck("rebalancing", "Range-1", check({ positions: [pos(true), pos(false)] }))).toEqual({ tone: "ok", text: "This wallet holds an open PancakeSwap V3 position, so Range-1 has something to read." });
    expect(preCheck("rebalancing", "Range-1", check({ positions: [pos(false), pos(false)] }))?.text).toContain("2 open PancakeSwap V3 positions");
  });

  it("reads the wallet a question names, and only a whole address", () => {
    const inputs = [{ name: "position", kind: "position" }, { name: "wallet", kind: "wallet" }];
    expect(walletOf(inputs, { wallet: "0xf910000000000000000000000000000000004121" })).toBe("0xf910000000000000000000000000000000004121");
    expect(walletOf(inputs, { wallet: "0xf910" })).toBeNull();
    expect(walletOf(inputs, { position: "7546488" })).toBeNull();
  });
});

describe("the same question asked twice (repeatOf)", () => {
  const now = Date.parse("2026-12-15T12:00:00Z");
  const ask = (p: Partial<Ask>): Ask =>
    ({ id: "a", rail: "call", agentId: "344123", agentName: "Guard-1", category: "health-factor", asked: "", inputs: { wallet: "0xAbC" }, price: null, usualMs: null, payer: null, startedAt: now - 120_000, workAt: null, endedAt: now - 60_000, steps: [], status: "answered", tx: null, jobId: null, money: "", error: null, seen: true, inView: false, ...p }) as Ask;

  it("finds an answer to the same question within the hour, whatever the case of the address", () => {
    expect(repeatOf([ask({})], "344123", { wallet: "0xabc" }, now)?.id).toBe("a");
  });
  it("not another agent's, another question, an old one, or one that did not answer", () => {
    expect(repeatOf([ask({ agentId: "344119" })], "344123", { wallet: "0xabc" }, now)).toBeNull();
    expect(repeatOf([ask({})], "344123", { wallet: "0xdef" }, now)).toBeNull();
    expect(repeatOf([ask({ endedAt: now - REPEAT_MS - 1 })], "344123", { wallet: "0xabc" }, now)).toBeNull();
    expect(repeatOf([ask({ status: "failed" })], "344123", { wallet: "0xabc" }, now)).toBeNull();
  });
  it("ignores blank fields, so an optional input left empty is the same question", () => {
    expect(repeatOf([ask({ inputs: { wallet: "0xabc", position: "" } })], "344123", { wallet: "0xABC" }, now)?.id).toBe("a");
  });
});

describe("words for time and the two ways to pay", () => {
  it("says how long ago as a person would", () => {
    expect(agoText(20_000)).toBe("just now");
    expect(agoText(4 * 60_000)).toBe("4 min ago");
    expect(agoText(2 * 3600_000)).toBe("2 h ago");
    expect(agoText(3 * 86_400_000)).toBe("3 days ago");
  });
  it("gives one count of escrow confirmations, true of every wallet", () => {
    expect(WAYS.escrow.confirms).toBe("one confirmation where your wallet can batch them, otherwise five");
    for (const t of [WAYS.escrow.how, WAYS.escrow.signs, WAYS.call.how, WAYS.call.signs, WAYS.prices]) expect(t).not.toMatch(/[—·]/);
  });
});

describe("the rows under an answer (components/k/AnswerView rowsOf)", () => {
  it("leaves out a nested object that would read only as '4 fields', and the leading sentence", () => {
    const answer = { summary: "This wallet has no Venus position.", wallet: "0xabc", venus: false, paid: { by: "0x1", amount: "0.05 USD1", settlement: "0x2", network: "eip155:56" } };
    expect(rowsOf(answer, "summary")?.map(([k]) => k)).toEqual(["wallet", "venus"]);
  });
  it("keeps a small nested object, which reads as its own fields", () => {
    expect(rowsOf({ rates: { venus: 0.03, aave: 0.04 } }, null)?.map(([k]) => k)).toEqual(["rates"]);
  });
  it("gives no rows for anything but an object", () => {
    expect(rowsOf("plain words", null)).toBeNull();
    expect(rowsOf([1, 2], null)).toBeNull();
  });
});
