/**
 * /jobs never draws a failed read as zeros (13 Dec).
 *
 * The page said "0 ever opened" against the API's 14: no contract had
 * answered and the empty book was shown as a reading. A figure whose source
 * did not answer now says "not read"; one the canonical market answered for
 * is still shown.
 */

import { describe, expect, it, vi } from "vitest";
import { createElement, Fragment, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { MarketState } from "@/lib/market/market-state";

const m = vi.hoisted(() => ({ marketState: vi.fn() }));
vi.mock("@/lib/market/market-state", () => ({ marketState: m.marketState }));
vi.mock("@/lib/data/live", () => ({ live: async () => undefined }));
vi.mock("@/lib/market/hires", () => ({ hireCounts: async () => ({}), OPERATED_WALLETS: new Set<string>() }));
vi.mock("@/lib/view/jobs", () => ({ viewTakers: () => [] }));
vi.mock("@/lib/market/epochs", () => ({ EPOCHS_FROM: 5 }));
vi.mock("@/components/v2/shell/AppShell", () => ({ default: ({ children }: { children: ReactNode }) => createElement(Fragment, null, children) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => createElement("a", { href, ...rest }, children) }));

const { default: JobsPage } = await import("../../app/jobs/page");

const job = (id: number, state: number, deployment = "v2") => ({
  id,
  deployment,
  deploymentAddress: "0x6052C0ab83a99Fb37aC598c23b8E369fB21C71B2",
  canonical: deployment === "v2",
  category: 0,
  state,
  principal: "0x54c06cc2623aaa2dcc38b17fa07ad2e99b363c90",
  agent: "0x090d19610cdb4d6bb011d9eb579910ac3296bb0a",
  agentTokenId: "337831",
  agentName: "MANDATE House Keeper B",
  agentCategory: "grid-trading",
  capitalWei: "200000000000000",
  bondWei: "0",
  epochsSettled: 0,
  epochsTotal: 24,
  cumulativeAlphaBps: 0,
  strikes: 0,
  bids: [],
  requiredBondWei: null,
});

const book = (o: Partial<MarketState>): MarketState => ({
  at: "2026-12-13T05:00:00.000Z",
  blockNumber: "139043840",
  market: "0x6052C0ab83a99Fb37aC598c23b8E369fB21C71B2",
  unread: [],
  mandates: [],
  totals: { opened: 0, active: 0, underMandateWei: "0", bondedWei: "0" },
  ...o,
});

const render = async () => renderToStaticMarkup(await JobsPage());
const figures = (html: string) => [...html.matchAll(/<span class="k-fig__n[^"]*">([^<]*)<\/span>\s*<span class="k-fig__l">([^<]*)</g)].map((x) => `${x[1]} ${x[2]}`);

// Each test sets its own reading. (A mockReset in beforeEach makes vitest fail a test on a rejection the page catches.)

describe("/jobs when the chain does not answer", () => {
  it("says not read, never 0, when the read throws", async () => {
    m.marketState.mockImplementation(async () => {
      throw new Error("fetch failed");
    });
    const html = await render();
    expect(figures(html)).toEqual(["not read open for bids", "not read running now", "not read ever opened"]);
    expect(html).toContain("The chain did not answer this time");
  });

  it("says not read when no deployment answered, rather than 0 ever opened", async () => {
    m.marketState.mockImplementation(async () => book({ unread: ["v2", "v1", "v0"] }));
    const html = await render();
    expect(figures(html)).toEqual(["not read open for bids", "not read running now", "not read ever opened"]);
    expect(html).not.toContain("BNB under mandate");
  });

  it("counts what the canonical market answered for, and leaves the total to a full read", async () => {
    m.marketState.mockImplementation(async () => book({ unread: ["v0"], mandates: [job(5, 0), job(7, 1)], totals: { opened: 2, active: 2, underMandateWei: "400000000000000", bondedWei: "0" } }));
    const html = await render();
    expect(figures(html)).toEqual(["1 open for bids", "1 running now", "not read ever opened"]);
    expect(html).toContain("v0 did not answer");
  });

  it("shows every figure from a full read", async () => {
    m.marketState.mockImplementation(async () => book({ mandates: [job(5, 0), job(1, 1)], totals: { opened: 14, active: 13, underMandateWei: "7858649000000000", bondedWei: "2816000000000000" } }));
    const html = await render();
    // Job #1 is one of our September tests: halted, so it is not counted as running.
    expect(figures(html)).toEqual(["1 open for bids", "0 running now", "14 ever opened"]);
    expect(html).toContain("Our own test, halted in September");
  });
});
