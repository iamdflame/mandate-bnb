/**
 * Leashes users granted, and what our agents did under them.
 *
 * A leash is recorded only after the chain shows it: the session key our
 * agent holds is valid in the KeyStore for that wallet, with the expiry the
 * user chose. A revoke is recorded only once the chain shows the key invalid.
 */

import { formatUnits, parseAbi, type Address } from "viem";
import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";
import { KEYSTORE, readKey } from "@/lib/chain/keystore";
import { marketClient } from "@/lib/chain/market";
import type { Hex } from "viem";
import { sessionPublicFor } from "./keys";
import { USDT } from "@/lib/chain/leash";
import { VUSDT } from "@/lib/chain/house";
import type { LeashSlug } from "./policy";

export interface UserLeash {
  id: string;
  wallet: string;
  slug: LeashSlug;
  owner: string | null;
  keyId: string;
  publicKey: string;
  dailyUsdt: string;
  expiry: number;
  grantedAt: string;
  revokedAt: string | null;
  revokeTx: string | null;
  /** The grant's transaction, when the wallet sent it and the chain shows it touched the KeyStore. */
  grantTx: string | null;
  /** The USDT the wallet had approved Venus to take when the grant was recorded, read from the chain: the leash's cap. Null when not read. */
  budgetUsdt: string | null;
}

export interface LeashRun {
  at: string;
  outcome: string;
  reason: string;
  readings: Record<string, unknown>;
  txs: { step: string; tx: string }[];
}

type Row = {
  id: string;
  wallet: string;
  slug: string;
  owner: string | null;
  key_id: string;
  public_key: string;
  daily_usdt: string;
  expiry: string | number;
  granted_at: Date | string;
  revoked_at: Date | string | null;
  revoke_tx: string | null;
  grant_tx?: string | null;
  budget_usdt?: string | null;
};
// The driver can hand back a timestamp as Postgres prints it ("2026-09-25 16:46:09+00"): always ISO out.
const iso = (d: Date | string) => new Date(d).toISOString();
const toLeash = (r: Row): UserLeash => ({
  id: r.id,
  wallet: r.wallet,
  slug: r.slug as LeashSlug,
  owner: r.owner,
  keyId: r.key_id,
  publicKey: r.public_key,
  dailyUsdt: r.daily_usdt,
  expiry: Number(r.expiry),
  grantedAt: iso(r.granted_at),
  revokedAt: r.revoked_at ? iso(r.revoked_at) : null,
  revokeTx: r.revoke_tx,
  grantTx: r.grant_tx ?? null,
  budgetUsdt: r.budget_usdt ?? null,
});

const ALLOWANCE = parseAbi(["function allowance(address owner, address spender) view returns (uint256)"]);
/** What the wallet has approved Venus to take, in USDT, as the chain shows it now; null when the read fails. */
async function approvedUsdt(wallet: Address): Promise<string | null> {
  const a = (await marketClient.readContract({ address: USDT, abi: ALLOWANCE, functionName: "allowance", args: [wallet, VUSDT] }).catch(() => null)) as bigint | null;
  return a === null ? null : formatUnits(a, 18);
}

export const leashId = (wallet: string, slug: string) => `${slug}:${wallet.toLowerCase()}`;

/** Whether a transaction landed and touched the KeyStore: what a grant's hash must show before it is kept. */
async function grantLanded(tx: Hex): Promise<boolean> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) return false;
  const r = await marketClient.getTransactionReceipt({ hash: tx });
  return r.status === "success" && r.logs.some((l) => l.address.toLowerCase() === KEYSTORE.toLowerCase());
}

/** A leash with the first thing its agent did through it: the transaction, and when. */
export type LeashWithAct = UserLeash & { firstActTx: string | null; firstActAt: string | null };

/** The latest leashes on users' own wallets, newest first, each with its agent's first action, for the public record (/altana, home). */
export async function recentLeashes(limit = 8): Promise<LeashWithAct[] | null> {
  if (!pg) return null;
  await ensureTables();
  const rows = (await pg`
    select l.*,
      (select r.txs->0->>'tx' from leash_runs r where r.leash_id = l.id and jsonb_array_length(r.txs) > 0 order by r.at asc limit 1) as first_tx,
      (select r.at from leash_runs r where r.leash_id = l.id and jsonb_array_length(r.txs) > 0 order by r.at asc limit 1) as first_at
    from user_leashes l order by l.granted_at desc limit ${limit}
  `) as (Row & { first_tx: string | null; first_at: Date | string | null })[];
  return rows.map((r) => ({ ...toLeash(r), firstActTx: r.first_tx, firstActAt: r.first_at ? iso(r.first_at) : null }));
}

/** Records a leash once the KeyStore shows our agent's key valid on the wallet. */
export async function recordLeash(opts: { wallet: Address; slug: LeashSlug; owner: Address | null; dailyUsdt: number; grantTx?: Hex | null }): Promise<{ leash: UserLeash } | { refused: string; status: number }> {
  if (!pg) return { refused: "This deployment keeps no database.", status: 503 };
  const pub = sessionPublicFor(opts.wallet, opts.slug);
  if (!pub) return { refused: "This deployment holds no leash key.", status: 503 };
  const entry = await readKey(opts.wallet, pub.keyId).catch(() => null);
  if (!entry) return { refused: "The KeyStore could not be read just now.", status: 503 };
  if (!entry.valid || !entry.expiry) return { refused: "The chain does not show this leash yet. Grant it first, then try again once it confirms.", status: 409 };
  await ensureTables();
  const id = leashId(opts.wallet, opts.slug);
  // A hash the browser sends is kept only when the chain shows a transaction that landed and touched the KeyStore.
  const [grantTx, budget] = await Promise.all([
    opts.grantTx ? grantLanded(opts.grantTx).then((ok) => (ok ? opts.grantTx!.toLowerCase() : null), () => null) : Promise.resolve(null),
    // The cap, from the chain: what the wallet approved Venus to take, read as the grant is recorded (before the agent's first supply spends from it).
    approvedUsdt(opts.wallet),
  ]);
  await pg`
    insert into user_leashes (id, wallet, slug, owner, key_id, public_key, daily_usdt, expiry, grant_tx, budget_usdt)
    values (${id}, ${opts.wallet.toLowerCase()}, ${opts.slug}, ${opts.owner?.toLowerCase() ?? null}, ${pub.keyId}, ${pub.publicKey}, ${String(opts.dailyUsdt)}, ${entry.expiry}, ${grantTx}, ${budget})
    on conflict (id) do update set expiry = excluded.expiry, daily_usdt = excluded.daily_usdt, owner = coalesce(excluded.owner, user_leashes.owner),
      granted_at = now(), revoked_at = null, revoke_tx = null, grant_tx = excluded.grant_tx, budget_usdt = excluded.budget_usdt
  `;
  return { leash: (await leashById(id))! };
}

/** Marks a leash revoked, once the KeyStore agrees the key is no longer valid. */
export async function recordRevoke(wallet: Address, slug: LeashSlug, tx: string | null): Promise<{ leash: UserLeash } | { refused: string; status: number }> {
  if (!pg) return { refused: "This deployment keeps no database.", status: 503 };
  const pub = sessionPublicFor(wallet, slug);
  if (!pub) return { refused: "This deployment holds no leash key.", status: 503 };
  const entry = await readKey(wallet, pub.keyId).catch(() => null);
  if (!entry) return { refused: "The KeyStore could not be read just now.", status: 503 };
  if (entry.valid) return { refused: "The chain still shows this leash as valid.", status: 409 };
  await ensureTables();
  const id = leashId(wallet, slug);
  await pg`update user_leashes set revoked_at = coalesce(revoked_at, now()), revoke_tx = coalesce(revoke_tx, ${tx}) where id = ${id}`;
  const leash = await leashById(id);
  return leash ? { leash } : { refused: "No leash on record for that wallet.", status: 404 };
}

export async function leashById(id: string): Promise<UserLeash | null> {
  if (!pg) return null;
  await ensureTables();
  const [r] = (await pg`select * from user_leashes where id = ${id}`) as Row[];
  return r ? toLeash(r) : null;
}

/** Leashes on a wallet, or granted from an owner's main wallet. */
export async function leashesOf(address: string): Promise<UserLeash[]> {
  if (!pg) return [];
  await ensureTables();
  const a = address.toLowerCase();
  const rows = (await pg`select * from user_leashes where wallet = ${a} or owner = ${a} order by granted_at desc`) as Row[];
  return rows.map(toLeash);
}

export async function activeLeashes(): Promise<UserLeash[]> {
  if (!pg) return [];
  await ensureTables();
  const now = Math.floor(Date.now() / 1000);
  const rows = (await pg`select * from user_leashes where revoked_at is null and expiry > ${now} order by granted_at asc limit 200`) as Row[];
  return rows.map(toLeash);
}

export async function recordLeashRun(leashId: string, run: Omit<LeashRun, "at">): Promise<void> {
  if (!pg) return;
  await ensureTables();
  await pg`
    insert into leash_runs (leash_id, outcome, reason, readings, txs)
    values (${leashId}, ${run.outcome}, ${run.reason}, ${JSON.stringify(run.readings)}::jsonb, ${JSON.stringify(run.txs)}::jsonb)
  `;
}

export async function runsOfLeash(leashId: string, limit = 20): Promise<LeashRun[]> {
  if (!pg) return [];
  await ensureTables();
  const rows = (await pg`select at, outcome, reason, readings, txs from leash_runs where leash_id = ${leashId} order by at desc limit ${limit}`) as {
    at: Date | string;
    outcome: string;
    reason: string;
    readings: Record<string, unknown>;
    txs: { step: string; tx: string }[];
  }[];
  return rows.map((r) => ({ ...r, at: iso(r.at) }));
}

/** What its live turns moved in the last day, for the daily cap. */
export async function movedTodayOn(leashId: string): Promise<LeashRun[]> {
  if (!pg) return [];
  await ensureTables();
  const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const rows = (await pg`select at, outcome, reason, readings, txs from leash_runs where leash_id = ${leashId} and outcome = 'acted' and at > ${since}`) as {
    at: Date | string;
    outcome: string;
    reason: string;
    readings: Record<string, unknown>;
    txs: { step: string; tx: string }[];
  }[];
  return rows.map((r) => ({ ...r, at: iso(r.at) }));
}

/** Leashes users granted on their own wallets, counted: ours (a team wallet granted it) counted apart. */
export interface LeashTotals {
  granted: number;
  live: number;
  revoked: number;
  ours: number;
  /** Turns on a leashed wallet that sent a transaction, and how many transactions. */
  acted: number;
  txs: number;
  lastActed: string | null;
}

/** Null when the database cannot be read, which is never shown as zero. */
export async function leashTotals(isOurs: (wallet: string) => boolean): Promise<LeashTotals | null> {
  if (!pg) return null;
  await ensureTables();
  const now = Math.floor(Date.now() / 1000);
  const rows = (await pg`select wallet, owner, expiry, revoked_at from user_leashes`) as { wallet: string; owner: string | null; expiry: string | number; revoked_at: Date | string | null }[];
  const [runs] = (await pg`
    select count(*) filter (where jsonb_array_length(txs) > 0)::int as acted,
      coalesce(sum(jsonb_array_length(txs)), 0)::int as txs,
      max(at) filter (where jsonb_array_length(txs) > 0) as last_acted
    from leash_runs
  `) as { acted: number; txs: number; last_acted: Date | string | null }[];
  return {
    granted: rows.length,
    live: rows.filter((r) => !r.revoked_at && Number(r.expiry) > now).length,
    revoked: rows.filter((r) => r.revoked_at).length,
    ours: rows.filter((r) => isOurs(r.wallet) || (r.owner !== null && isOurs(r.owner))).length,
    acted: runs?.acted ?? 0,
    txs: runs?.txs ?? 0,
    lastActed: runs?.last_acted ? new Date(runs.last_acted).toISOString() : null,
  };
}
