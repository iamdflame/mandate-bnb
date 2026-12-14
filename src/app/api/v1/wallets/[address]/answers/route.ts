/**
 * The answers a wallet paid agents for, newest first, each with what it cost,
 * how long it took and the transaction that paid for it.
 *
 *   GET /api/v1/wallets/0x…/answers
 *
 * Paid calls it signed and escrowed jobs it funded. An escrowed job still
 * working is listed with its status and no answer yet.
 */

import { preflight } from "@/lib/api/respond";
import { trackingAnswer } from "@/lib/api/tracking-route";
import { answersOf } from "@/lib/market/answers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function OPTIONS() {
  return preflight();
}

export async function GET(request: Request, { params }: { params: Promise<{ address: string }> }) {
  return trackingAnswer(request, (await params).address, (w) => answersOf(w));
}
