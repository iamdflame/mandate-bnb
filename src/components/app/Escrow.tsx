"use client";

import Link from "next/link";
import { useState } from "react";
import type { Address } from "viem";
import { useIdentity } from "@/lib/identity/useIdentity";
import { claimEscrowRefund } from "@/lib/escrow/refund";
import { disputeEscrowJob } from "@/lib/escrow/dispute";
import { readableError } from "@/lib/chain/wallet";
import type { EscrowItem } from "@/lib/view/escrow";
import { useAppData } from "./AppData";
import { Val } from "./HideValues";
import { TxLink } from "./parts";

/**
 * What the buyer can do about one escrowed job's money, beside it: take it
 * back once an undelivered job expires, or dispute a delivered one inside its
 * window. A dispute is explained before it is signed, because it does not
 * stop the payment by itself: it asks the escrow's own reviewers to look.
 */
export function EscrowAction({ item }: { item: EscrowItem }) {
  const id = useIdentity();
  const data = useAppData();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<{ tx: string; what: "refund" | "dispute" } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (done) {
    return (
      <p className="ap-esc__done" role="status">
        {done.what === "refund" ? "Taken back to your wallet." : "Disputed. The escrow's reviewers can now see it."} <TxLink tx={done.tx} />
      </p>
    );
  }
  if (!item.canRefund && !item.canDispute) return null;
  // Only the wallet that funded the job can do either, and it signs.
  if (!id.canSign || !id.address) return <p className="ap-src">Connect the wallet that paid to {item.canRefund ? "take it back" : "dispute it"}.</p>;

  const act = async (what: "refund" | "dispute") => {
    setBusy(true);
    setError(null);
    try {
      const tx = what === "refund" ? await claimEscrowRefund(id.address as Address, item.jobId) : await disputeEscrowJob(id.address as Address, item.jobId);
      setDone({ tx, what });
      setAsking(false);
      data.refresh();
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  };

  if (item.canRefund) {
    return (
      <div className="ap-esc__act">
        <button type="button" className="k-btn k-btn--sm k-btn--primary" disabled={busy} onClick={() => void act("refund")}>
          {busy ? "Taking it back…" : "Take it back"}
        </button>
        {error ? (
          <p className="ap-esc__err" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="ap-esc__act">
      {asking ? (
        <div className="ap-esc__ask" role="group" aria-label="Dispute this job">
          <p>
            Disputing tells the escrow you do not accept this work. It does not stop the payment by itself: the escrow&apos;s own reviewers decide, and only if enough of them reject the work before the window closes does the money come back to you. It is a transaction you sign, and costs a little BNB.
          </p>
          <div className="ap-esc__row">
            <button type="button" className="k-btn k-btn--sm k-btn--danger" disabled={busy} onClick={() => void act("dispute")}>
              {busy ? "Disputing…" : "Dispute it"}
            </button>
            <button type="button" className="k-btn k-btn--sm k-btn--ghost" disabled={busy} onClick={() => setAsking(false)}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="k-btn k-btn--sm" onClick={() => setAsking(true)}>
          Dispute
        </button>
      )}
      {error ? (
        <p className="ap-esc__err" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Every escrowed job that holds the person's money, or did lately, with where it is and what they can do. */
export function EscrowList({ items }: { items: EscrowItem[] }) {
  return (
    <ul className="ap-esc" role="list">
      {items.map((e) => (
        <li key={e.jobId} className="ap-esc__item" data-state={e.state}>
          <div className="ap-esc__main">
            <p className="ap-esc__t">
              <span className="ap-esc__who">{e.agentName}</span>
              {e.amount ? (
                <span className="ap-esc__amt">
                  <Val>{e.amount.main}</Val>
                  {e.amount.token ? <span className="ap-esc__tok">{e.amount.token}</span> : null}
                </span>
              ) : null}
              <span className="k-tag" data-state={e.state}>
                {e.word}
              </span>
            </p>
            <p className="ap-esc__d">{e.text}</p>
            <p className="ap-esc__links">
              <Link className="ap-tx" href={`/hires/${e.jobId}`}>
                Job #{e.jobId}
              </Link>
              {e.tx ? <TxLink tx={e.tx} label="Funding" /> : null}
            </p>
          </div>
          <EscrowAction item={e} />
        </li>
      ))}
    </ul>
  );
}
