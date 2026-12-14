"use client";

/**
 * Every question a person paid an agent to answer in this browser, from the
 * moment they press Pay to the answer, kept outside any one component.
 *
 * The hire drawer used to hold all of it in its own state, so closing the
 * drawer threw the answer away (the payment went through, the answer was
 * lost), and leaving the page mid-payment did the same. Now the payment and
 * the wait write here; the drawer, the toast that says "Guard-1 answered"
 * (components/hire/AskHost) and the desk read it. Finished ones are kept in
 * localStorage, newest twelve, so an answer is still there after a reload.
 * The same external-store pattern as lib/passkey/session.
 */

import { useSyncExternalStore } from "react";

export type StepState = "todo" | "now" | "done" | "failed" | "skipped";

export interface AskStep {
  key: string;
  label: string;
  state: StepState;
  /** The transaction this step sent, linked the moment its hash exists. */
  tx?: string | null;
  /** A line under it: what it waits on, or why it failed. */
  note?: string | null;
  /** When it started: a wallet step waiting long gets help (components/hire/AskView). */
  since?: number;
  /** A contract call inside a bigger step (escrow's five), shown under "Details". */
  minor?: boolean;
  /** The wallet sent it and its hash is not known yet: no "don't see the request?" help. */
  sent?: boolean;
}

export type AskStatus = "paying" | "working" | "answered" | "failed" | "cancelled" | "lost";

export interface Ask {
  id: string;
  rail: "call" | "escrow";
  agentId: string;
  agentName: string;
  category: string | null;
  /** What was asked, in the person's terms: "Wallet 0xf910…4121". */
  asked: string;
  inputs: Record<string, string>;
  /** The price as shown before paying: "$0.01" and its token. */
  price: { main: string; token: string | null } | null;
  /** How long this agent usually takes, from its record; null when it has none. */
  usualMs: number | null;
  payer: string | null;
  startedAt: number;
  /** When the agent was handed the work (the payment signed, or the escrow funded). */
  workAt: number | null;
  endedAt: number | null;
  steps: AskStep[];
  status: AskStatus;
  answer?: unknown;
  /** The payment's transaction (a call's settlement, or the escrow's funding). */
  tx: string | null;
  jobId: string | null;
  /** Where the money is, always true for the state shown. */
  money: string;
  error: string | null;
  /** An escrowed job as the kernel last read: its status, deadline and the transactions after funding. */
  job?: { status: string; expiredAt: number | null; submittedAt: number | null; submitTx: string | null; settleTx: string | null; verified: boolean | null; deliverableUrl: string | null; disputeSec: number | null; outside: boolean } | null;
  /** The answer has been opened: its toast stays until then. */
  seen: boolean;
  /** False when trying again could pay twice (a batch sent whose result was not read). */
  retryable?: boolean;
  /** What tells our server of a funded job, sent again while the job is not on our books. */
  recordBody?: string;
  /** "Ask again" was pressed on it: the agent's drawer opens on a fresh question, with these inputs. */
  aside?: boolean;
  /** Shown in an open drawer right now, so no toast is needed. */
  inView: boolean;
}

const KEY = "mandate:asks";
const KEEP = 12;
/** An answer larger than this is kept in memory only, not in localStorage. */
const KEEP_BYTES = 40_000;

let asks: Ask[] = [];
let loaded = false;
const watchers = new Set<() => void>();

function load(): void {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as Ask[]) : [];
    // One still paying or working when the page went away: its outcome was not seen here. An escrowed job is read again by its number (AskHost).
    asks = list.map((a) =>
      (a.status === "paying" || a.status === "working") && !(a.rail === "escrow" && a.jobId && a.workAt)
        ? { ...a, status: "lost" as const, money: lostWords(a), steps: a.steps.map((s) => (s.state === "now" ? { ...s, state: "todo" as const } : s)) }
        : a,
    );
  } catch {
    asks = [];
  }
}

function save(): void {
  try {
    const keep = asks
      .filter((a) => a.status !== "paying")
      .slice(0, KEEP)
      .map((a) => (a.answer !== undefined && JSON.stringify(a.answer).length > KEEP_BYTES ? { ...a, answer: undefined } : a));
    window.localStorage.setItem(KEY, JSON.stringify(keep));
  } catch {
    /* private window or full storage: this visit still has them */
  }
}

function changed(): void {
  save();
  watchers.forEach((f) => f());
}

/** Lost track of a payment when the page went away: what is known, and where to look. */
export function lostWords(a: Pick<Ask, "rail" | "agentName" | "tx">): string {
  return a.tx
    ? `The page closed before ${a.agentName} answered. The payment went through; its answer is in Your activity.`
    : "The page closed before the payment finished. If your wallet sent it, it shows in Your activity; nothing else was sent.";
}

export function watch(f: () => void): () => void {
  load();
  watchers.add(f);
  return () => watchers.delete(f);
}

export function all(): Ask[] {
  load();
  return asks;
}

export function get(id: string): Ask | null {
  load();
  return asks.find((a) => a.id === id) ?? null;
}

/** The newest ask to this agent, so reopening its drawer finds what is under way. */
export function latestFor(agentId: string): Ask | null {
  load();
  return asks.find((a) => a.agentId === agentId) ?? null;
}

export function start(a: Omit<Ask, "id" | "startedAt" | "workAt" | "endedAt" | "status" | "tx" | "jobId" | "error" | "seen" | "inView">): Ask {
  load();
  const ask: Ask = { ...a, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, startedAt: Date.now(), workAt: null, endedAt: null, status: "paying", tx: null, jobId: null, error: null, seen: false, inView: true };
  asks = [ask, ...asks.filter((x) => !(x.agentId === a.agentId && (x.status === "failed" || x.status === "cancelled") && x.seen))];
  changed();
  return ask;
}

export function patch(id: string, p: Partial<Ask> | ((a: Ask) => Partial<Ask>)): void {
  load();
  let hit = false;
  asks = asks.map((a) => {
    if (a.id !== id) return a;
    hit = true;
    const next = { ...a, ...(typeof p === "function" ? p(a) : p) };
    const ended = next.status === "answered" || next.status === "failed" || next.status === "cancelled";
    if (ended && next.endedAt === null) next.endedAt = Date.now();
    // It ended while open on screen: the person saw it, so no toast asks them to read it.
    if (ended && next.inView) next.seen = true;
    // Back to paying (a retry): it has not ended.
    if (next.status === "paying") next.endedAt = null;
    return next;
  });
  if (hit) changed();
}

/** One step's state (and its transaction); steps before a step that starts are done. */
export function step(id: string, key: string, state: StepState, extra: { tx?: string | null; note?: string | null; sent?: boolean; label?: string } = {}): void {
  patch(id, (a) => ({
    steps: a.steps.map((s) =>
      s.key === key
        ? {
            ...s,
            state,
            ...(state === "now" && s.state !== "now" ? { since: Date.now(), sent: false } : {}),
            ...(extra.tx !== undefined ? { tx: extra.tx } : {}),
            ...(extra.note !== undefined ? { note: extra.note } : {}),
            ...(extra.sent !== undefined ? { sent: extra.sent } : {}),
            ...(extra.label !== undefined ? { label: extra.label } : {}),
          }
        : s,
    ),
  }));
}

export function seen(id: string): void {
  patch(id, { seen: true });
}

export function inView(id: string, v: boolean): void {
  const a = get(id);
  if (a && a.inView !== v) patch(id, { inView: v, ...(v && (a.status === "answered" || a.status === "failed") ? { seen: true } : {}) });
}

/** Done with on screen: the agent's drawer opens on a new question next time, filled with what this one asked. */
export function setAside(id: string): void {
  patch(id, { aside: true, seen: true });
}

export function forget(id: string): void {
  asks = asks.filter((a) => a.id !== id);
  changed();
}

const serverEmpty: Ask[] = [];

/** Every ask, newest first, kept in step with the store. */
export function useAsks(): Ask[] {
  return useSyncExternalStore(watch, all, () => serverEmpty);
}

export function useAsk(id: string | null): Ask | null {
  const list = useAsks();
  return id ? (list.find((a) => a.id === id) ?? null) : null;
}
