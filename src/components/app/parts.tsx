"use client";

import { useEffect, useState } from "react";
import { ExternalLink, RotateCw } from "lucide-react";
import { txUrl } from "@/lib/config";
import { shortHex, sinceText, whenUtc } from "@/lib/view/format";
import type { CharacterState } from "@/components/characters/Agent";
import type { YourAgent } from "@/lib/view/yours";

/** The time, in the browser only (null on the server), read again every `every` ms, so "4 min ago" stays true. */
export function useNow(every = 30_000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), every);
    return () => window.clearInterval(t);
  }, [every]);
  return now;
}

/** "4 min ago", with the exact UTC time on hover; the UTC time itself before the browser knows the time. */
export function Since({ iso, now }: { iso: string; now: number | null }) {
  return (
    <time dateTime={iso} title={whenUtc(iso)}>
      {now ? sinceText(iso, now) : whenUtc(iso)}
    </time>
  );
}

/** A transaction, linked to BscScan. */
export function TxLink({ tx, label }: { tx: string; label?: string }) {
  return (
    <a className="ap-tx" href={txUrl(tx)} target="_blank" rel="noreferrer">
      {/* A hash is set in mono; a word is not. */}
      {label ? <span>{label}</span> : <span className="k-mono">{shortHex(tx)}</span>}
      {/* Said to a screen reader, which hears only a short hash otherwise (R1b rank 13). */}
      <span className="k-sr">{label ? " on BscScan, opens in a new tab" : ", a transaction on BscScan, opens in a new tab"}</span>
      <ExternalLink size={12} aria-hidden="true" />
    </a>
  );
}

/**
 * An address that never breaks badly: when space runs out it loses its
 * middle, never its last characters, and copying it still copies all of it.
 */
export function Addr({ address }: { address: string }) {
  return (
    <span className="ap-addr k-mono" title={address}>
      <span className="ap-addr__head">{address.slice(0, -6)}</span>
      <span className="ap-addr__tail">{address.slice(-6)}</span>
    </span>
  );
}

/**
 * A source the app could not read: said as not read, with why, and a way to
 * try again. Never shown as nothing. A press says it is reading until the
 * answer comes back (this unmounts, or `why` changes) or 15 s pass: "Read
 * again" used to leave the same words on screen, so a retry looked like
 * nothing happened.
 */
export function Unread({ what, why, onRetry }: { what: string; why: string; onRetry?: () => void }) {
  const [reading, setReading] = useState(false);
  useEffect(() => setReading(false), [why]);
  useEffect(() => {
    if (!reading) return;
    const t = window.setTimeout(() => setReading(false), 15_000);
    return () => window.clearTimeout(t);
  }, [reading]);
  return (
    <div className="ap-unread" role="status">
      <p>
        <strong>{what} not read.</strong> {why}
      </p>
      {onRetry ? (
        <button
          type="button"
          className="k-btn k-btn--sm k-btn--ghost"
          aria-disabled={reading || undefined}
          onClick={() => {
            if (reading) return;
            setReading(true);
            onRetry();
          }}
        >
          <RotateCw size={14} aria-hidden="true" className={reading ? "ap-spin" : undefined} /> {reading ? "Reading again…" : "Read again"}
        </button>
      ) : null}
    </div>
  );
}

/** How an agent of yours is drawn: its pose from its own record, as the live crew board draws ours. */
export function drawnOf(a: YourAgent): CharacterState {
  if (a.kind === "hire") return a.hires?.latest.completed ? "delivered" : "dozing";
  if (a.group === "stopped") return "dozing";
  if (a.pose === "failed") return "failed";
  if (a.pose === "asleep") return "dozing";
  return "awake";
}
