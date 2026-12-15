/**
 * The wallet check (GET /api/v1/diagnose/{address}) as the app reads it, and
 * the person's wallets read as one.
 *
 * A person's money can sit in more than one wallet: the one they connect, and
 * the passkey wallet an agent on their leash works on (POST /api/leash names
 * it, with them as its owner). The desk read only the first, so Yield-1's
 * supply on the second was missing from the account (14 Dec). `mergeChecks`
 * adds them up the way each part is read: a sum where every wallet answered,
 * and a hole where one did not. Pure, for tests.
 */

import type { LeashIn } from "@/lib/view/yours";

export type CheckRead<T> = { state: "loading" } | { state: "ok"; data: T; at: string } | { state: "unread"; why: string };

export interface VenusMarketIn {
  symbol: string;
  collateralUsd: number;
  borrowUsd: number;
  collateralFactor: number;
  liquidationThreshold?: number;
}

export interface VenusSupplyIn {
  vToken: string;
  symbol: string;
  suppliedUsd: number;
}

export interface VenusIn {
  healthFactor?: number | null;
  collateralUsd?: number;
  borrowUsd?: number;
  /** Supplied to markets not entered as collateral; absent when not read (the check then names "Venus supply" as unread). */
  suppliedUsd?: number;
  supplies?: VenusSupplyIn[];
  liquidityUsd?: number;
  shortfallUsd?: number;
  markets?: VenusMarketIn[];
  active?: boolean;
}

export interface PositionIn {
  tokenId: string;
  symbol0: string | null;
  symbol1: string | null;
  fee: number;
  tickLower: number;
  tickUpper: number;
  tick: number | null;
  inRange: boolean | null;
  ticksOut: number;
  closed: boolean;
  liquidity?: string;
  decimals0?: number | null;
  decimals1?: number | null;
}

export interface Holding {
  symbol: string;
  amount: number;
  usd: number;
}

/** One of the person's wallets in a combined check, and how its read went. */
export interface CheckWallet {
  address: string;
  /** "Your wallet", "Passkey wallet". */
  label: string;
  /** The agents on a leash that work on it, by name. */
  who: string[];
  state: "ok" | "loading" | "unread";
  why?: string;
}

export interface WalletCheck {
  blockNumber: string | null;
  venus: VenusIn | null;
  positions: PositionIn[];
  idle: { holdings: Holding[]; totalUsd: number; bnbUsd: number } | null;
  unread: string[];
  /** Present when more than one wallet is read as one: each wallet, in order, the person's own first. */
  wallets?: CheckWallet[];
}

/** An extra wallet of the person's to read with their own. */
export interface OwnedWallet {
  address: string;
  label: string;
  who: string[];
}

/**
 * The wallets the person owns besides the one they came with: each leash's
 * wallet that they granted from their own (its owner) and that is not that
 * wallet. Revoked leashes count, because the money in a passkey wallet stays
 * theirs; only a leash in force names its agent as working there (15 Dec: a
 * revoked Yield-1 still "works here"). Lowercase, each once, in the order the
 * leashes came.
 */
export function ownedWallets(leashes: LeashIn[], address: string, names: Record<string, string> = {}, now = Date.now()): OwnedWallet[] {
  const me = address.toLowerCase();
  const by = new Map<string, string[]>();
  for (const l of leashes) {
    const w = l.wallet?.toLowerCase();
    if (!w || w === me || l.owner?.toLowerCase() !== me) continue;
    const who = by.get(w) ?? [];
    const name = l.agent ?? names[l.slug] ?? l.slug;
    if (!l.revokedAt && l.expiry * 1000 > now && !who.includes(name)) who.push(name);
    by.set(w, who);
  }
  const list = [...by.entries()];
  return list.map(([w, who]) => ({ address: w, label: list.length > 1 ? `Passkey wallet ${w.slice(0, 6)}…${w.slice(-4)}` : "Passkey wallet", who }));
}

/** A sum over every part, or undefined when any part did not say. */
function sumAll(xs: (number | undefined)[]): number | undefined {
  return xs.every((x) => typeof x === "number") ? (xs as number[]).reduce((s, x) => s + x, 0) : undefined;
}

function mergeVenus(vs: (VenusIn | null)[]): VenusIn | null {
  const read = vs.filter((v): v is VenusIn => v !== null);
  if (!read.length) return null;
  if (read.length === 1) return read[0]!;
  const borrowUsd = sumAll(read.map((v) => v.borrowUsd));
  const borrowers = read.filter((v) => (v.borrowUsd ?? 0) > 0);
  // The loan closest to liquidation is the one to watch; one borrower whose factor was not read leaves it unknown.
  const healthFactor = borrowers.length
    ? borrowers.every((v) => typeof v.healthFactor === "number")
      ? Math.min(...borrowers.map((v) => v.healthFactor as number))
      : undefined
    : borrowUsd !== undefined
      ? null
      : undefined;
  const suppliedUsd = sumAll(read.map((v) => v.suppliedUsd));
  const out: VenusIn = {
    collateralUsd: sumAll(read.map((v) => v.collateralUsd)),
    borrowUsd,
    healthFactor,
    liquidityUsd: sumAll(read.map((v) => v.liquidityUsd)),
    shortfallUsd: sumAll(read.map((v) => v.shortfallUsd)),
    markets: read.flatMap((v) => v.markets ?? []),
    active: read.some((v) => v.active),
    ...(suppliedUsd !== undefined ? { suppliedUsd, supplies: read.flatMap((v) => v.supplies ?? []) } : {}),
  };
  // Undefined is "not read": leave the key out rather than carry an undefined value.
  for (const k of Object.keys(out) as (keyof VenusIn)[]) if (out[k] === undefined) delete out[k];
  return out;
}

function mergeIdle(xs: WalletCheck["idle"][]): WalletCheck["idle"] {
  // One wallet's cash not read leaves the total not read: a sum with a hole would look like all of it.
  if (xs.some((x) => x === null)) return null;
  const all = xs as NonNullable<WalletCheck["idle"]>[];
  const by = new Map<string, Holding>();
  for (const h of all.flatMap((x) => x.holdings)) {
    const was = by.get(h.symbol);
    by.set(h.symbol, was ? { symbol: h.symbol, amount: was.amount + h.amount, usd: was.usd + h.usd } : { ...h });
  }
  return { holdings: [...by.values()], totalUsd: all.reduce((s, x) => s + x.totalUsd, 0), bnbUsd: all.find((x) => x.bnbUsd > 0)?.bnbUsd ?? 0 };
}

/**
 * The person's own check and their other wallets' as one reading. Their own
 * wallet decides the state (still coming, or not read); another wallet still
 * coming or not read is named in `wallets` and in `unread`, so every total
 * that would need it is a hole until it answers.
 */
export function mergeChecks(main: CheckRead<WalletCheck>, mainLabel: string, others: (OwnedWallet & { read: CheckRead<WalletCheck> })[], mainAddress: string): CheckRead<WalletCheck> {
  if (main.state !== "ok" || !others.length) return main;
  const ok = others.filter((o): o is OwnedWallet & { read: { state: "ok"; data: WalletCheck; at: string } } => o.read.state === "ok");
  const parts = [main.data, ...ok.map((o) => o.read.data)];
  const blocks = parts.map((p) => p.blockNumber).filter((b): b is string => b !== null);
  const unread = [
    ...main.data.unread,
    ...ok.flatMap((o) => o.read.data.unread.map((u) => `${u} (${o.label.toLowerCase()})`)),
    ...others.filter((o) => o.read.state !== "ok").map((o) => `${o.label.toLowerCase()}${o.read.state === "loading" ? ", still reading" : ""}`),
  ];
  // The oldest of the times read, so "read N minutes ago" is never fresher than its stalest part.
  const at = [main.at, ...ok.map((o) => o.read.at)].sort()[0]!;
  return {
    state: "ok",
    at,
    data: {
      blockNumber: blocks.length ? blocks.reduce((a, b) => (BigInt(b) > BigInt(a) ? b : a)) : null,
      venus: mergeVenus(parts.map((p) => p.venus)),
      positions: parts.flatMap((p) => p.positions),
      idle: mergeIdle(parts.map((p) => p.idle)),
      unread,
      wallets: [
        { address: mainAddress.toLowerCase(), label: mainLabel, who: [], state: "ok" },
        ...others.map((o) => ({ address: o.address, label: o.label, who: o.who, state: o.read.state, ...(o.read.state === "unread" ? { why: o.read.why } : {}) })),
      ],
    },
  };
}
