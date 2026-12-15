"use client";

import Link from "next/link";
import { Wallet } from "lucide-react";
import Agent, { type CharacterState } from "@/components/characters/Agent";
import { amountText } from "@/lib/view/desk";
import type { ActivityRow } from "@/lib/view/yours";
import { useMask, Val } from "./HideValues";
import { agentHref } from "./Office";
import { Since, TxLink } from "./parts";

const OURS = new Set(["344119", "344121", "344122", "344123"]);

/** "Checked 4 times"; a fold that reaches the oldest turn read says only what was read: "Checked at each of its last 12 turns". */
function wordOf(r: ActivityRow): string {
  if (!r.repeats || r.repeats < 2) return r.word;
  return r.toEnd ? `${r.word} at each of its last ${r.repeats} turns` : `${r.word} ${r.repeats} times`;
}

/** The face on a row is who; its pose is how that turn went. */
const FACE: Record<ActivityRow["tone"], CharacterState> = { acted: "delivered", checked: "awake", dry: "awake", skipped: "dozing", failed: "failed", hired: "ready", granted: "leashed", revoked: "ready", moved: "ready" };

/**
 * What the person's agents did, newest first: one row per turn or hire, in
 * the agent's own recorded words, with the transaction that proves it.
 */
export default function ActivityList({ rows, now, limit }: { rows: ActivityRow[]; now: number | null; limit?: number }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const mask = useMask();
  return (
    <ol className="ap-acts" role="list">
      {shown.map((r, i) => {
        const amount = r.amount ? amountText(r.amount.raw, r.amount.asset) : null;
        const face: CharacterState = r.kind === "hire" ? (r.done ? "delivered" : "dozing") : FACE[r.tone];
        return (
          <li key={r.id} className="ap-act" data-tone={r.tone}>
            {r.agentRef ? (
              <Link href={agentHref(r.agentRef)} className="ap-act__face" aria-label={r.agentName} tabIndex={-1}>
                <Agent job={r.job} seed={r.tokenId ?? r.agentRef} house={r.tokenId ? OURS.has(r.tokenId) : false} size={36} state={face} slot={`act${i}`} />
              </Link>
            ) : (
              // Money moved to a wallet no agent works on: the wallet, not a face.
              <span className="ap-act__face ap-act__face--wallet" aria-hidden="true">
                <Wallet size={18} />
              </span>
            )}
            <div className="ap-act__main">
              <p className="ap-act__t">
                {r.agentRef ? (
                  <Link href={agentHref(r.agentRef)} className="ap-act__who">
                    {r.agentName}
                  </Link>
                ) : (
                  <span className="ap-act__who">{r.agentName}</span>
                )}
                <span className="ap-act__word" data-tone={r.tone}>
                  {wordOf(r)}
                </span>
              </p>
              <p className="ap-act__d">{mask(r.text)}</p>
            </div>
            <div className="ap-act__side">
              {amount ? (
                <span className="ap-act__amt">
                  <Val>{amount.main}</Val>
                  {amount.token ? <span className="ap-act__tok">{amount.token}</span> : null}
                </span>
              ) : null}
              <span className="ap-act__when">
                <Since iso={r.at} now={now} />
              </span>
              {r.txs[0] ? <TxLink tx={r.txs[0].tx} /> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
