import { describe, expect, it } from "vitest";
import { activityOf, walletNeedsOf, type LeashIn, type MoveIn } from "@/lib/view/yours";
import { movesIn } from "@/lib/leash/moves";
import { encodeAbiParameters, pad, type Hex } from "viem";

const OWNER = "0x8b66d55395930fc1e2ad2e748fed8ae868f3956d";
const PK = "0x99f1000000000000000000000000000000000001";
const USDT = "0x55d398326f99059ff775485246999027b3197955";
const now = Date.parse("2026-12-15T12:00:00.000Z");
const leash = (o: Partial<LeashIn> = {}): LeashIn => ({ id: `yield-1:${PK}`, wallet: PK, slug: "yield-1", owner: OWNER, dailyUsdt: "0.5", expiry: Math.floor(Date.parse("2026-12-22T12:00:00.000Z") / 1000), grantedAt: "2026-12-15T10:00:00.000Z", revokedAt: null, grantTx: "0x" + "a".repeat(64), revokeTx: null, runs: [], ...o });

describe("the person's record on the desk", () => {
  it("lists a grant and a revoke, each with its own transaction and its real time", () => {
    const rows = activityOf({ leashes: [leash({ revokedAt: "2026-12-15T11:00:00.000Z", revokeTx: "0x" + "b".repeat(64) })], hires: [], now });
    const grant = rows.find((r) => r.tone === "granted")!;
    const revoke = rows.find((r) => r.tone === "revoked")!;
    expect(grant).toMatchObject({ kind: "leash", at: "2026-12-15T10:00:00.000Z", txs: [{ step: "grant", tx: "0x" + "a".repeat(64) }] });
    expect(grant.text).toBe("You let Yield-1 act on your passkey wallet 0x99f1…0001: up to 0.5 USDT a day, until 22 Dec, 12:00 UTC.");
    // The revoke's own time, not the leash's expiry (R1b: "Revoked 22 Dec" for a revoke made on 15 Dec).
    expect(revoke).toMatchObject({ at: "2026-12-15T11:00:00.000Z", txs: [{ step: "revoke", tx: "0x" + "b".repeat(64) }] });
  });

  it("lists money sent to fund a passkey wallet as one row per transaction, its parts together", () => {
    const tx = "0x" + "c".repeat(64);
    const moves: MoveIn[] = [
      { tx, kind: "fund", from: OWNER, to: PK, token: "bnb", amount: "3100000000000000", at: "2026-12-15T09:58:00.000Z" },
      { tx: "0x" + "d".repeat(64), kind: "fund", from: OWNER, to: PK, token: USDT, amount: "5000000000000000000", at: "2026-12-15T09:59:00.000Z" },
    ];
    const rows = activityOf({ leashes: [leash()], hires: [], moves, now }).filter((r) => r.kind === "move");
    expect(rows.map((r) => r.text)).toEqual(["You sent 5 USDT to your passkey wallet 0x99f1…0001 for Yield-1 to work with.", "You sent 0.0031 BNB to your passkey wallet 0x99f1…0001 for Yield-1 to work with."]);
    expect(rows[1]!.txs).toEqual([{ step: "fund", tx }]);
  });
});

describe("what a passkey wallet needs", () => {
  it("warns when the relay's BNB runs out under a live leash", () => {
    const n = walletNeedsOf([leash()], [{ address: PK, bnb: 0.0007, usd: 5 }], now);
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ id: `gas.${PK}`, tone: "warn", title: "Yield-1 runs out of BNB for the relay in about 1 day", action: { label: "Add BNB", href: "/leash?agent=yield-1" } });
  });

  it("says when it cannot pay for its next turn", () => {
    expect(walletNeedsOf([leash()], [{ address: PK, bnb: 0.0001, usd: 5 }], now)[0]).toMatchObject({ tone: "danger", title: "Yield-1 cannot pay for its next turn" });
  });

  it("says money is left in a wallet no agent works on any more", () => {
    const n = walletNeedsOf([leash({ revokedAt: "2026-12-15T11:00:00.000Z" })], [{ address: PK, bnb: 0.0007, usd: 5.12 }], now);
    expect(n).toEqual([expect.objectContaining({ id: `left.${PK}`, title: "$5.12 is left in your passkey wallet 0x99f1…0001", action: { label: "Withdraw it", href: "/leash?agent=yield-1" } })]);
    // What it can take back, when known, is what it names.
    expect(walletNeedsOf([leash({ revokedAt: "2026-12-15T11:00:00.000Z" })], [{ address: PK, bnb: 0.0007, usd: 5.12, backUsd: 4.99 }], now)[0]!.title).toBe("$4.99 is left in your passkey wallet 0x99f1…0001");
  });

  it("does not ask to withdraw the BNB a withdrawal leaves behind to pay its relay", () => {
    expect(walletNeedsOf([leash({ revokedAt: "2026-12-15T11:00:00.000Z" })], [{ address: PK, bnb: 0.0003, usd: 0.13, backUsd: 0 }], now)).toEqual([]);
  });

  it("says nothing about a wallet whose balance was not read", () => {
    expect(walletNeedsOf([leash()], [{ address: PK, bnb: null, usd: null }], now)).toEqual([]);
  });
});

describe("what a transaction moved, as its receipt shows it", () => {
  const transfer = (from: string, to: string, value: bigint, token = USDT, logIndex = 3) => ({
    address: token,
    topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", pad(from as Hex), pad(to as Hex)] as Hex[],
    data: encodeAbiParameters([{ type: "uint256" }], [value]),
    logIndex,
  });

  it("keeps a BNB send and a token transfer into the passkey wallet", () => {
    const at = "2026-12-15T09:58:00.000Z";
    expect(movesIn(PK, "fund", { hash: "0x" + "e".repeat(64), from: OWNER, to: PK, value: 10n }, [], at)).toEqual([{ tx: "0x" + "e".repeat(64), idx: -1, kind: "fund", from: OWNER, to: PK, token: "bnb", amount: "10", at }]);
    const t = movesIn(PK, "fund", { hash: "0x" + "f".repeat(64), from: OWNER, to: USDT, value: 0n }, [transfer(OWNER, PK, 5n)], at);
    expect(t).toEqual([{ tx: "0x" + "f".repeat(64), idx: 3, kind: "fund", from: OWNER, to: PK, token: USDT, amount: "5", at }]);
  });

  it("keeps only what left the passkey wallet on a withdrawal, and nothing that did not touch it", () => {
    const at = "2026-12-15T11:30:00.000Z";
    const got = movesIn(PK, "withdraw", { hash: "0x" + "1".repeat(64), from: "0x0000000000000000000000000000000000000abc", to: PK, value: 0n }, [transfer(PK, OWNER, 7n), transfer(OWNER, "0x0000000000000000000000000000000000000def", 9n, USDT, 4)], at);
    // BNB sent straight out of the passkey wallet is a withdrawal too; BNB sent to it on a withdrawal is not.
    expect(movesIn(PK, "withdraw", { hash: "0x" + "2".repeat(64), from: PK, to: OWNER, value: 3n }, [], at)).toEqual([{ tx: "0x" + "2".repeat(64), idx: -1, kind: "withdraw", from: PK, to: OWNER, token: "bnb", amount: "3", at }]);
    expect(movesIn(PK, "withdraw", { hash: "0x" + "3".repeat(64), from: OWNER, to: PK, value: 3n }, [], at)).toEqual([]);
    expect(got.map((m) => [m.from, m.to, m.amount])).toEqual([[PK, OWNER, "7"]]);
  });
});
