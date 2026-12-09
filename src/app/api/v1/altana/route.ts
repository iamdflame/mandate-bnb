/**
 * MANDATE on Altana, as data: every session our agents act through with the
 * KeyStore's answer beside it, what they did through those sessions, the
 * leashes users granted on their own wallets, and the contracts involved.
 *
 *   GET /api/v1/altana
 *
 * Read live, the same as /altana. A field that could not be read is null.
 */

import { CHAIN_ID } from "@/lib/config";
import { gate, ok } from "@/lib/api/respond";
import { altanaReport } from "@/lib/view/altana";

export const runtime = "nodejs";
export const revalidate = 120;
export const maxDuration = 60;

const LIMIT = { capacity: 20, windowMs: 60_000 };

export async function GET(request: Request) {
  const g = gate(request, LIMIT, CHAIN_ID);
  if (!g.allowed) return g.response;
  return ok(await altanaReport(), { chainId: CHAIN_ID }, g.headers);
}
