"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Agent from "@/components/characters/Agent";
import AnswerView, { leadOf } from "@/components/k/AnswerView";
import * as asks from "@/lib/hire/asks";
import { secondsText } from "@/lib/hire/words";
import { amountText } from "@/lib/view/desk";
import type { PaidAnswer } from "@/lib/market/answers";
import { Val } from "./HideValues";
import { Since, TxLink, Unread } from "./parts";
import { useAppData } from "./AppData";
import { EscrowAction } from "./Escrow";

const OURS = new Set(["344119", "344121", "344122", "344123"]);

type Read = { state: "loading" } | { state: "ok"; list: PaidAnswer[] } | { state: "unread"; why: string };

/** A row as both sources give it: our record's, or an ask this browser holds that the record has not shown yet. */
interface Row {
  key: string;
  agentId: string;
  agentName: string;
  category: string | null;
  at: string;
  ms: number | null;
  tx: string | null;
  answerTx: string | null;
  cost: { main: string; token: string | null } | null;
  asked: string | null;
  answer: unknown;
  status: string;
  jobId: string | null;
  verified: boolean | null;
}

function fromServer(a: PaidAnswer): Row {
  return {
    key: `${a.kind}:${a.id}`,
    agentId: a.agentId,
    agentName: a.agentName ?? `Agent #${a.agentId}`,
    category: a.category,
    at: a.at,
    ms: a.ms,
    tx: a.tx,
    answerTx: a.answerTx,
    cost: amountText(a.amount, a.asset),
    asked: a.subject ? `About ${a.subject.length > 20 ? `${a.subject.slice(0, 6)}…${a.subject.slice(-4)}` : a.subject}` : null,
    answer: a.answer,
    status: a.status,
    jobId: a.kind === "escrow" ? a.id : null,
    verified: a.verified,
  };
}

function fromAsk(a: asks.Ask): Row {
  return {
    key: `ask:${a.id}`,
    agentId: a.agentId,
    agentName: a.agentName,
    category: a.category,
    at: new Date(a.startedAt).toISOString(),
    ms: a.workAt && a.endedAt ? a.endedAt - a.workAt : null,
    tx: a.tx,
    answerTx: a.job?.submitTx ?? null,
    cost: a.price ? { main: a.price.main, token: a.price.token } : null,
    asked: a.asked || null,
    answer: a.answer,
    status: a.status === "answered" ? "answered" : a.status === "working" ? "working" : a.status,
    jobId: a.jobId,
    verified: a.job?.verified ?? null,
  };
}

/** The answer's own first sentence, or a plain word for where it is. */
function lineOf(r: Row): string {
  if (r.status === "answered") return leadOf(r.answer)?.text ?? (typeof r.answer === "string" ? r.answer : "Open it to read the answer.");
  if (r.status === "working" || r.status === "FUNDED" || r.status === "paying") return "Working on it. Its answer lands here.";
  if (r.status === "EXPIRED" || r.status === "REJECTED") return "It did not deliver, and the money went back.";
  return "No answer.";
}

/**
 * Every answer the person paid an agent for, newest first, kept: what was
 * asked, the agent's own words, what it cost, how long it took and the
 * transaction. Read from our record (lib/market/answers) with the asks this
 * browser holds merged in, so an answer that landed a moment ago is here
 * before the record catches up. Opening one shows the whole answer.
 */
export default function Answers({ address }: { address: string }) {
  const [read, setRead] = useState<Read>({ state: "loading" });
  // Where each escrowed answer's money is now (lib/view/escrow), read by the desk once for every page.
  const { escrow } = useAppData();
  const held = useMemo(() => new Map(escrow.state === "ok" ? escrow.data.map((e) => [e.jobId, e]) : []), [escrow]);
  const [nonce, setNonce] = useState(0);
  const mine = asks.useAsks().filter((a) => a.payer?.toLowerCase() === address.toLowerCase() && (a.status === "answered" || a.status === "working"));
  // A new answer in this browser: the record has it too now, read it again.
  const landed = mine.filter((a) => a.status === "answered").length;

  useEffect(() => {
    let gone = false;
    // Never "Reading your earlier answers..." for ever (R1b rank 58): after 15 s it is said as not read, with Read again.
    const stop = new AbortController();
    const cap = window.setTimeout(() => stop.abort(), 15_000);
    fetch(`/api/v1/wallets/${address}/answers`, { cache: "no-store", signal: stop.signal })
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as { data?: { answers?: PaidAnswer[] }; error?: string } | null;
        if (gone) return;
        if (!r.ok || !j?.data?.answers) setRead({ state: "unread", why: j?.error ?? `It answered ${r.status}.` });
        else setRead({ state: "ok", list: j.data.answers });
      })
      .catch(() => !gone && setRead({ state: "unread", why: stop.signal.aborted ? "Our record took longer than 15 seconds to answer." : "It could not be reached just now." }))
      .finally(() => window.clearTimeout(cap));
    return () => {
      gone = true;
      window.clearTimeout(cap);
      stop.abort();
    };
  }, [address, nonce, landed]);

  const rows = useMemo(() => {
    const server = read.state === "ok" ? read.list.map(fromServer) : [];
    const known = new Set(server.flatMap((r) => [r.tx, r.jobId].filter(Boolean) as string[]));
    const local = mine.filter((a) => !(a.tx && known.has(a.tx)) && !(a.jobId && known.has(a.jobId))).map(fromAsk);
    return [...local, ...server].sort((a, b) => b.at.localeCompare(a.at));
  }, [read, mine]);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), [rows.length]);

  return (
    <section className="ap-sec" id="answers" aria-labelledby="ap-answers-h">
      <div className="ap-sec__head">
        <h2 id="ap-answers-h" className="ap-h2">
          Answers you paid for
        </h2>
      </div>
      {read.state === "unread" ? <Unread what="Your answers" why={read.why} onRetry={() => (setRead({ state: "loading" }), setNonce((n) => n + 1))} /> : null}
      <div className="ap-card ap-card--pad">
        {read.state === "loading" && !rows.length ? (
          <span className="ap-skel" style={{ height: 120 }} aria-label="Reading your answers" />
        ) : rows.length ? (
          <ol className="ap-acts ap-ans" role="list">
            {rows.map((r, i) => (
              <li key={r.key} className="ap-ans__row">
                <details className="ap-ans__item">
                  <summary className="ap-act">
                    <span className="ap-act__face" aria-hidden="true">
                      <Agent job={r.category} seed={r.agentId} house={OURS.has(r.agentId)} size={36} state={r.status === "answered" ? "delivered" : r.status === "working" || r.status === "FUNDED" ? "awake" : "dozing"} slot={`ans${i}`} />
                    </span>
                    <span className="ap-act__main">
                      <span className="ap-act__t">
                        <span className="ap-act__who">{r.agentName}</span>
                        <span className="ap-act__word" data-tone={r.status === "answered" ? "acted" : "checked"}>
                          {r.status === "answered" ? "answered" : r.status === "working" || r.status === "FUNDED" ? "working" : "no answer"}
                        </span>
                      </span>
                      <span className="ap-act__d">{lineOf(r)}</span>
                      {r.jobId && held.get(r.jobId) ? <span className="ap-ans__money">{held.get(r.jobId)!.text}</span> : null}
                    </span>
                    <span className="ap-act__side">
                      {r.cost ? (
                        <span className="ap-act__amt">
                          <Val>{r.cost.main}</Val>
                          {r.cost.token && r.cost.token !== r.cost.main ? <span className="ap-act__tok">{r.cost.token}</span> : null}
                        </span>
                      ) : null}
                      <span className="ap-act__when">
                        <Since iso={r.at} now={now} />
                      </span>
                    </span>
                  </summary>
                  <div className="ap-ans__body">
                    {r.asked ? (
                      <p className="k-ask__asked">
                        <span>You asked</span> {r.asked}
                      </p>
                    ) : null}
                    {r.status === "answered" ? (
                      <AnswerView answer={r.answer} title={r.verified ? `${r.agentName}'s answer. It matches the hash it committed on chain.` : `${r.agentName}'s answer`} limit={8000} />
                    ) : null}
                    <p className="ap-ans__receipt">
                      {r.ms ? <span>Took {secondsText(r.ms)}</span> : null}
                      {r.tx ? <TxLink tx={r.tx} label={r.jobId ? "Funding" : "Payment"} /> : null}
                      {r.answerTx ? <TxLink tx={r.answerTx} label="Delivery" /> : null}
                      {r.jobId ? (
                        <Link className="ap-tx" href={`/hires/${r.jobId}`}>
                          Job #{r.jobId}
                        </Link>
                      ) : null}
                      <Link className="ap-tx" href={`/agents/${r.agentId}#call`}>
                        Ask again
                      </Link>
                    </p>
                    {r.jobId && held.get(r.jobId) ? <EscrowAction item={held.get(r.jobId)!} /> : null}
                  </div>
                </details>
              </li>
            ))}
          </ol>
        ) : (
          <p className="ap-quiet">No answers yet. When you pay an agent to answer, its answer is kept here with its receipt.</p>
        )}
        {read.state === "loading" && rows.length ? (
          <p className="ap-src" role="status">
            Reading your earlier answers…
          </p>
        ) : null}
      </div>
    </section>
  );
}
