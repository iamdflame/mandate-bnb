/**
 * A book no deployment answered for is not a reading (13 Dec).
 *
 * /jobs said "0 ever opened" against the API's 14: the read had failed on
 * every contract, resolved as an empty book, and the cache kept it as the
 * reading, even over a good one. These hold the fix: the caller still learns
 * which deployments did not answer, and the cache keeps nothing from it.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => ({ readContract: vi.fn(), getBlockNumber: vi.fn() }));
vi.mock("@/lib/chain/rpc", () => ({ bscClient: () => rpc }));

const MANDATE = { principal: "0x1", agent: "0x2", capital: 5n, bond: 1n, category: 0, state: 1, epochsSettled: 0, epochsTotal: 24, cumulativeAlphaBps: 0n, strikes: 0 };
const answers = () => {
  rpc.readContract.mockImplementation(async ({ functionName }: { functionName: string }) => (functionName === "mandateCount" ? 1n : MANDATE));
  rpc.getBlockNumber.mockResolvedValue(100n);
};
const silent = () => {
  rpc.readContract.mockRejectedValue(new Error("fetch failed"));
  rpc.getBlockNumber.mockRejectedValue(new Error("fetch failed"));
};

beforeEach(() => {
  vi.resetModules();
  vi.useRealTimers();
  rpc.readContract.mockReset();
  rpc.getBlockNumber.mockReset();
});

describe("a book no deployment answered for", () => {
  it("is handed back unread by name, never as zero mandates read", async () => {
    silent();
    const { readBook } = await import("../chain/book");
    const book = await readBook();
    expect(book.rows).toHaveLength(0);
    expect(book.unread).toEqual(["v2", "v1", "v0"]);
  });

  it("is not cached: the next request asks the chain again", async () => {
    silent();
    const { readBook } = await import("../chain/book");
    await readBook();
    const calls = rpc.readContract.mock.calls.length;
    answers();
    const book = await readBook();
    expect(rpc.readContract.mock.calls.length).toBeGreaterThan(calls);
    expect(book.opened).toBe(3);
    expect(book.unread).toEqual([]);
  });

  it("never replaces the last good reading when a refresh fails", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-13T10:00:00Z"));
    answers();
    const { readBook } = await import("../chain/book");
    expect((await readBook()).opened).toBe(3);
    silent();
    // Past fresh, inside stale: the cached reading is served while a refresh runs behind it, and that refresh fails.
    vi.setSystemTime(new Date("2026-12-13T10:00:20Z"));
    expect((await readBook()).opened).toBe(3);
    await new Promise((r) => setTimeout(r, 0));
    expect((await readBook()).opened).toBe(3);
  });
});
