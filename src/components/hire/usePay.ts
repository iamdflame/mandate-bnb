"use client";

import { useEffect, useMemo, useState } from "react";
import type { Address } from "viem";
import { marketClient } from "@/lib/chain/market";
import { canBatch } from "@/lib/escrow/batch";
import { ESCROW, POLICY_ABI, TOKEN_ABI } from "@/lib/escrow/contracts";
import { planSwap, type SwapPlan } from "@/lib/escrow/pay-with-bnb";
import { human, quoteCall, symbolOf, walletFor, type CallTarget } from "@/lib/hire/call";
import { ownedWallets, type OwnedWallet } from "@/lib/core/checks";
import type { Requirement } from "@/lib/x402/pay";
import type { LeashIn } from "@/lib/view/yours";

/**
 * What the ask screen needs to know before the person pays: the price the
 * seller names now, and whether this wallet can pay it. Read once when the
 * question is complete, and again only when it changes, so the price on the
 * button is the price signed (the old flow re-read it on a third screen and
 * asked for the decision twice).
 */

export type CallQuote =
  | { state: "idle" }
  | { state: "reading" }
  | { state: "price"; req: Requirement; unpayable: string | null; token: string; at: number; key: string }
  | { state: "free"; body: unknown; key: string }
  | { state: "refused"; why: string };

/** The price of one call, as its seller names it for this question, and a way to read it again. `target` null: the question is not complete yet. */
export function useCallQuote(target: CallTarget | null): [CallQuote, () => void] {
  const key = target ? JSON.stringify([target.tokenId, target.inputs]) : null;
  const [q, setQ] = useState<CallQuote>({ state: "idle" });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!key || !target) {
      setQ({ state: "idle" });
      return;
    }
    let gone = false;
    // Typing a wallet address should not ask the seller forty times.
    const t = window.setTimeout(() => {
      setQ({ state: "reading" });
      void quoteCall(target).then((r) => {
        if (gone) return;
        if (r.kind === "price") setQ({ state: "price", req: r.req, unpayable: r.unpayable, token: `${human(r.req.amount)} ${symbolOf(r.req)}`, at: Date.now(), key });
        else if (r.kind === "free") setQ({ state: "free", body: r.body, key });
        else setQ({ state: "refused", why: r.why });
      });
    }, 450);
    return () => {
      gone = true;
      window.clearTimeout(t);
    };
    // The key carries the target's content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce]);
  return [q, () => setNonce((n) => n + 1)];
}

/** The wallet's balance of the price's token, and its Permit2 allowance where needed. Null where not read. */
export function useCallWallet(req: Requirement | null, address: string | null): { balance: bigint | null; allowance: bigint | null; read: boolean } {
  const [w, setW] = useState<{ balance: bigint | null; allowance: bigint | null; read: boolean }>({ balance: null, allowance: null, read: false });
  const k = req && address ? `${req.asset}:${req.amount}:${req.method}:${address}` : null;
  useEffect(() => {
    if (!req || !address) {
      setW({ balance: null, allowance: null, read: false });
      return;
    }
    let gone = false;
    void walletFor(req, address).then((r) => !gone && setW({ ...r, read: true }));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  return w;
}

export interface EscrowReady {
  disputeSec: number | null;
  balance: bigint | null;
  bnb: bigint | null;
  batch: boolean;
  withBnb: boolean;
  setWithBnb: (v: boolean) => void;
  plan: SwapPlan | null;
  planError: string | null;
}

/** The escrow's dispute window, and this wallet's $U, BNB and whether it batches. */
export function useEscrowReady(budget: bigint | null, address: string | null): EscrowReady {
  const [disputeSec, setDisputeSec] = useState<number | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [bnb, setBnb] = useState<bigint | null>(null);
  const [batch, setBatch] = useState(false);
  const [withBnb, setWithBnb] = useState(false);
  const [plan, setPlan] = useState<SwapPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const on = budget !== null;

  useEffect(() => {
    if (!on) return;
    marketClient
      .readContract({ address: ESCROW.policy, abi: POLICY_ABI, functionName: "disputeWindow" })
      .then((w) => setDisputeSec(Number(w)))
      .catch(() => undefined);
  }, [on]);

  useEffect(() => {
    if (!on || !address) return;
    let gone = false;
    marketClient
      .readContract({ address: ESCROW.paymentToken, abi: TOKEN_ABI, functionName: "balanceOf", args: [address as Address] })
      .then((b) => !gone && setBalance(b as bigint))
      .catch(() => undefined);
    marketClient
      .getBalance({ address: address as Address })
      .then((b) => !gone && setBnb(b))
      .catch(() => undefined);
    void canBatch(address as Address).then((b) => !gone && setBatch(b));
    return () => {
      gone = true;
    };
  }, [on, address]);

  /*
    Short of $U, a buyer can pay the difference in BNB: PancakeSwap swaps
    exactly the shortfall inside the hire (lib/escrow/pay-with-bnb), in the
    same confirmation where the wallet batches. The plan is shown before
    anything is signed and read again at the moment of sending.
  */
  useEffect(() => {
    setPlan(null);
    setPlanError(null);
    if (!withBnb || !address || balance === null || budget === null || balance >= budget) return;
    let gone = false;
    planSwap(marketClient, address as Address, budget - balance)
      .then((p) => !gone && setPlan(p))
      .catch((e: Error) => !gone && setPlanError(`${e.message.slice(0, 160)} Get $U on PancakeSwap instead, or try again.`));
    return () => {
      gone = true;
    };
  }, [withBnb, address, balance, budget]);

  return { disputeSec, balance, bnb, batch, withBnb, setWithBnb, plan, planError };
}

/** The person's other wallets (a passkey wallet an agent acts in), to ask about with a tap. */
export function useOwnedWallets(address: string | null): OwnedWallet[] {
  const [list, setList] = useState<OwnedWallet[]>([]);
  useEffect(() => {
    if (!address) {
      setList([]);
      return;
    }
    let gone = false;
    fetch(`/api/leash?address=${address}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { data?: { leashes?: LeashIn[] } }) => {
        if (!gone) setList(ownedWallets(j.data?.leashes ?? [], address));
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [address]);
  return useMemo(() => list, [list]);
}
