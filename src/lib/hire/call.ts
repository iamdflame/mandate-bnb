"use client";

/**
 * One paid call, from the buyer's own wallet: the x402 handshake that
 * components/v2/agent/BuyOneCall ran inside its own state, moved here so it
 * keeps going when the drawer closes and reports every step to the ask it
 * belongs to (lib/hire/asks).
 *
 * The order is the protocol's: ask unpaid and read the price the seller
 * names, approve exactly that amount once when the token needs Permit2, sign
 * the terms, ask again carrying the signature. The terms are read and the
 * envelope built by the same code the server pays strangers with
 * (lib/x402/pay). Nothing is signed before the price is on screen.
 */

import { encodeFunctionData, parseAbi, type Address, type Hex } from "viem";
import { marketClient } from "@/lib/chain/market";
import { activeProvider } from "@/lib/chain/provider";
import { PAYABLE_ASSETS, PERMIT2, paymentEnvelope, paymentTypedData, readRequirements, whyUnpayable, type Requirement } from "@/lib/x402/pay";
import * as asks from "./asks";
import { callStopped } from "./words";

const ERC20 = parseAbi([
  "function balanceOf(address a) view returns (uint256)",
  "function allowance(address o, address s) view returns (uint256)",
  "function approve(address s, uint256 v) returns (bool)",
]);

export interface CallTarget {
  tokenId: string;
  path: string;
  method: "GET" | "POST";
  body?: unknown;
  inputs: Record<string, string>;
  subject?: string;
}

/** What a call returned, through the relay. */
interface Reply {
  status: number;
  header: (name: string) => string | null;
  text: string;
}

/**
 * Every call goes through /api/x402/relay: a seller that sends no CORS
 * headers is unreachable from a page, and the relay puts the paid call on the
 * record with its payer and answer, which is how the desk finds it again.
 */
async function send(t: CallTarget, paid?: { header: string; value: string }, signal?: AbortSignal): Promise<Reply> {
  const res = await fetch("/api/x402/relay", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tokenId: t.tokenId, subject: t.subject, inputs: t.inputs, paid }),
    signal,
  });
  const r = (await res.json().catch(() => ({}))) as { error?: string; status?: number; headers?: Record<string, string>; body?: string };
  if (!res.ok || typeof r.status !== "number") throw new Error(r.error ?? `The relay answered ${res.status}.`);
  const h = r.headers ?? {};
  return { status: r.status, header: (n) => h[n.toLowerCase()] ?? null, text: r.body ?? "" };
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

/** Atomic units to a readable figure, without a float in the middle. */
export function human(atomic: bigint, decimals = 18): string {
  const base = 10n ** BigInt(decimals);
  const whole = atomic / base;
  const frac = (atomic % base).toString().padStart(decimals, "0").slice(0, 4).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

export function symbolOf(r: Requirement): string {
  return PAYABLE_ASSETS[r.asset.toLowerCase()]?.symbol ?? (r.raw.extra as { name?: string } | undefined)?.name ?? "tokens";
}

export type Quote =
  | { kind: "price"; req: Requirement; unpayable: string | null }
  /** It answered without asking to be paid: the answer is free. */
  | { kind: "free"; body: unknown }
  | { kind: "refused"; why: string };

/** How long a seller has to name its price before the person is told and offered to ask again. */
const QUOTE_MS = 30_000;

/** Ask unpaid and read the price the seller names. Only a 402 is a price. */
export async function quoteCall(t: CallTarget): Promise<Quote> {
  try {
    const res = await send(t, undefined, AbortSignal.timeout(QUOTE_MS));
    const parsed = parse(res.text);
    if (res.status !== 402) {
      if (res.status >= 200 && res.status < 300) return { kind: "free", body: parsed };
      return { kind: "refused", why: `${t.tokenId ? "The agent" : "It"} answered ${res.status} instead of a price, so nothing can be paid.` };
    }
    const offers = readRequirements(typeof parsed === "string" ? null : parsed, res.header("payment-required"));
    if (!offers.length) return { kind: "refused", why: "The seller asked to be paid without naming a price we can read." };
    const req = offers.find((o) => !whyUnpayable(o)) ?? offers[0]!;
    return { kind: "price", req, unpayable: whyUnpayable(req) };
  } catch (e) {
    if ((e as { name?: string } | null)?.name === "TimeoutError") return { kind: "refused", why: `The seller did not name a price within ${QUOTE_MS / 1000} s. Nothing was sent.` };
    return { kind: "refused", why: callStopped(e, "quote").why };
  }
}

/** The wallet's balance of the price's token, and its Permit2 allowance where the token needs one. Null where not read. */
export async function walletFor(req: Requirement, address: string): Promise<{ balance: bigint | null; allowance: bigint | null }> {
  const [balance, allowance] = await Promise.all([
    marketClient.readContract({ address: req.asset, abi: ERC20, functionName: "balanceOf", args: [address as Address] }).catch(() => null),
    req.method === "permit2" ? marketClient.readContract({ address: req.asset, abi: ERC20, functionName: "allowance", args: [address as Address, PERMIT2] }).catch(() => null) : Promise.resolve(null),
  ]);
  return { balance: balance as bigint | null, allowance: allowance as bigint | null };
}

/** Decodes a settlement receipt header, in either of the two spellings. */
function txFrom(res: Reply): string | null {
  const raw = res.header("payment-response") ?? res.header("x-payment-response");
  if (!raw) return null;
  try {
    const d = JSON.parse(atob(raw)) as { transaction?: string; txHash?: string; tx?: string };
    return d.transaction ?? d.txHash ?? d.tx ?? null;
  } catch {
    return null;
  }
}

/** The seller's refusal in a sentence; the commonest is a hundred and eighty characters around four words. */
function sellerError(body: unknown, status: number): string {
  const b = body as { error?: string; detail?: string } | null;
  const detail = `${b?.error ?? ""} ${b?.detail ?? ""}`;
  if (/exceeds balance/i.test(detail)) return "This wallet does not hold enough to cover the call, so the seller refused it.";
  if (/already used|authorization is used/i.test(detail)) return "That authorisation has already been spent, so the seller refused it. Ask again for a fresh price.";
  if (/invalid signature|does not recover/i.test(detail)) return "The signature did not recover to your address, so the payment was refused.";
  if (/expired|validBefore/i.test(detail)) return "The authorisation expired before it reached the chain, so the seller refused it. Ask again.";
  if (b?.error) return `The seller refused it: ${String(b.error).slice(0, 160)}`;
  return status === 402 ? "The seller refused the payment." : `The seller answered ${status} to the payment.`;
}

/** The steps of a paid call, before any has started. The approval is listed only when the token needs one. */
export function callSteps(agentName: string, price: string, approve: boolean): asks.AskStep[] {
  return [
    ...(approve ? [{ key: "approve", label: `Approve exactly ${price}, once`, state: "todo" as const }] : []),
    { key: "sign", label: "Sign the payment in your wallet", state: "todo" },
    { key: "work", label: `${agentName} is working`, state: "todo" },
    { key: "answer", label: "Answer received, payment settled", state: "todo" },
  ];
}

/**
 * Pays and asks, writing every move to the ask. Runs to the end whatever
 * happens to the page that started it.
 */
export async function runCall(id: string, t: CallTarget, req: Requirement, address: string, approve: boolean, agentName: string): Promise<void> {
  const price = `${human(req.amount)} ${symbolOf(req)}`;
  let stage: "approve" | "sign" | "settle" = approve ? "approve" : "sign";
  let approveSent = false;
  const provider = activeProvider();
  try {
    if (!provider) throw new Error("No wallet is connected in this tab.");
    if (approve) {
      asks.step(id, "approve", "now", { note: "Confirm it in your wallet." });
      const data = encodeFunctionData({ abi: ERC20, functionName: "approve", args: [PERMIT2, req.amount] });
      const hash = (await provider.request({ method: "eth_sendTransaction", params: [{ from: address as Address, to: req.asset, data }] })) as Hex;
      approveSent = true;
      asks.step(id, "approve", "now", { tx: hash, note: "Waiting for it to confirm on BNB Smart Chain." });
      const receipt = await marketClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
      if (receipt.status !== "success") throw new Error("The approval reverted.");
      asks.step(id, "approve", "done", { note: null });
    }
    stage = "sign";
    asks.step(id, "sign", "now", { note: "Confirm it in your wallet. It moves exactly the price, once." });
    const td = paymentTypedData(req, address as Address);
    const domainType =
      "version" in td.domain
        ? [
            { name: "name", type: "string" },
            { name: "version", type: "string" },
            { name: "chainId", type: "uint256" },
            { name: "verifyingContract", type: "address" },
          ]
        : [
            { name: "name", type: "string" },
            { name: "chainId", type: "uint256" },
            { name: "verifyingContract", type: "address" },
          ];
    const signature = (await provider.request({
      method: "eth_signTypedData_v4",
      params: [
        address as Address,
        JSON.stringify({ types: { EIP712Domain: domainType, ...td.types }, primaryType: td.primaryType, domain: td.domain, message: td.message }, (_, v) => (typeof v === "bigint" ? v.toString() : v)),
      ],
    })) as Hex;
    asks.step(id, "sign", "done", { note: null });

    stage = "settle";
    asks.patch(id, { status: "working", workAt: Date.now(), money: `Your signed ${price} is with ${agentName}'s seller, to settle when it answers.` });
    asks.step(id, "work", "now");
    const signed = paymentEnvelope(req, address as Address, signature, td);
    const res = await send(t, { header: signed.header, value: signed.value });
    const parsed = parse(res.text);
    if (res.status >= 400) throw new Error(sellerError(parsed, res.status));
    const tx = txFrom(res);
    asks.step(id, "work", "done");
    asks.step(id, "answer", "done", { tx });
    asks.patch(id, { status: "answered", answer: parsed, tx, money: tx ? `Paid ${price} to ${agentName}.` : `${agentName} answered without charging.` });
  } catch (e) {
    const s = callStopped(e, stage, approveSent);
    const at = stage === "settle" ? "work" : stage;
    // A cancel is the person's choice: the step goes back to waiting, not red.
    asks.step(id, at, s.cancelled ? "todo" : "failed", { note: null });
    asks.patch(id, { status: s.cancelled ? "cancelled" : "failed", error: s.why, money: s.money });
  }
}
