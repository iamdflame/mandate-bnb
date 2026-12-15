/**
 * The check page reads a wallet the way its desk does (R1b ranks 12 and 15):
 * this wallet plus the passkey wallets it owns, the agents at work on either,
 * and a hole wherever a part could not be read. A total missing a wallet is
 * not a total; an unread leash record says nothing about agents.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Diagnosis } from "@/lib/diagnose";
import type { UserLeash } from "@/lib/leash/store";

const m = vi.hoisted(() => ({ diagnose: vi.fn(), leashesOf: vi.fn(), runsOfLeash: vi.fn() }));
vi.mock("@/lib/diagnose", () => ({ diagnose: m.diagnose }));
vi.mock("@/lib/leash/store", () => ({ leashesOf: m.leashesOf, runsOfLeash: m.runsOfLeash }));

const { wholeWallet, checkOf } = await import("@/lib/diagnose/whole");

const ME = "0x00000000000000000000000000000000000000a1";
const PK = "0x00000000000000000000000000000000000000b2";
const NOW = Date.parse("2026-12-15T12:00:00Z");

const dx = (idleUsd: number, over: Partial<Diagnosis> = {}): Diagnosis => ({
  input: ME,
  kind: "wallet",
  blockNumber: "70000000",
  positions: [],
  venus: { error: 0n, liquidityUsd: 0, shortfallUsd: 0, assetsIn: 0, active: false, collateralUsd: 0, borrowUsd: 0, suppliedUsd: 0, supplies: [] },
  idle: { holdings: [{ symbol: "USDT", amount: idleUsd, usd: idleUsd }], totalUsd: idleUsd, bnbUsd: 600 },
  findings: [],
  needed: [],
  unread: [],
  population: null,
  ...over,
});

const leash = (over: Partial<UserLeash>): UserLeash => ({
  id: "l1",
  wallet: PK,
  slug: "yield-1" as UserLeash["slug"],
  owner: ME,
  keyId: "k",
  publicKey: "p",
  dailyUsdt: "5",
  expiry: NOW / 1000 + 86_400,
  grantedAt: "2026-12-14T10:00:00Z",
  revokedAt: null,
  revokeTx: null,
  grantTx: null,
  budgetUsdt: null,
  ...over,
});

beforeEach(() => {
  m.diagnose.mockReset();
  m.leashesOf.mockReset();
  m.runsOfLeash.mockReset();
});

describe("checkOf", () => {
  it("serves the diagnosis in the API's shape, bigints as strings", () => {
    const c = checkOf(dx(3));
    expect(c.blockNumber).toBe("70000000");
    expect((c.venus as unknown as { error: unknown }).error).toBe("0");
    expect(c.idle?.totalUsd).toBe(3);
  });
});

describe("wholeWallet", () => {
  it("adds the passkey wallet it owns and names the agent on it", async () => {
    m.leashesOf.mockResolvedValue([leash({})]);
    m.diagnose.mockResolvedValue(dx(2, { input: PK }));
    m.runsOfLeash.mockResolvedValue([{ at: "2026-12-15T11:50:00Z", outcome: "acted", reason: "Supplied 1 USDT", readings: {}, txs: [] }]);
    const w = await wholeWallet(ME, dx(1.5), NOW);
    expect(w.ownUsd).toBeCloseTo(1.5);
    expect(w.totalUsd).toBeCloseTo(3.5);
    expect(w.owned).toEqual([{ address: PK, who: [expect.any(String)], valueUsd: 2 }]);
    expect(w.agents).toHaveLength(1);
    expect(w.agents[0]).toMatchObject({ slug: "yield-1", wallet: PK, onThis: false, dailyUsdt: "5", last: { outcome: "acted", reason: "Supplied 1 USDT" } });
    expect(w.ownedBy).toBeNull();
    expect(w.leashesUnread).toBe(false);
  });

  it("leaves the total a hole when an owned wallet could not be read", async () => {
    m.leashesOf.mockResolvedValue([leash({})]);
    m.diagnose.mockRejectedValue(new Error("rpc down"));
    m.runsOfLeash.mockResolvedValue([]);
    const w = await wholeWallet(ME, dx(1.5), NOW);
    expect(w.ownUsd).toBeCloseTo(1.5);
    expect(w.totalUsd).toBeNull();
    expect(w.owned[0]?.valueUsd).toBeNull();
  });

  it("says nothing about agents when the leash record is unread", async () => {
    m.leashesOf.mockRejectedValue(new Error("db down"));
    const w = await wholeWallet(ME, dx(1.5), NOW);
    expect(w.leashesUnread).toBe(true);
    expect(w.agents).toEqual([]);
    expect(w.totalUsd).toBeNull();
    expect(w.ownUsd).toBeCloseTo(1.5);
  });

  it("drops revoked and expired leashes, and names the owner of a passkey wallet", async () => {
    m.leashesOf.mockResolvedValue([leash({ id: "a", revokedAt: "2026-12-15T09:00:00Z" }), leash({ id: "b", expiry: NOW / 1000 - 10 })]);
    m.runsOfLeash.mockResolvedValue([]);
    const own = await wholeWallet(PK, dx(2, { input: PK }), NOW);
    expect(own.agents).toEqual([]);
    expect(own.ownedBy).toBe(ME);
    // Its own total: it owns no wallet, so the total is its own.
    expect(own.totalUsd).toBeCloseTo(2);
  });

  it("says when its agents stopped: leashes ended in the last week, newest first, only while none is in force", async () => {
    m.leashesOf.mockResolvedValue([
      leash({ id: "a", revokedAt: "2026-12-15T09:00:00Z" }),
      leash({ id: "b", wallet: "0x00000000000000000000000000000000000000c3", expiry: NOW / 1000 - 3_600 }),
      leash({ id: "c", wallet: "0x00000000000000000000000000000000000000d4", revokedAt: "2026-12-01T09:00:00Z" }),
    ]);
    m.diagnose.mockResolvedValue(dx(0, { input: PK }));
    m.runsOfLeash.mockResolvedValue([]);
    const w = await wholeWallet(ME, dx(1), NOW);
    expect(w.agents).toEqual([]);
    expect(w.ended.map((e) => [e.how, e.wallet])).toEqual([
      ["expired", "0x00000000000000000000000000000000000000c3"],
      ["revoked", PK],
    ]);
    expect(w.ended[1]).toMatchObject({ slug: "yield-1", onThis: false, at: "2026-12-15T09:00:00.000Z" });

    m.leashesOf.mockResolvedValue([leash({ id: "a", revokedAt: "2026-12-15T09:00:00Z" }), leash({ id: "live", wallet: "0x00000000000000000000000000000000000000e5" })]);
    const busy = await wholeWallet(ME, dx(1), NOW);
    expect(busy.agents).toHaveLength(1);
    expect(busy.ended).toEqual([]);
  });

  it("an agent whose turns could not be read has no last turn, not an empty one", async () => {
    m.leashesOf.mockResolvedValue([leash({ wallet: ME, owner: null })]);
    m.runsOfLeash.mockRejectedValue(new Error("db down"));
    const w = await wholeWallet(ME, dx(1), NOW);
    expect(w.agents[0]).toMatchObject({ onThis: true, last: null });
    expect(w.owned).toEqual([]);
  });
});
