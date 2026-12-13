import { describe, expect, it } from "vitest";
import { LOOKBACK, toEvent, toSend, walletsOf, type WalletRunRow } from "../live/wallets";

const row = (id: number, o: Partial<WalletRunRow> = {}): WalletRunRow => ({
  id: String(id),
  leash_id: "guard-1:0xaaaa000000000000000000000000000000000001",
  wallet: "0xAAAA000000000000000000000000000000000001",
  owner: null,
  slug: "guard-1",
  at: new Date("2026-12-13T08:00:00Z"),
  outcome: "nothing",
  reason: "Health factor 1.42 is above its 1.30 trigger, so there is nothing to do.",
  readings: null,
  txs: null,
  ...o,
});

describe("a wallet's live turns (13 Dec)", () => {
  it("reads a row as an event for the wallet it acts on and the main wallet that granted it, lowercase", () => {
    const e = toEvent(row(7, { owner: "0xBBBB000000000000000000000000000000000002" }));
    expect(e).toMatchObject({ id: 7, wallet: "0xaaaa000000000000000000000000000000000001", owner: "0xbbbb000000000000000000000000000000000002", run: { at: "2026-12-13T08:00:00.000Z", readings: {}, txs: [] } });
    expect(walletsOf(e)).toEqual(["0xaaaa000000000000000000000000000000000001", "0xbbbb000000000000000000000000000000000002"]);
    // A leash granted by the wallet itself is one wallet, not two.
    expect(walletsOf(toEvent(row(8, { owner: "0xaaaa000000000000000000000000000000000001" })))).toHaveLength(1);
  });

  it("sends each turn once, oldest first, and never the history before it began watching", () => {
    const rows = [row(105), row(101), row(103)].map(toEvent);
    expect(toSend(rows, 100, new Set()).map((e) => e.id)).toEqual([101, 103, 105]);
    expect(toSend(rows, 101, new Set([103])).map((e) => e.id)).toEqual([105]);
  });

  it("still sends a turn whose insert committed after a higher id was seen, inside the look-back", () => {
    // 110 was sent; 104 committed late and is read again by the look-back window.
    const late = [row(104), row(110)].map(toEvent);
    expect(LOOKBACK).toBeGreaterThanOrEqual(10);
    expect(toSend(late, 100, new Set([110])).map((e) => e.id)).toEqual([104]);
  });
});

describe("the wallet hub, driven through a stand-in table", () => {
  const W1 = "0x1111111111111111111111111111111111111111";
  const W2 = "0x2222222222222222222222222222222222222222";
  const W3 = "0x3333333333333333333333333333333333333333";
  const at = (id: number, wallet: string, owner: string | null = null): WalletRunRow => row(id, { leash_id: `guard-1:${wallet}`, wallet, owner });

  it("sends new turns to the wallets they are for, resumes a reconnect exactly, lands a late commit, and stops", async () => {
    const live = await import("../live/wallets");
    live.resetWalletLive();
    const table: WalletRunRow[] = [at(100, W1)];
    live.store.newest = async () => Math.max(...table.map((r) => Number(r.id)));
    live.store.since = async (from) => table.filter((r) => Number(r.id) > from).sort((a, b) => Number(a.id) - Number(b.id));
    live.store.missedFor = async (w, after) => table.filter((r) => Number(r.id) > after && (r.wallet.toLowerCase() === w || r.owner?.toLowerCase() === w));

    const got1: number[] = [];
    const one = await live.watchWallet(W1, null, (e) => got1.push(e.id));
    expect(one).toMatchObject({ ready: true, cursor: 100, missed: [] });

    // A turn for W1, one for W2 (nobody watches it), and one on W3's leash that W1 granted.
    table.push(at(101, W1), at(102, W2), at(103, W3, W1));
    await live.pollNow();
    expect(got1).toEqual([101, 103]);

    // W2 connects after missing 102: it is sent from the table, once.
    const got2: number[] = [];
    const two = await live.watchWallet(W2, 100, (e) => got2.push(e.id));
    expect(two.missed.map((e) => e.id)).toEqual([102]);

    // 105 commits, then 104, whose insert began first, commits late: both land, once each.
    table.push(at(105, W1));
    await live.pollNow();
    table.push(at(104, W1));
    await live.pollNow();
    await live.pollNow();
    expect(got1).toEqual([101, 103, 105, 104]);

    one.stop();
    table.push(at(106, W1), at(107, W2));
    await live.pollNow();
    expect(got1).toEqual([101, 103, 105, 104]);
    expect(got2).toEqual([107]);
    two.stop();
    live.resetWalletLive();
  });

  it("says it is not ready when the table cannot be read, and sends nothing", async () => {
    const live = await import("../live/wallets");
    live.resetWalletLive();
    live.store.newest = async () => null;
    const got: number[] = [];
    const w = await live.watchWallet(W1, 5, (e) => got.push(e.id));
    expect(w).toMatchObject({ ready: false, missed: [], cursor: null });
    await live.pollNow();
    expect(got).toEqual([]);
    w.stop();
    live.resetWalletLive();
  });
});
