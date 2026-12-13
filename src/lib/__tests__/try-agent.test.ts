/**
 * "Try free" and "Ask every agent" report a seller with no free answer as one
 * that sells only paid jobs, in its own words, never as an error or an answer.
 */

import { describe, expect, it, vi } from "vitest";

// A plain function per test rather than a spy: a spy whose implementation rejects is reported as a failure even when the caller handles it.
const m = vi.hoisted(() => ({ free: (async () => undefined) as (a2a: string, task: string) => Promise<unknown> }));
vi.mock("@/lib/data/snapshots", async (orig) => ({ ...(await orig<typeof import("@/lib/data/snapshots")>()), warm: async () => undefined }));
vi.mock("@/lib/data/probes", async (orig) => ({
  ...(await orig<typeof import("@/lib/data/probes")>()),
  escrowQuoteMap: () => ({ "990000201": { kind: "sdk", a2a: "https://seller.test/a2a", task: null } }),
}));
vi.mock("@/lib/escrow/a2a", async (orig) => ({ ...(await orig<typeof import("@/lib/escrow/a2a")>()), tryFree: (a2a: string, task: string) => m.free(a2a, task) }));

const { tryAgent } = await import("../market/try");
const { NoFreeAnswer, FreeRefused } = await import("../escrow/a2a");

describe("a free try of a seller on BNB's SDK", () => {
  const ask = () => tryAgent("990000201", { wallet: "0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90" }, { category: "health-factor", name: "Seller" });

  it("shows its answer when it gives one", async () => {
    m.free = async () => ({ healthFactor: 51.19 });
    await expect(ask()).resolves.toMatchObject({ kind: "answer", answer: { healthFactor: 51.19 } });
  });

  it("says it answers only paid jobs when it has no free answer, with its words whole", async () => {
    m.free = async () => {
      throw new NoFreeAnswer("its free endpoint takes only negotiate and notify_funded, so its work comes only with a paid escrowed job", "its free endpoint takes only negotiate and notify_funded");
    };
    await expect(ask()).resolves.toEqual({
      kind: "paid-only",
      task: expect.any(String),
      reason: "It answers only paid jobs: its free endpoint takes only negotiate and notify_funded, so its work comes only with a paid escrowed job.",
    });
  });

  it("keeps a refusal a refusal, and a failure to answer an error", async () => {
    m.free = async () => {
      throw new FreeRefused("free questions are not answered");
    };
    await expect(ask()).resolves.toMatchObject({ kind: "paid-only", reason: 'It answered, and turned a free question down: "free questions are not answered"' });
    m.free = async () => {
      throw new Error("no answer in 20s");
    };
    await expect(ask()).resolves.toMatchObject({ kind: "error" });
  });
});
