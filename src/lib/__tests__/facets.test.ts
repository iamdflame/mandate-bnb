/**
 * The /agents Filters panel counts what the cards say.
 *
 * 13 Dec: "Escrowed job (ERC-8183) 3" while most ready cards offered an
 * escrowed job (it counted jobs with capital), "Has settled history 27" while
 * the cards said "no outside buyer yet" (it counted our own paid tests), and
 * "Web 259" beside "web 1". Each filter now applies, and counts, the hire
 * law's rails and the card's own paid-work line, and a protocol is one
 * protocol however its cards spell it.
 */

import { describe, expect, it } from "vitest";
import type { Listing } from "@/lib/market/listing";
import type { KernelRecord } from "@/lib/view/record";
import { applyQuery, EMPTY, PRED, parseQuery, topProtocols, underPrice, withoutFilters, workOf } from "@/lib/market/catalogue";

const now = () => new Date(Date.now() - 5 * 60_000).toISOString();

const listing = (over: Partial<Listing> = {}): Listing =>
  ({
    tokenId: "990000101",
    name: "Agent",
    what: null,
    category: "rebalancing",
    categoryLabel: "Rebalancing",
    confidence: 1,
    matched: [],
    owner: "0x00000000000000000000000000000000000000aa",
    protocols: [],
    probe: { answered: true, status: 402, latencyMs: 300, endpoint: "https://x.test", at: now() },
    liveness: "live",
    declaresPayment: true,
    quote: null,
    escrowQuote: null,
    priceLabel: null,
    registryVerified: false,
    reviews: 0,
    reviewQuality: null,
    checksPassed: null,
    custodySeparate: null,
    avgScore: null,
    registryScore: null,
    hires: 0,
    settled: 0,
    usdPrice: null,
    createdAt: null,
    signals: [],
    readiness: 0,
    copies: 1,
    firstOfProduct: true,
    kernel: null,
    work: null,
    ...over,
  }) as Listing;

const perAnswer = (tokenId: string, over: Partial<Listing> = {}) =>
  listing({ tokenId, quote: { payable: true, amount: "50000", decimals: 6, endpoint: "https://x.test/call", transferMethod: null } as never, priceLabel: "0.05 USDT", usdPrice: 0.05, ...over });
const escrowed = (tokenId: string, wei = "10000000000000000", over: Partial<Listing> = {}) =>
  listing({
    tokenId,
    probe: { answered: true, status: 200, latencyMs: 300, endpoint: "https://x.test/a2a", at: now(), protocol: "a2a" },
    escrowQuote: { a2a: "https://x.test/a2a", provider: "0x00000000000000000000000000000000000000cc", price: wei, service: null, serviceName: null, needs: null, etaSeconds: 60, at: now(), unpayable: null, kind: "sdk" } as never,
    priceLabel: "0.01 $U",
    usdPrice: Number(wei) / 1e18,
    ...over,
  });
// Declares a price and quoted one in a token we cannot pay: its card shows why, not a price.
const unpayable = (tokenId: string) => listing({ tokenId, quote: { payable: false, unpayable: "it wants ETH", amount: "1", decimals: 18, endpoint: "https://x.test" } as never, priceLabel: "1 ETH" });
const silent = (tokenId: string) => listing({ tokenId, liveness: "silent", probe: { answered: false, status: null, latencyMs: null, endpoint: "https://x.test", at: now() }, declaresPayment: true });

const record = (over: Partial<KernelRecord>): KernelRecord => ({ decided: 0, delivered: 0, expired: 0, rejected: 0, buyers: 0, open: 0, tests: { delivered: 0, decided: 0 }, agents: 1, since: null, ...over }) as KernelRecord;

describe("how you pay, by the hire law's rails", () => {
  it("counts an escrowed job where the card offers one, not a job with capital", () => {
    const shelf = [escrowed("1"), escrowed("2"), perAnswer("3"), unpayable("4"), silent("5")];
    expect(shelf.filter(PRED.escrowed).map((l) => l.tokenId)).toEqual(["1", "2"]);
    // A job with capital in our own market is still its own rail, for /jobs and the funnel.
    expect(shelf.filter(PRED.job)).toEqual([]);
  });

  it("counts a paid answer only where the hire law offers one: a declared or unpayable price is not one", () => {
    const shelf = [escrowed("1"), perAnswer("3"), unpayable("4"), silent("5")];
    expect(shelf.filter(PRED.x402).map((l) => l.tokenId)).toEqual(["3"]);
  });

  it("filters to exactly what it counts, each option under its own name", () => {
    const shelf = [escrowed("1"), escrowed("2"), perAnswer("3"), unpayable("4")];
    const jobs = applyQuery(shelf, parseQuery({ rail: "escrow", view: "all" })).shown.map((l) => l.tokenId).sort();
    expect(jobs).toEqual(shelf.filter(PRED.escrowed).map((l) => l.tokenId).sort());
    expect(applyQuery(shelf, parseQuery({ rail: "x402", view: "all" })).shown.map((l) => l.tokenId)).toEqual(["3"]);
    // "job" stays a job with capital, as /jobs links to it: none of these takes one.
    expect(applyQuery(shelf, parseQuery({ rail: "job", view: "all" })).shown).toEqual([]);
    expect(parseQuery({ rail: "anything" }).rail).toBeNull();
  });
});

describe("price, as the card shows it", () => {
  it("counts a price only where a ready card shows one, and compares the card's own price", () => {
    const shelf = [escrowed("1"), perAnswer("3"), unpayable("4"), silent("5")];
    expect(shelf.filter(PRED.payable).map((l) => l.tokenId)).toEqual(["1", "3"]);
    // The escrowed job leads the card at $0.01; its per-call price, if any, does not decide the filter.
    expect(underPrice(escrowed("1"), 0.05)).toBe(true);
    expect(underPrice(perAnswer("3"), 0.05)).toBe(true);
    expect(underPrice(escrowed("6", "100000000000000000"), 0.05)).toBe(false);
    expect(underPrice(unpayable("4"), 10)).toBe(false);
    const cheap = applyQuery(shelf, { ...EMPTY, max: 0.05 }).shown.map((l) => l.tokenId).sort();
    expect(cheap).toEqual(shelf.filter((l) => underPrice(l, 0.05)).map((l) => l.tokenId).sort());
  });

  it("orders Lowest price by the price on each card", () => {
    const shelf = [perAnswer("3"), escrowed("1"), escrowed("6", "100000000000000000"), silent("5")];
    expect(applyQuery(shelf, { ...EMPTY, sort: "price" }).shown.map((l) => l.tokenId)).toEqual(["1", "3", "6", "5"]);
  });
});

describe("delivered for outside buyers, as the card's paid-work line says", () => {
  it("counts paid work delivered for buyers outside MANDATE, never our own paid tests", () => {
    const proven = escrowed("1", undefined, { kernel: record({ decided: 5, delivered: 5, buyers: 2 }) });
    const ourTestsOnly = escrowed("2", undefined, { settled: 2, kernel: record({ tests: { delivered: 2, decided: 2 } }) });
    const failing = escrowed("3", undefined, { kernel: record({ decided: 2, delivered: 0, expired: 2, buyers: 2 }) });
    expect(workOf(proven).state).toBe("proven");
    expect(workOf(ourTestsOnly).state).toBe("tests");
    expect([proven, ourTestsOnly, failing].filter(PRED.settled).map((l) => l.tokenId)).toEqual(["1"]);
    expect(applyQuery([proven, ourTestsOnly, failing], { ...EMPTY, settled: true }).shown.map((l) => l.tokenId)).toEqual(["1"]);
  });
});

describe("protocols, one however they are spelled", () => {
  it("merges spellings, names each the way most cards write it, and counts each agent once", () => {
    const shelf = [
      listing({ tokenId: "1", protocols: ["Web", "A2A"] }),
      listing({ tokenId: "2", protocols: ["Web"] }),
      listing({ tokenId: "3", protocols: ["web", "Web "] }),
      listing({ tokenId: "4", protocols: ["a2a"] }),
      listing({ tokenId: "5", protocols: ["MCP"] }),
    ];
    expect(topProtocols(shelf)).toEqual([
      { name: "Web", count: 3 },
      { name: "A2A", count: 2 },
      { name: "MCP", count: 1 },
    ]);
    // The filter matches without case, so it keeps exactly the count it shows.
    expect(applyQuery(shelf, { ...EMPTY, proto: "Web" }).shown).toHaveLength(3);
  });
});

describe("the panel counts the cards in view", () => {
  it("clears its own filters and keeps the tab, job and search", () => {
    const q = parseQuery({ view: "ready", category: "rebalancing", q: "range", settled: "1", priced: "1", max: "0.05", rail: "escrow", proto: "Web", live: "1" });
    const bare = withoutFilters(q);
    expect(bare).toMatchObject({ view: "ready", category: "rebalancing", q: "range", settled: false, priced: false, max: null, rail: null, proto: null, live: false });
  });

  it("counts only the ready tab's cards on the ready tab", () => {
    const shelf = [escrowed("1"), perAnswer("3"), unpayable("4"), silent("5")];
    const inView = applyQuery(shelf, withoutFilters(parseQuery({ view: "ready" }))).shown;
    expect(inView.map((l) => l.tokenId).sort()).toEqual(["1", "3"]);
    expect(inView.filter(PRED.live)).toHaveLength(2);
  });
});
