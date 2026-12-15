/**
 * Money the person moved between their own wallet and a passkey wallet an
 * agent works on: the BNB and USDT they sent to fund it, and what they took
 * back out. The desk's activity lists them beside the grants and revokes, so
 * every transaction the leash asked them to sign is on their record.
 *
 * A move is kept only as the chain shows it: the transaction's own value
 * (a BNB send from a wallet) or a token Transfer log in its receipt, touching
 * the passkey wallet named. BNB a smart wallet sends on (a withdrawal) leaves
 * no log, so it is not recorded; the transaction is, with its token part.
 */

import { decodeEventLog, parseAbi, type Address, type Hex } from "viem";
import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";
import { marketClient } from "@/lib/chain/market";

export type MoveKind = "fund" | "withdraw";

export interface Move {
  tx: string;
  kind: MoveKind;
  from: string;
  to: string;
  /** The token's address, lowercase, or "bnb". */
  token: string;
  /** Raw units. */
  amount: string;
  at: string;
}

const TRANSFER = parseAbi(["event Transfer(address indexed from, address indexed to, uint256 value)"]);

type Row = { tx: string; idx: number; kind: string; from_addr: string; to_addr: string; token: string; amount: string; at: Date | string };
const toMove = (r: Row): Move => ({ tx: r.tx, kind: r.kind as MoveKind, from: r.from_addr, to: r.to_addr, token: r.token, amount: r.amount, at: new Date(r.at).toISOString() });

/** What one transaction moved to or from a wallet, as its receipt shows it. Pure over the receipt and the transaction; exported for tests. */
export function movesIn(
  wallet: string,
  kind: MoveKind,
  tx: { hash: string; from: string; to: string | null; value: bigint },
  logs: { address: string; topics: readonly Hex[]; data: Hex; logIndex: number | null }[],
  at: string,
): (Move & { idx: number })[] {
  const w = wallet.toLowerCase();
  const out: (Move & { idx: number })[] = [];
  // A plain BNB send from the person's wallet to the passkey wallet, or straight out of it.
  if (kind === "fund" && tx.value > 0n && tx.to?.toLowerCase() === w) {
    out.push({ tx: tx.hash.toLowerCase(), idx: -1, kind, from: tx.from.toLowerCase(), to: w, token: "bnb", amount: tx.value.toString(), at });
  }
  if (kind === "withdraw" && tx.value > 0n && tx.from.toLowerCase() === w && tx.to) {
    out.push({ tx: tx.hash.toLowerCase(), idx: -1, kind, from: w, to: tx.to.toLowerCase(), token: "bnb", amount: tx.value.toString(), at });
  }
  for (const l of logs) {
    let ev: { from: Address; to: Address; value: bigint };
    try {
      const d = decodeEventLog({ abi: TRANSFER, data: l.data, topics: l.topics as [Hex, ...Hex[]] });
      ev = d.args as typeof ev;
    } catch {
      continue;
    }
    const from = ev.from.toLowerCase();
    const to = ev.to.toLowerCase();
    // Funding lands in the passkey wallet; a withdrawal leaves it. Anything else in the receipt is not this move.
    if (kind === "fund" ? to !== w : from !== w) continue;
    if (ev.value === 0n) continue;
    out.push({ tx: tx.hash.toLowerCase(), idx: l.logIndex ?? out.length, kind, from, to, token: l.address.toLowerCase(), amount: ev.value.toString(), at });
  }
  return out;
}

/**
 * BNB a passkey wallet sends from inside a relayed batch moves as an internal
 * call, with no log and no value on the transaction, so the receipt cannot show
 * it. It is kept only when the balances say so across that transaction's block:
 * the passkey wallet fell by at least the amount and the receiver rose by at
 * least the amount. Otherwise it is left out, never guessed.
 */
async function nativeOut(wallet: Address, to: Address, amount: bigint, block: bigint): Promise<boolean> {
  if (amount <= 0n || block === 0n) return false;
  const at = (address: Address, blockNumber: bigint) => marketClient.getBalance({ address, blockNumber });
  const got = await Promise.all([at(wallet, block - 1n), at(wallet, block), at(to, block - 1n), at(to, block)]).catch(() => null);
  if (!got) return false;
  const [w0, w1, t0, t1] = got;
  return w0 - w1 >= amount && t1 - t0 >= amount;
}

/** Records what a landed transaction moved to or from the passkey wallet. Refuses one that failed, or moved nothing there. */
export async function recordMove(hash: Hex, wallet: Address, kind: MoveKind, native?: { to: Address; amount: bigint } | null): Promise<{ moves: Move[] } | { refused: string; status: number }> {
  if (!pg) return { refused: "No record is kept on this deployment.", status: 503 };
  const [receipt, tx] = await Promise.all([marketClient.getTransactionReceipt({ hash }), marketClient.getTransaction({ hash })]).catch(() => [null, null] as const);
  if (!receipt || !tx) return { refused: "That transaction could not be read on chain yet.", status: 409 };
  if (receipt.status !== "success") return { refused: "That transaction failed on chain, so nothing moved.", status: 409 };
  const block = await marketClient.getBlock({ blockNumber: receipt.blockNumber }).catch(() => null);
  const at = block ? new Date(Number(block.timestamp) * 1000).toISOString() : new Date().toISOString();
  const found = movesIn(wallet, kind, { hash, from: tx.from, to: tx.to ?? null, value: tx.value }, receipt.logs, at);
  if (kind === "withdraw" && native && !found.some((m) => m.token === "bnb") && (await nativeOut(wallet, native.to, native.amount, receipt.blockNumber))) {
    found.push({ tx: hash.toLowerCase(), idx: -1, kind, from: wallet.toLowerCase(), to: native.to.toLowerCase(), token: "bnb", amount: native.amount.toString(), at });
  }
  if (!found.length) return { refused: "That transaction moved nothing to or from that wallet.", status: 409 };
  await ensureTables();
  for (const m of found) {
    await pg`
      insert into user_moves (tx, idx, kind, from_addr, to_addr, token, amount, at)
      values (${m.tx}, ${m.idx}, ${m.kind}, ${m.from}, ${m.to}, ${m.token}, ${m.amount}, ${m.at})
      on conflict (tx, idx) do nothing
    `;
  }
  return { moves: found.map(({ idx: _i, ...m }) => m) };
}

/** Moves a wallet made or received, newest first. Empty when there is no database; throws when the read fails, so it is never shown as "none". */
export async function movesOf(address: string, limit = 50): Promise<Move[]> {
  if (!pg) return [];
  await ensureTables();
  const a = address.toLowerCase();
  const rows = (await pg`select * from user_moves where from_addr = ${a} or to_addr = ${a} order by at desc limit ${limit}`) as Row[];
  return rows.map(toMove);
}
