"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, Loader2, RotateCcw, X } from "lucide-react";
import AnswerView from "@/components/k/AnswerView";
import { txUrl } from "@/lib/config";
import type { Ask, AskStep } from "@/lib/hire/asks";
import { CANCELLED, NOTHING_SENT, secondsText, usualText } from "@/lib/hire/words";

/**
 * A question paid for, at whatever point it is: the steps of the payment
 * with each transaction linked the moment it exists, the agent at work
 * against its usual time, then the answer, which takes the space once it
 * lands, with the payment folded into one receipt line under it.
 *
 * Modelled on what the best payment flows do (14 Dec research): Aave's step
 * stack and its five end states, Uniswap's per-transaction status linked to
 * the explorer, and an agent's "working" narration with elapsed time against
 * the usual, so a wait is never silent. Where the money is is said at every
 * state, and only what is true for that state.
 */

const WALLET_STEPS = new Set(["approve", "sign", "fund", "s0", "s1", "s2", "s3", "s4", "swap"]);

function useTick(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [on]);
  return now;
}

const shortTx = (h: string) => `${h.slice(0, 6)}…${h.slice(-4)}`;

function TxA({ tx }: { tx: string }) {
  return (
    <a className="k-ask__tx" href={txUrl(tx)} target="_blank" rel="noreferrer">
      <span className="k-mono">{shortTx(tx)}</span>
      <ExternalLink size={12} aria-hidden="true" />
      <span className="k-sr">, opens BscScan</span>
    </a>
  );
}

function StepIcon({ s }: { s: AskStep }) {
  if (s.state === "done") return <Check size={14} strokeWidth={3} aria-hidden="true" />;
  if (s.state === "failed") return <X size={14} strokeWidth={3} aria-hidden="true" />;
  if (s.state === "now") return <Loader2 size={14} className="k-ask__spin" aria-hidden="true" />;
  return <span className="k-ask__dot" aria-hidden="true" />;
}

const STATE_WORD: Record<AskStep["state"], string> = { todo: "to come", now: "under way", done: "done", failed: "stopped", skipped: "not needed" };

/** The step under way at the finest grain: a contract call inside "Put $0.01 in escrow" before the step itself. */
function liveStep(steps: AskStep[]): AskStep | undefined {
  return steps.find((s) => s.state === "now" && s.minor) ?? steps.find((s) => s.state === "now");
}

/** The step whose note is the headline: shown once, up there. */
function headStep(a: Ask): AskStep | undefined {
  if (a.status !== "paying") return undefined;
  const major = a.steps.find((s) => s.state === "now" && !s.minor);
  return major?.note ? major : undefined;
}

function Steps({ steps, headKey }: { steps: AskStep[]; headKey?: string }) {
  const major = steps.filter((s) => !s.minor);
  const minor = steps.filter((s) => s.minor);
  return (
    <>
      <ol className="k-ask__steps">
        {major.map((s) => (
          <li key={s.key} data-state={s.state}>
            <span className="k-ask__ico">
              <StepIcon s={s} />
            </span>
            <span className="k-ask__label">
              {s.label}
              <span className="k-sr">, {STATE_WORD[s.state]}</span>
            </span>
            {s.tx ? <TxA tx={s.tx} /> : null}
            {s.note && s.key !== headKey ? <span className="k-ask__note">{s.note}</span> : null}
          </li>
        ))}
      </ol>
      {minor.length ? (
        <details className="k-ask__minor">
          <summary>Details: the contract calls, one by one</summary>
          <ol className="k-ask__steps k-ask__steps--minor">
            {minor.map((s) => (
              <li key={s.key} data-state={s.state}>
                <span className="k-ask__ico">
                  <StepIcon s={s} />
                </span>
                <span className="k-ask__label">{s.label}</span>
                {s.tx ? <TxA tx={s.tx} /> : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </>
  );
}

/** What to say first, for where it is. */
function headline(a: Ask, now: number): string {
  const live = a.steps.find((s) => s.state === "now" && !s.minor);
  if (a.status === "cancelled") return CANCELLED;
  if (a.status === "failed") return a.error ?? "It stopped.";
  if (a.status === "lost") return "This page lost track of it.";
  if (a.status === "answered") {
    const took = a.workAt && a.endedAt ? a.endedAt - a.workAt : null;
    return `${a.agentName} answered${took !== null && took > 0 ? ` in ${secondsText(took)}` : ""}.`;
  }
  if (a.status === "working") {
    const took = a.workAt ? now - a.workAt : 0;
    const usual = usualText(a.usualMs);
    return `${a.agentName} is working. ${secondsText(Math.max(0, took))}${usual ? `, ${usual}` : ""}.`;
  }
  const head = headStep(a);
  if (head?.note) return head.note;
  if (live?.key === "approve") return `Approve exactly ${a.price?.main ?? "the price"} in your wallet.`;
  if (live?.key === "sign") return "Sign the payment in your wallet.";
  if (live && WALLET_STEPS.has(live.key)) return "Confirm in your wallet.";
  return "Starting.";
}

export default function AskView({
  ask,
  onRetry,
  retryLabel = "Try again",
  onAgain,
  extra,
  rate,
}: {
  ask: Ask;
  /** Carries on from where it stopped (escrow keeps the steps already on chain). */
  onRetry?: () => void;
  retryLabel?: string;
  /** Asks the same agent again with the same inputs. */
  onAgain?: () => void;
  /** A further action this state calls for (a refund to claim). */
  extra?: ReactNode;
  /** Rating the agent, once it answered. */
  rate?: ReactNode;
}) {
  const live = ask.status === "paying" || ask.status === "working";
  const now = useTick(live);
  const [copied, setCopied] = useState(false);
  const at = liveStep(ask.steps);
  // Fifteen seconds on a wallet step with nothing sent: the request may be behind another window, or in the wallet app.
  const waiting = ask.status === "paying" && at && WALLET_STEPS.has(at.key) && at.since && now - at.since > 15_000 && !at.tx && !at.sent;
  const slow = ask.status === "working" && ask.usualMs && ask.workAt && now - ask.workAt > Math.max(2 * ask.usualMs, 20_000);
  const answered = ask.status === "answered";
  const took = ask.workAt && ask.endedAt ? ask.endedAt - ask.workAt : null;
  // The answer arriving takes focus, so a screen reader or keyboard lands on it, not on a button that has gone (R1b rank 50). Only on arrival, never when an answered ask is reopened.
  const answerRef = useRef<HTMLElement>(null);
  const wasLive = useRef(live);
  useEffect(() => {
    if (answered && wasLive.current) answerRef.current?.focus();
    wasLive.current = live;
  }, [answered, live]);

  const copy = async () => {
    const text = typeof ask.answer === "string" ? ask.answer : JSON.stringify(ask.answer, null, 2);
    try {
      await navigator.clipboard.writeText(text ?? "");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* the exact answer stays selectable under "Exactly what it sent" */
    }
  };

  return (
    <div className="k-ask" data-status={ask.status}>
      <p className="k-ask__head" role="status" aria-live="polite">
        {headline(ask, now)}
      </p>

      {answered ? (
        <section ref={answerRef} tabIndex={-1} className="k-ask__answer" aria-label={`${ask.agentName}'s answer`}>
          {ask.asked ? (
            <p className="k-ask__asked">
              <span>You asked</span> {ask.asked}
            </p>
          ) : null}
          <AnswerView answer={ask.answer} title={ask.job?.verified ? `${ask.agentName}'s answer. It matches the hash it committed on chain.` : `${ask.agentName}'s answer`} limit={8000} />
          <div className="k-ask__acts">
            <button type="button" className="k-btn k-btn--sm" onClick={() => void copy()}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? "Copied" : "Copy answer"}
            </button>
            {onAgain ? (
              <button type="button" className="k-btn k-btn--sm" onClick={onAgain}>
                <RotateCcw size={14} aria-hidden="true" /> Ask again
              </button>
            ) : null}
            <Link className="k-btn k-btn--sm k-btn--ghost" href="/app/activity#answers">
              Saved to your desk
            </Link>
            <span className="k-sr" aria-live="polite">
              {copied ? "Answer copied" : ""}
            </span>
          </div>
          <p className="k-ask__receipt">
            <span>{ask.money}</span>
            {took !== null && took > 0 ? <span>{secondsText(took)}</span> : null}
            {ask.tx ? <TxA tx={ask.tx} /> : null}
          </p>
          {rate}
          <details className="k-ask__how">
            <summary>How it was paid</summary>
            <Steps steps={ask.steps} />
          </details>
        </section>
      ) : (
        <>
          <Steps steps={ask.steps} headKey={headStep(ask)?.key} />
          {waiting ? (
            <p className="k-ask__help">
              Don&apos;t see the request? Open your wallet. On a phone, switch to your wallet app; the request waits there.
            </p>
          ) : null}
          {slow ? (
            <p className="k-ask__help">
              Taking longer than usual.{" "}
              {ask.rail === "escrow" ? `${ask.money} If it does not deliver in time, you take it back.` : "Your signed payment settles only when it answers, and this keeps waiting for it."}
            </p>
          ) : null}
          <p className={ask.status === "failed" ? "k-ask__money k-ask__money--bad" : "k-ask__money"} role={ask.status === "failed" ? "alert" : undefined}>
            {ask.money || NOTHING_SENT}
          </p>
          {(ask.status === "failed" || ask.status === "cancelled") && onRetry && ask.retryable !== false ? (
            <button type="button" className="k-btn k-btn--primary k-btn--block" onClick={onRetry}>
              {retryLabel}
            </button>
          ) : null}
          {ask.status === "lost" ? (
            <Link className="k-btn k-btn--block" href="/app/activity#answers">
              See your activity
            </Link>
          ) : null}
          {extra}
        </>
      )}
    </div>
  );
}
