/**
 * Recording money moved for a leash: the person's sends that fund a passkey
 * wallet, and what they withdraw from it.
 *
 *   POST /api/leash/moves   {"tx": "0x…", "wallet": "0x…passkey wallet", "kind": "fund" | "withdraw", "native"?: {"to": "0x…", "wei": "…"}}
 *
 * "native" names BNB a withdrawal sent from inside the wallet's batch, which
 * leaves no log: it is kept only if the balances across that block bear it out.
 *
 * Kept only as the chain shows it (lib/leash/moves). The leash page sends it
 * after each transaction lands; the desk reads it with the leashes.
 */

import { isAddress, type Address, type Hex } from "viem";
import { CHAIN_ID } from "@/lib/config";
import { fail, gate, ok } from "@/lib/api/respond";
import { recordMove } from "@/lib/leash/moves";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const g = gate(request, { capacity: 30, windowMs: 60_000 }, CHAIN_ID);
  if (!g.allowed) return g.response;
  let b: { tx?: unknown; wallet?: unknown; kind?: unknown; native?: { to?: unknown; wei?: unknown } };
  try {
    b = (await request.json()) as typeof b;
  } catch {
    return fail(400, "Send JSON naming the transaction, the wallet and the kind.", CHAIN_ID, g.headers);
  }
  const tx = typeof b.tx === "string" && /^0x[0-9a-fA-F]{64}$/.test(b.tx) ? (b.tx as Hex) : null;
  const wallet = String(b.wallet ?? "");
  const kind = b.kind === "fund" || b.kind === "withdraw" ? b.kind : null;
  if (!tx) return fail(400, "tx must be a transaction hash.", CHAIN_ID, g.headers);
  if (!isAddress(wallet)) return fail(400, "wallet must be a 0x address.", CHAIN_ID, g.headers);
  if (!kind) return fail(400, "kind is fund or withdraw.", CHAIN_ID, g.headers);
  const n = b.native && typeof b.native === "object" && isAddress(String(b.native.to ?? "")) && /^\d{1,30}$/.test(String(b.native.wei ?? "")) ? { to: String(b.native.to) as Address, amount: BigInt(String(b.native.wei)) } : null;
  const r = await recordMove(tx, wallet as Address, kind, kind === "withdraw" ? n : null);
  if ("refused" in r) return fail(r.status, r.refused, CHAIN_ID, g.headers);
  return ok(r, { chainId: CHAIN_ID }, g.headers);
}
