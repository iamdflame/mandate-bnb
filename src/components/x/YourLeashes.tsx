"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, Clock, X } from "lucide-react";
import { useDeskWallet } from "@/components/account/DeskWallet";
import Agent from "@/components/characters/Agent";
import None, { Reading } from "@/components/account/None";
import { FOUNDERS } from "@/components/builders/house";
import { dollarText } from "@/lib/view/desk";
import { shortHex, whenUtc } from "@/lib/view/format";

/**
 * The agents acting on wallets this address owns, for My Desk.
 *
 * Read from the same record `/leash` writes: every session granted from this
 * wallet (or on it, when it is itself a passkey wallet), its daily cap, when
 * it ends, and the last thing the agent did through it. Revoking needs the
 * passkey, which lives on the leash page, so each row links there.
 */
interface Run {
  at: string;
  outcome: string;
  reason: string;
  txs?: { step: string; tx: string }[];
}
interface Leash {
  id: string;
  wallet: string;
  agent: string;
  dailyUsdt: string;
  expiry: number;
  revokedAt: string | null;
  revokeTx: string | null;
  runs: Run[];
}

/** Our two agents that go on a buyer's wallet, by the name the leash record gives them. Both are ours. */
const founderNamed = (name: string) => FOUNDERS.find((f) => f.name.toLowerCase() === name.toLowerCase()) ?? null;
const isoOf = (unix: number) => new Date(unix * 1000).toISOString();

export default function YourLeashes() {
  const { address } = useDeskWallet();
  const [leashes, setLeashes] = useState<Leash[] | "failed" | null>(null);

  const read = useCallback(() => {
    if (!address) return () => undefined;
    let gone = false;
    fetch(`/api/leash?address=${address}`, { cache: "no-store" })
      .then((r) => r.json())
      // A record that did not answer is not "no agent on your wallets".
      .then((j) => !gone && setLeashes(j?.ok ? ((j.data?.leashes ?? []) as Leash[]) : "failed"))
      .catch(() => !gone && setLeashes("failed"));
    return () => {
      gone = true;
    };
  }, [address]);

  useEffect(() => read(), [read]);

  if (!address || leashes === null) return <Reading label="Reading your leashes" rows={1} />;
  if (leashes === "failed") {
    return (
      <None
        job="health-factor"
        seed="desk-leash"
        action={
          <button
            type="button"
            className="k-btn k-btn--sm"
            onClick={() => {
              setLeashes(null);
              read();
            }}
          >
            Try again
          </button>
        }
      >
        <p className="ac-none__claim">Your leashes could not be read just now.</p>
        <p className="k-small">That is our record not answering, not an empty one.</p>
      </None>
    );
  }
  if (!leashes.length) {
    return (
      <None
        job="health-factor"
        seed="desk-leash"
        action={
          <Link className="k-btn k-btn--sm" href="/leash">
            Leash an agent
          </Link>
        }
      >
        No agent acts on a wallet of yours.
      </None>
    );
  }

  const now = Date.now() / 1000;
  return (
    <ul className="ac-list">
      {leashes.map((l, i) => {
        const last = l.runs.find((r) => r.outcome === "acted") ?? l.runs[0];
        const tx = last?.txs?.[0]?.tx;
        const state = l.revokedAt ? "revoked" : l.expiry < now ? "expired" : "live";
        const founder = founderNamed(l.agent);
        const cap = Number(l.dailyUsdt);
        return (
          <li key={l.id} className="ac-row" data-job={founder?.job} data-live={state === "live" ? "1" : undefined}>
            <span className="ac-row__face" aria-hidden="true">
              {founder ? <Agent job={founder.job} seed={founder.id} house size={44} state={state === "live" ? "leashed" : "ready"} omit={["leash"]} slot={`ls${i}`} /> : null}
            </span>
            <div className="ac-row__main">
              <p className="ac-row__t">
                <span className="ac-row__name">{founder?.name ?? l.agent}</span>
                {founder ? <span className="k-tag k-tag--ours">Ours</span> : null}
                <span className="ac-row__job">
                  on <span className="k-mono">{shortHex(l.wallet)}</span>
                </span>
              </p>
              <p className="ac-row__d">
                <span className="ac-row__amt">
                  <span className="k-num">Up to {Number.isFinite(cap) ? dollarText(cap) : l.dailyUsdt}</span>
                  <span className="ac-row__tok">USDT</span> a day
                </span>
                <span>{state === "revoked" ? `revoked ${whenUtc(l.revokedAt!)}` : state === "expired" ? `ended ${whenUtc(isoOf(l.expiry))}` : `until ${whenUtc(isoOf(l.expiry))}`}</span>
              </p>
              {last ? <p className="ac-row__d">Last: {last.reason}</p> : null}
            </div>
            <div className="ac-row__side">
              {state === "live" ? (
                <span className="k-tag">
                  <Check size={12} aria-hidden="true" /> active
                </span>
              ) : state === "revoked" ? (
                <span className="k-tag">
                  <X size={12} aria-hidden="true" /> revoked
                </span>
              ) : (
                <span className="k-tag">
                  <Clock size={12} aria-hidden="true" /> ended
                </span>
              )}
              {tx ? (
                <a className="k-link k-mono ac-row__tx" href={`https://bscscan.com/tx/${tx}`} target="_blank" rel="noreferrer" title={tx}>
                  {shortHex(tx, 8, 4)}
                </a>
              ) : null}
              {state === "live" ? (
                <Link className="k-btn k-btn--sm k-btn--danger" href="/leash">
                  Revoke
                </Link>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
