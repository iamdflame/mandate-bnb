"use client";

import { useCallback, useEffect, useState } from "react";
import { maxUint256, parseAbi, type Address } from "viem";
import { marketClient } from "@/lib/chain/market";
import { sendMarketTx } from "@/lib/chain/wallet";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Reading } from "@/components/account/None";
import { useDeskWallet } from "@/components/account/DeskWallet";
import { amountText } from "@/lib/view/desk";

const ERC20 = parseAbi(["function allowance(address owner, address spender) view returns (uint256)", "function approve(address spender, uint256 amount) returns (bool)"]);

/*
  Every standing approval a hire on this site can leave behind, and nothing
  else. Paying in USD1 or $U per call signs a one-time transfer and approves
  nothing; paying in USDT approves Permit2 for exactly the price; an escrowed
  job approves the escrow contract for exactly its budget. Each is shown with
  what it still allows and revoked by you, from your wallet, in one step.
*/
const PAIRS: { token: Address; symbol: string; spender: Address; spenderName: string; why: string }[] = [
  {
    token: "0x55d398326f99059fF775485246999027B3197955",
    symbol: "USDT",
    spender: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
    spenderName: "Permit2",
    why: "Left by paying for a call in USDT",
  },
  {
    token: "0xcE24439F2D9C6a2289F741120FE202248B666666",
    symbol: "$U",
    spender: "0xEa4DAa3100A767e86FDed867729ae7446476EBA6",
    spenderName: "ERC-8183 escrow",
    why: "Left by funding an escrowed job",
  },
];

interface Row {
  key: string;
  symbol: string;
  spenderName: string;
  why: string;
  token: Address;
  spender: Address;
  amount: bigint;
}

/** An allowance as a person reads it: "$0.05" of USDT, or "any amount" for an unlimited one. */
function allowanceWords(amount: bigint, token: Address, symbol: string): string {
  if (amount >= maxUint256 / 2n) return `any amount of ${symbol}`;
  const a = amountText(amount, token);
  return a ? `${a.main}${a.token ? ` of ${a.token}` : ""}` : `nothing of ${symbol}`;
}

/** Standing approvals from the connected wallet, each with a revoke you sign. */
export default function YourApprovals() {
  const { address, ready } = useDeskWallet();
  const [rows, setRows] = useState<Row[] | null>(null);
  // Tokens whose allowance could not be read: never counted as no approval.
  const [unread, setUnread] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = useCallback(async () => {
    if (!address) return;
    const found = await Promise.all(
      PAIRS.map(async (p) => {
        const amount = (await marketClient.readContract({ address: p.token, abi: ERC20, functionName: "allowance", args: [address, p.spender] }).catch(() => null)) as bigint | null;
        return { key: `${p.token}:${p.spender}`, symbol: p.symbol, spenderName: p.spenderName, why: p.why, token: p.token, spender: p.spender, amount };
      }),
    );
    setUnread(found.filter((r) => r.amount === null).map((r) => `your ${r.symbol} approval to ${r.spenderName === "ERC-8183 escrow" ? "the ERC-8183 escrow" : r.spenderName}`));
    setRows(found.filter((r): r is Row => r.amount !== null && r.amount > 0n));
  }, [address]);

  useEffect(() => {
    void read();
  }, [read]);

  const revoke = async (r: Row) => {
    if (!address) return;
    setBusy(r.key);
    setError(null);
    try {
      await sendMarketTx(address, "approve", [r.spender, 0n], undefined, undefined, { address: r.token, abi: ERC20 });
      await read();
    } catch (e) {
      setError((e as Error).message.slice(0, 160));
    } finally {
      setBusy(null);
    }
  };

  if (!address || rows === null) return <Reading label="Reading your approvals from the chain" rows={1} />;
  return (
    <div className="ac-approvals">
      {unread.length ? (
        <div className="k-note k-note--warn ac-approvals__none">
          <span>
            The chain did not answer for {unread.join(" or ")}, so {unread.length === 1 ? "it is" : "they are"} not read, which is not the same as none.{" "}
            <button type="button" className="k-link ac-approvals__retry" onClick={() => void read()}>
              Read again
            </button>
          </span>
        </div>
      ) : null}
      {rows.length === 0 ? (
        unread.length ? null : (
          <p className="k-note k-note--ok ac-approvals__none">
            <ShieldCheck size={18} aria-hidden="true" />
            <span>No token approvals left standing on this wallet from a hire here. An agent on a leash is a separate permission, on its own passkey wallet, and is listed with its limits under Agents on your leash.</span>
          </p>
        )
      ) : (
        <ul className="ac-list">
          {rows.map((r) => (
            <li key={r.key} className="ac-row ac-row--approval">
              <span className="ac-row__ic" aria-hidden="true">
                <KeyRound size={18} />
              </span>
              <div className="ac-row__main">
                <p className="ac-row__t">
                  <span className="ac-row__name">
                    {r.spenderName} may move up to <span className="k-num">{allowanceWords(r.amount, r.token, r.symbol)}</span>
                  </span>
                </p>
                <p className="ac-row__d">{r.why}.</p>
              </div>
              <div className="ac-row__side">
                <button type="button" className={`k-btn k-btn--sm k-btn--danger${busy === r.key ? " k-btn--busy" : ""}`} onClick={() => revoke(r)} disabled={busy === r.key || !ready}>
                  {busy === r.key ? "Revoking…" : "Revoke"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="k-note k-note--err">{error}</p> : null}
    </div>
  );
}
