import { describe, expect, it } from "vitest";
import { censusSlice, OTHER_FIRST } from "@/lib/census/run";

const agent = (tokenId: string, category: string | null) => ({ tokenId, category });

describe("a census slice (13 Dec)", () => {
  const read: Record<string, string> = { "1": "2026-12-13T08:00:00Z", "2": "2026-12-13T07:00:00Z", "9": "2026-12-12T01:00:00Z" };
  const lastTry = (id: string) => read[id] ?? "";

  it("calls our four jobs first, longest since read first, and gives every other agent a quarter of the slice", () => {
    const registered = [agent("1", "rebalancing"), agent("2", "health-factor"), agent("3", "grid-trading"), agent("4", "yield-optimisation"), agent("7", null), agent("8", null), agent("9", null)];
    const slice = censusSlice(registered, lastTry, 4);
    expect(slice.map((a) => a.tokenId)).toEqual(["3", "4", "2", "7"]);
  });

  it("calls an outside agent the sweep found answering first, the first time only", () => {
    const seed = [...OTHER_FIRST][0]!;
    const registered = [agent("1", "rebalancing"), agent("7", null), agent(seed, null)];
    expect(censusSlice(registered, lastTry, 4).map((a) => a.tokenId)).toEqual(["1", seed]);
    const readAlready = (id: string) => (id === seed ? "2026-12-13T09:00:00Z" : lastTry(id));
    expect(censusSlice(registered, readAlready, 4).map((a) => a.tokenId)).toEqual(["1", "7"]);
  });

  it("calls an agent that answered last time before any stranger, once a day has nearly passed", () => {
    const registered = [agent("1", "rebalancing"), ...Array.from({ length: 50 }, (_, i) => agent(String(100 + i), null)), agent("9", null)];
    const now = Date.parse("2026-12-13T09:00:00Z"); // "9" was last called 32 hours before
    expect(censusSlice(registered, lastTry, 4, (id) => id === "9", now).map((a) => a.tokenId)).toEqual(["1", "9"]);
    // Called a few hours ago, or silent last time: it waits its turn behind the ones never called.
    expect(censusSlice(registered, lastTry, 4, (id) => id === "9", Date.parse("2026-12-12T10:00:00Z")).map((a) => a.tokenId)).toEqual(["1", "100"]);
    expect(censusSlice(registered, lastTry, 4, () => false, now).map((a) => a.tokenId)).toEqual(["1", "100"]);
  });

  it("calls everyone when no limit is set", () => {
    expect(censusSlice([agent("7", null), agent("1", "rebalancing")], lastTry)).toHaveLength(2);
  });
});
