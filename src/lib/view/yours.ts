/**
 * A person's own agents and what needs them, from what the app reads about
 * their wallet: the agents on their leash (with each one's runs) and the
 * agents they hired. Pure, so the app's sidebar, its sections and the tests
 * read the same answer.
 *
 *   agentsOf   one row per agent: its face, its pose from its own record
 *              (lib/live/crew), why, and which group it belongs to
 *   needsOf    what needs the person, most urgent first: a loan near the
 *              line, an agent that failed to act or is blocked, a leash
 *              about to end
 *   activityOf every turn their agents took, every hire, every leash they
 *              granted or revoked and the money they moved for it, newest
 *              first, each with its transaction
 *
 * Nothing is said that the records do not show; an unread source is left
 * out and named by the caller, never counted as nothing.
 */

import { crewState, type CrewRun, type CrewState } from "@/lib/live/crew";
import { LEASH_CADENCE_MIN } from "@/lib/leash/cadence";
import { HF_BANDS } from "@/lib/diagnose/bands";
import { agentLabel, amountText, numberText, tokenOf } from "./desk";
import { formatUnits } from "viem";
import { shortHex, whenUtc } from "./format";
import { RELAY_PER_DAY } from "@/lib/leash/relay-fee";
import type { EscrowItem } from "./escrow";
import { needOf } from "@/lib/scenes/state";

/** A leash as GET /api/leash serves it. */
export interface LeashIn {
  id: string;
  wallet: string;
  slug: string;
  owner: string | null;
  dailyUsdt: string;
  expiry: number;
  grantedAt: string;
  revokedAt: string | null;
  /** The transactions that granted and revoked it, when the chain showed them. */
  grantTx?: string | null;
  revokeTx?: string | null;
  /** The USDT the wallet approved Venus to take, read from the chain when the grant was recorded; null when not read or older than the record. */
  budgetUsdt?: string | null;
  agent?: string;
  runs: { at: string; outcome: string; reason: string; readings: Record<string, unknown>; txs: { step: string; tx: string }[] }[];
}

/** A hire as GET /api/v1/wallets/{a}/hires serves it. */
export interface HireIn {
  kind: string;
  agentId: string;
  agentName: string | null;
  category: string | null;
  tx: string | null;
  amount: string | null;
  asset: string | null;
  completed: boolean;
  onChain: boolean;
  at: string | null;
  sponsored: boolean;
  /** An escrowed job's number on the kernel, or a job's number on the market contract. */
  jobId?: string | null;
  /** The contract that holds it, for a job with no transaction on record. */
  contract?: string | null;
}

/** A raw token amount in the token's own unit ("5 USDT"), or null when it is not a number. */
function tokenAmount(raw: string, asset: string | null): string | null {
  try {
    const t = tokenOf(asset);
    return `${numberText(Number(formatUnits(BigInt(raw), t.decimals)))} ${t.symbol}`;
  } catch {
    return null;
  }
}
/** Money moved for a leash, as GET /api/leash serves it (lib/leash/moves). */
export interface MoveIn {
  tx: string;
  kind: "fund" | "withdraw";
  from: string;
  to: string;
  /** The token's address, or "bnb". */
  token: string;
  amount: string;
  at: string;
}

/** A passkey wallet of the person's, as the desk read it: its BNB (for the agent's relay fees) and what it holds in dollars. Null where not read. */
export interface WalletFunds {
  address: string;
  bnb: number | null;
  usd: number | null;
  /** What a withdrawal can take back: its worth less the BNB a withdrawal leaves to pay its relay. Falls back to usd. */
  backUsd?: number | null;
}

/** An escrowed job of the person's that the kernel shows past its deadline and still funded: their money waits to be taken back. */
export interface RefundDue {
  jobId: string;
  agentId: string;
  agentName: string | null;
  /** What it holds, raw, with its token, for lib/view/desk amountText. */
  budget: string;
  asset: string | null;
}

/** Our agents that go on a person's leash, by slug. */
const LEASHED: Record<string, { tokenId: string; name: string; job: string }> = {
  "guard-1": { tokenId: "344123", name: "Guard-1", job: "health-factor" },
  "yield-1": { tokenId: "344122", name: "Yield-1", job: "yield-optimisation" },
};
const OURS = new Set(["344119", "344121", "344122", "344123"]);

export type AgentGroup = "working" | "needs" | "idle" | "stopped";

export interface YourAgent {
  /** The app's address for it: leash.<slug>.<wallet> or hire.<tokenId>. */
  ref: string;
  /** On the person's leash, hired by them, or one of our own four at work on our demo account (house). */
  kind: "leash" | "hire" | "house";
  slug: string | null;
  tokenId: string | null;
  name: string;
  job: string | null;
  ours: boolean;
  group: AgentGroup;
  /** Its crew pose, or for a hired agent "asleep" between hires. */
  pose: CrewState["pose"] | "needs-you";
  poseWord: string;
  why: string;
  lastAt: string | null;
  nextDue: string | null;
  state: CrewState | null;
  /** For a leash: its wallet, daily cap, and end. For a hire: how many and the latest. */
  leash?: { id: string; wallet: string; dailyUsdt: string; budgetUsdt: string | null; expiry: number; revoked: boolean; revokedAt: string | null; revokeTx: string | null; runs: CrewRun[] };
  hires?: { count: number; latest: HireIn };
  /** For one of ours on the demo account: its turns, newest first, and whether we paused it. */
  house?: { runs: CrewRun[]; paused: boolean };
  /** Its newest turn that sent something: what its scene replays once when it is opened, so a quiet agent still shows its work. */
  lastAction?: CrewRun | null;
}

/** A leash run as the crew reducer reads it: a run that would have acted is a dry one. */
export function crewRunOf(r: LeashIn["runs"][number]): CrewRun {
  const outcome = (["nothing", "acted", "would-act", "partial", "skipped", "failed"].includes(r.outcome) ? r.outcome : "nothing") as CrewRun["outcome"];
  return { at: r.at, mode: outcome === "would-act" ? "dry" : "live", outcome, reason: r.reason, readings: r.readings ?? {}, txs: r.txs ?? [] };
}

/** A live turn that sent something. */
const sent = (r: CrewRun): boolean => r.mode === "live" && (r.outcome === "acted" || r.outcome === "partial") && r.txs.length > 0;

const POSE_WORD: Record<YourAgent["pose"], string> = { "on-duty": "On duty", alarmed: "Alarm", failed: "Failed", asleep: "Asleep", "needs-you": "Needs you" };

/** One of our own four, as GET /api/v1/agents/{slug}/runs serves it: it acts on our demo account through sessions its owner granted. */
export interface HouseIn {
  slug: string;
  tokenId: string;
  name: string;
  job: string;
  cadenceMin: number | null;
  paused: { reason: string } | null;
  /** Newest first. */
  runs: CrewRun[];
  /** Its newest turn that sent something, however far back (the runs API's lastAction); null when it never has or it was not read. */
  lastAction?: CrewRun | null;
}

/** Our four, by the slug their turns are recorded under. */
export const HOUSE_CREW = [
  { slug: "guard-1", tokenId: "344123", name: "Guard-1", job: "health-factor" },
  { slug: "range-1", tokenId: "344119", name: "Range-1", job: "rebalancing" },
  { slug: "yield-1", tokenId: "344122", name: "Yield-1", job: "yield-optimisation" },
  { slug: "grid-1", tokenId: "344121", name: "Grid-1", job: "grid-trading" },
] as const;

/** Our own agents at work on our demo account, each as its record stands: a limit only its owner can lift puts it in Needs you; a pause stops it. */
export function houseAgentsOf(list: HouseIn[], now: number): YourAgent[] {
  return list.map((h) => {
    const state = crewState({ slug: h.slug, cadenceMin: h.cadenceMin, paused: h.paused, runs: h.runs, now });
    const latest = h.runs[0] ?? null;
    const need = !h.paused && latest ? needOf(latest) : null;
    const pose: YourAgent["pose"] = need ? "needs-you" : state.pose;
    return {
      ref: `house.${h.slug}`,
      kind: "house" as const,
      slug: h.slug,
      tokenId: h.tokenId,
      name: h.name,
      job: h.job,
      ours: true,
      group: h.paused ? ("stopped" as const) : pose === "needs-you" || pose === "failed" ? ("needs" as const) : ("working" as const),
      pose,
      poseWord: h.paused ? "Paused" : state.late ? "Late" : POSE_WORD[pose],
      why: state.why,
      lastAt: state.lastAt,
      nextDue: h.paused ? null : state.nextDue,
      state,
      house: { runs: h.runs, paused: Boolean(h.paused) },
      lastAction: h.runs.find(sent) ?? h.lastAction ?? null,
    };
  });
}

/** What one of ours at work on the demo account needs from its owner: the limit in its own record's words. */
export function houseNeedsOf(agents: YourAgent[]): NeedItem[] {
  return agents.flatMap((a) => {
    const latest = a.kind === "house" && a.pose === "needs-you" ? a.house?.runs[0] : undefined;
    const need = latest ? needOf(latest) : null;
    if (!need) return [];
    const plain = plainLimit(a.name, need.limit);
    return [{ id: `${a.ref}.need`, rank: 3, tone: "warn" as const, title: plain.title, detail: plain.detail, more: latest!.reason, action: { label: `Open ${a.name}`, href: `/app/agents/${encodeURIComponent(a.ref)}` }, agentRef: a.ref }];
  });
}

export function agentsOf(input: { leashes: LeashIn[]; hires: HireIn[]; house?: HouseIn[]; now: number }): YourAgent[] {
  const out: YourAgent[] = houseAgentsOf(input.house ?? [], input.now);
  for (const l of input.leashes) {
    const who = LEASHED[l.slug];
    if (!who) continue;
    const runs = l.runs.map(crewRunOf);
    const state = crewState({
      slug: l.slug,
      cadenceMin: (LEASH_CADENCE_MIN as Record<string, number>)[l.slug] ?? null,
      paused: null,
      session: { expiry: l.expiry, revokedAt: l.revokedAt },
      runs,
      now: input.now,
    });
    const stopped = Boolean(l.revokedAt) || l.expiry * 1000 <= input.now;
    // Only an agent that could not act, or is blocked, needs the person; a leash ending soon is on Needs you, but its agent is still on duty.
    const need = needOfLeash(l, input.now);
    const blocked = need !== null && need.rank <= 3;
    // A stopped leash is drawn stopped: never on duty or acting, whatever its last turn was.
    const pose: YourAgent["pose"] = stopped ? "asleep" : blocked ? "needs-you" : state.pose;
    out.push({
      ref: `leash.${l.slug}.${l.wallet.toLowerCase()}`,
      kind: "leash",
      slug: l.slug,
      tokenId: who.tokenId,
      name: who.name,
      job: who.job,
      ours: true,
      group: stopped ? "stopped" : pose === "needs-you" || pose === "failed" ? "needs" : "working",
      pose,
      poseWord: stopped ? (l.revokedAt ? "Revoked" : "Ended") : POSE_WORD[pose],
      why: l.revokedAt ? `You revoked its leash on ${whenUtc(l.revokedAt)}. It can no longer act on this wallet.` : stopped ? "Its leash ended. It can no longer act on this wallet." : state.why,
      lastAt: state.lastAt,
      nextDue: stopped ? null : state.nextDue,
      state: stopped ? { ...state, pose: "asleep", nextDue: null } : state,
      leash: { id: l.id, wallet: l.wallet, dailyUsdt: l.dailyUsdt, budgetUsdt: l.budgetUsdt ?? null, expiry: l.expiry, revoked: Boolean(l.revokedAt), revokedAt: l.revokedAt, revokeTx: l.revokeTx ?? null, runs },
      lastAction: runs.find(sent) ?? null,
    });
  }
  // Hired agents: one row each, newest hire first; a hire is a finished job, so they rest between hires.
  const byAgent = new Map<string, HireIn[]>();
  for (const h of input.hires) {
    if (h.sponsored || !h.agentId) continue;
    byAgent.set(h.agentId, [...(byAgent.get(h.agentId) ?? []), h]);
  }
  const hired = [...byAgent.entries()].map(([tokenId, list]) => {
    const sorted = [...list].sort((a, b) => Date.parse(b.at ?? "0") - Date.parse(a.at ?? "0"));
    const latest = sorted[0]!;
    // One name per agent across the site (lib/view/desk agentLabel): ours by our short name, others by their own.
    const name = agentLabel(tokenId, latest.agentName ?? list.find((h) => h.agentName)?.agentName ?? null).name;
    const agent: YourAgent = {
      ref: `hire.${tokenId}`,
      kind: "hire",
      slug: null,
      tokenId,
      name,
      job: latest.category,
      ours: OURS.has(tokenId),
      group: "idle",
      pose: "asleep",
      poseWord: "Between hires",
      why: `${list.length === 1 ? "Hired once" : `Hired ${list.length} times`}${latest.completed ? ", and it delivered" : ""}.`,
      lastAt: latest.at,
      nextDue: null,
      state: null,
      hires: { count: list.length, latest },
    };
    return agent;
  });
  hired.sort((a, b) => Date.parse(b.lastAt ?? "0") - Date.parse(a.lastAt ?? "0"));
  // One agent, one row: an agent on the person's leash that they also hired keeps its leash row, which carries the hires.
  const onLeash = new Map(out.map((a) => [a.tokenId, a]));
  const apart = hired.filter((h) => {
    const host = h.tokenId ? onLeash.get(h.tokenId) : undefined;
    if (!host) return true;
    host.hires = h.hires;
    return false;
  });
  return [...out, ...apart];
}

/** The agent a ref names, a hire's ref included when that agent's row is its leash (agentsOf folds them together). */
export function agentByRef(agents: YourAgent[], ref: string): YourAgent | null {
  const exact = agents.find((a) => a.ref === ref);
  if (exact) return exact;
  const hire = /^hire\.(\d+)$/.exec(ref);
  return hire ? (agents.find((a) => a.tokenId === hire[1]) ?? null) : null;
}

/** Whether an activity row belongs to this agent: its own turns, and its hires when they were folded into its leash row. */
export function rowIsOf(a: YourAgent, r: { agentRef: string }): boolean {
  return r.agentRef === a.ref || (a.tokenId !== null && r.agentRef === `hire.${a.tokenId}`);
}

/* ----------------------------------------------------------- needs you */

export interface NeedItem {
  id: string;
  /** Lower is more urgent. */
  rank: number;
  tone: "danger" | "warn" | "info";
  title: string;
  detail: string;
  action: { label: string; href: string } | null;
  agentRef?: string;
  /** The agent's own record, word for word, for whoever wants the detail behind the plain sentence. */
  more?: string;
}

/**
 * A limit an agent stopped at, in its owner's words: what happened, and what
 * it means for them. The record's own sentence stays one tap away (`more`).
 * Pure, for tests.
 */
export function plainLimit(name: string, limit: string): { title: string; detail: string } {
  const cap = /lifetime (USDT|WBNB) cap is spent \(([\d.]+) of ([\d.]+)\)/i.exec(limit);
  if (cap) return { title: `${name} has used its whole ${cap[1].toUpperCase()} spending cap (${cap[2]} of ${cap[3]})`, detail: "It cannot put the position back in range until its owner gives it a new cap." };
  if (/allowance for RecipientBound is used up/i.test(limit)) return { title: `${name} has no allowance left to spend`, detail: "It cannot act until its owner approves more." };
  const daily = /Its ([\d.]+) USDT daily repay cap is used/i.exec(limit);
  if (daily) return { title: `${name} has used today's ${daily[1]} USDT repay cap`, detail: "It repays again tomorrow, or sooner if its owner raises the cap." };
  if (/no USDT to repay with/i.test(limit)) return { title: `${name} has no USDT to repay with`, detail: "It repays as soon as USDT reaches the account." };
  if (/has not approved Venus/i.test(limit)) return { title: `${name} cannot repay yet`, detail: "The wallet has not let Venus take its USDT. One approval fixes it." };
  return { title: `${name} is stopped by a limit`, detail: `${limit}. It cannot act until its owner lifts it.` };
}

const NAME: Record<string, string> = { "guard-1": "Guard-1", "yield-1": "Yield-1" };

/** The one thing a single leash needs, if anything: it failed to act, it is blocked, or it is about to end. Said to the owner, or of the owner while `watching` (R1b rank 28). */
function needOfLeash(l: LeashIn, now: number, watching = false): NeedItem | null {
  if (l.revokedAt || l.expiry * 1000 <= now) return null;
  const ref = `leash.${l.slug}.${l.wallet.toLowerCase()}`;
  const name = NAME[l.slug] ?? l.slug;
  const latest = l.runs[0];
  if (latest && latest.outcome === "failed") {
    return { id: `failed.${l.id}`, rank: 2, tone: "danger", title: `${name} could not act on ${watching ? "this" : "your"} wallet`, detail: latest.reason, action: { label: "See why", href: `/app/agents/${encodeURIComponent(ref)}` }, agentRef: ref };
  }
  if (latest && (latest.readings?.blocked === "allowance" || /\ballowance\b|\bnot approved\b|needs an approval/i.test(latest.reason))) {
    return { id: `blocked.${l.id}`, rank: 3, tone: "warn", title: `${name} needs an approval to act`, detail: latest.reason, action: { label: "See what it needs", href: `/app/agents/${encodeURIComponent(ref)}` }, agentRef: ref };
  }
  const left = l.expiry * 1000 - now;
  if (left < 72 * 3_600_000) {
    const hours = Math.max(1, Math.round(left / 3_600_000));
    return { id: `ending.${l.id}`, rank: 5, tone: "info", title: `${name}'s leash ends in ${hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} days`}`, detail: watching ? "After that it stops acting on this wallet. Only its owner can renew it." : "After that it stops acting on your wallet. Renewing keeps the same limits, and you sign it.", action: { label: "Renew", href: `/leash?agent=${l.slug}` }, agentRef: ref };
  }
  return null;
}

/**
 * What a passkey wallet needs: BNB for the relay running out under a live
 * leash (the agent cannot pay for its next turn), or money left in one no
 * agent works on any more (nothing will use it; withdraw it). A wallet whose
 * balance was not read says nothing, rather than a guess. Pure, for tests.
 */
export function walletNeedsOf(leashes: LeashIn[], wallets: WalletFunds[], now: number, watching = false): NeedItem[] {
  const out: NeedItem[] = [];
  for (const w of wallets) {
    const a = w.address.toLowerCase();
    const on = leashes.filter((l) => l.wallet.toLowerCase() === a);
    const live = on.filter((l) => !l.revokedAt && l.expiry * 1000 > now);
    if (live.length && w.bnb !== null) {
      // The relay's daily allowance of each live leash on this wallet, as its policy grants it.
      const perDay = live.reduce((t, l) => t + Number(RELAY_PER_DAY[l.slug as keyof typeof RELAY_PER_DAY] ?? 0n) / 1e18, 0);
      const daysLeft = Math.max(...live.map((l) => (l.expiry * 1000 - now) / 86_400_000));
      if (perDay > 0 && w.bnb < perDay * Math.min(daysLeft, 2)) {
        const names = live.map((l) => LEASHED[l.slug]?.name ?? l.slug).join(" and ");
        const days = w.bnb / perDay;
        const ref = `leash.${live[0]!.slug}.${a}`;
        out.push({
          id: `gas.${a}`,
          rank: days < 1 ? 2 : 3,
          tone: days < 1 ? "danger" : "warn",
          title: days < 1 ? `${names} cannot pay for its next turn` : `${names} runs out of BNB for the relay in about ${Math.max(1, Math.floor(days))} ${Math.floor(days) === 1 ? "day" : "days"}`,
          detail: `${watching ? "The" : "Your"} passkey wallet ${shortHex(a)} holds ${w.bnb.toFixed(4)} BNB, and each day of turns costs up to ${perDay.toFixed(4)} BNB. Without it, the agent stops acting.`,
          action: { label: "Add BNB", href: `/leash?agent=${live[0]!.slug}` },
          agentRef: ref,
        });
      }
    }
    // Only what Withdraw can actually take back: the BNB it leaves to pay its own relay is not asked about.
    const back = w.backUsd !== undefined ? w.backUsd : w.usd;
    if (!live.length && on.length && back !== null && back >= 0.01) {
      out.push({
        id: `left.${a}`,
        rank: 6,
        tone: "info",
        title: `$${back.toFixed(2)} is left in ${watching ? "the" : "your"} passkey wallet ${shortHex(a)}`,
        detail: watching ? "No agent works there any more, so nothing will use it. Only its owner can withdraw it." : "No agent works there any more, so nothing will use it. Withdraw it to your own wallet.",
        action: { label: "Withdraw it", href: `/leash?agent=${on[0]!.slug}` },
      });
    }
  }
  return out;
}

export function needsOf(input: { leashes: LeashIn[]; venus: { healthFactor?: number | null; borrowUsd?: number | null; collateralUsd?: number | null } | null; refunds?: RefundDue[]; wallets?: WalletFunds[]; now: number; watching?: boolean }): NeedItem[] {
  const out: NeedItem[] = [];
  // Someone else's wallet, watched: each need is said of its owner, never to the watcher as "your" (R1b rank 28).
  const w = input.watching === true;
  out.push(...walletNeedsOf(input.leashes, input.wallets ?? [], input.now, w));
  const hf = input.venus?.healthFactor;
  if (typeof hf === "number" && hf < HF_BANDS.thin) {
    const guarded = input.leashes.some((l) => l.slug === "guard-1" && !l.revokedAt && l.expiry * 1000 > input.now);
    out.push({
      id: "venus.hf",
      rank: hf < HF_BANDS.danger ? 0 : 1,
      tone: hf < HF_BANDS.danger ? "danger" : "warn",
      title: `${w ? "Its" : "Your"} Venus loan ${hf < HF_BANDS.danger ? "can be liquidated" : "is close to the line"}: health factor ${hf.toFixed(2)}`,
      detail: hf < HF_BANDS.danger ? "One ordinary price move liquidates it. Repaying a little, or adding collateral, moves it back." : `A fall of a third or less in ${w ? "its" : "your"} collateral's price would liquidate it.`,
      action: guarded ? { label: w ? "See the loan" : "See your loan", href: "/app/funds" } : { label: "Protect it with Guard-1", href: "/leash?agent=guard-1" },
    });
  }
  for (const l of input.leashes) {
    const n = needOfLeash(l, input.now, w);
    if (n) out.push(n);
  }
  for (const r of input.refunds ?? []) {
    const amount = amountText(r.budget, r.asset);
    const who = agentLabel(r.agentId, r.agentName).name;
    out.push({
      id: `refund.${r.jobId}`,
      rank: 4,
      tone: "warn",
      title: `A refund is ${w ? "due to its owner" : "yours to claim"}${amount ? `: ${amount.main}${amount.token ? ` ${amount.token}` : ""}` : ""} from ${who}`,
      detail: w ? `Escrowed job #${r.jobId} passed its deadline without a delivery, so the escrow holds the money for its owner to take back.` : `Escrowed job #${r.jobId} passed its deadline without a delivery, so the escrow holds your money for you to take back. Claiming it is a transaction you sign.`,
      action: { label: "Claim it", href: "/app/agents#hires" },
      agentRef: `hire.${r.agentId}`,
    });
  }
  return out.sort((a, b) => a.rank - b.rank);
}

/* ------------------------------------------------------------ activity */

export interface ActivityRow {
  id: string;
  at: string;
  kind: "run" | "hire" | "leash" | "move";
  /** For a hire, its kind (paid-call, escrow-job, market-job). */
  hireKind?: string;
  agentRef: string;
  agentName: string;
  tokenId: string | null;
  job: string | null;
  /** How it went: acted, checked (nothing to do), dry (would have acted), skipped, failed, or a hire. */
  tone: "acted" | "checked" | "dry" | "skipped" | "failed" | "hired" | "granted" | "revoked" | "moved";
  word: string;
  /** The run's own recorded reason, or what became of the hire. */
  text: string;
  /** For a hire, whether it was delivered; null for a run. */
  done: boolean | null;
  /** A check folded together with the earlier ones in a row like it (lib/view/yours foldChecks): how many in all. */
  repeats?: number;
  /** The fold reaches the oldest turn read for that agent: there may be more before it, so the count is "its last N", not a total. */
  toEnd?: boolean;
  /** What a hire paid, raw, for lib/view/desk amountText; null for a run. */
  amount: { raw: string; asset: string | null } | null;
  txs: { step: string; tx: string }[];
}

const RUN_WORD: Record<CrewRun["outcome"], string> = { nothing: "Checked", acted: "Acted", partial: "Acted in part", "would-act": "Would have acted", skipped: "Skipped", failed: "Failed" };
const RUN_TONE: Record<CrewRun["outcome"], ActivityRow["tone"]> = { nothing: "checked", acted: "acted", partial: "acted", "would-act": "dry", skipped: "skipped", failed: "failed" };
const HIRE_WORD: Record<string, string> = { "paid-call": "Paid call", "market-job": "Job with capital", "escrow-job": "Escrowed job" };

/** What became of a hire, as its record says it. */
function hireText(h: HireIn): string {
  if (h.kind === "paid-call") return h.completed ? "It answered." : "It did not answer.";
  if (h.kind === "market-job") return h.completed ? "It ran its full term." : "Not finished.";
  return h.completed ? "It delivered." : "Not delivered.";
}

/**
 * Checks in a row from one agent that found nothing to do read as one line:
 * "Checked 6 times", newest reason first. Actions, failures and hires stay
 * one line each, so the few things that happened are not buried under looks.
 */
export function foldChecks(rows: ActivityRow[]): ActivityRow[] {
  const out: ActivityRow[] = [];
  // Each agent's open run of checks, so two agents looking in turn still fold, each into its own line.
  const open = new Map<string, ActivityRow>();
  for (const r of rows) {
    if (r.tone === "checked") {
      const held = open.get(r.agentRef);
      if (held) {
        held.repeats = (held.repeats ?? 1) + 1;
        continue;
      }
      const row = { ...r };
      out.push(row);
      open.set(r.agentRef, row);
      continue;
    }
    // Anything else that agent did ends its run of checks.
    open.delete(r.agentRef);
    out.push({ ...r });
  }
  // A run of checks still open at the end reaches the oldest turn read for its agent: only a page of turns was read.
  for (const row of open.values()) if ((row.repeats ?? 1) > 1) row.toEnd = true;
  return out;
}

/**
 * Every turn the agents on the person's leash took, and every hire they
 * made, newest first. A sponsored hire (one we paid for) is not theirs and
 * is left out, as agentsOf leaves it out.
 */
export function activityOf(input: { leashes: LeashIn[]; hires: HireIn[]; house?: HouseIn[]; moves?: MoveIn[]; escrow?: EscrowItem[]; now?: number }): ActivityRow[] {
  const rows: ActivityRow[] = [];
  const now = input.now ?? Date.now();
  const escrowBy = new Map((input.escrow ?? []).map((e) => [e.jobId, e]));
  // Which agent works on a passkey wallet, for a move to or from it.
  const agentOn = new Map<string, { slug: string; name: string }>();
  for (const l of input.leashes) {
    const who = LEASHED[l.slug];
    if (!who) continue;
    const ref = `leash.${l.slug}.${l.wallet.toLowerCase()}`;
    agentOn.set(l.wallet.toLowerCase(), { slug: l.slug, name: who.name });
    const base = { agentRef: ref, agentName: who.name, tokenId: who.tokenId, job: who.job, done: null, amount: null, kind: "leash" as const };
    // The grant, at the moment it was kept, with the limits it was granted with.
    rows.push({
      ...base,
      id: `grant.${l.id}.${l.grantedAt}`,
      at: l.grantedAt,
      tone: "granted",
      word: "Leash granted",
      text: `You let ${who.name} act on your passkey wallet ${shortHex(l.wallet)}: up to ${l.dailyUsdt} USDT a day, until ${whenUtc(new Date(l.expiry * 1000).toISOString(), now)}.`,
      txs: l.grantTx ? [{ step: "grant", tx: l.grantTx }] : [],
    });
    if (l.revokedAt) {
      rows.push({
        ...base,
        id: `revoke.${l.id}.${l.revokedAt}`,
        at: l.revokedAt,
        tone: "revoked",
        word: "Leash revoked",
        text: `You ended ${who.name}'s leash on ${shortHex(l.wallet)}. It can no longer act there.`,
        txs: l.revokeTx ? [{ step: "revoke", tx: l.revokeTx }] : [],
      });
    }
  }
  // Money moved for a leash: one row per transaction, its parts said together ("0.0031 BNB and 5 USDT").
  const byTx = new Map<string, MoveIn[]>();
  for (const m of input.moves ?? []) byTx.set(m.tx, [...(byTx.get(m.tx) ?? []), m]);
  for (const [tx, parts] of byTx) {
    const m = parts[0]!;
    const passkey = m.kind === "fund" ? m.to : m.from;
    const on = agentOn.get(passkey.toLowerCase());
    const who = on ? LEASHED[on.slug] : null;
    // What was sent, as it was sent: "5 USDT and 0.0031 BNB".
    const sums = parts.map((p) => tokenAmount(p.amount, p.token === "bnb" ? null : p.token)).filter((a): a is string => a !== null);
    const what = sums.length ? sums.join(" and ") : "money";
    rows.push({
      id: `move.${tx}`,
      at: m.at,
      kind: "move",
      agentRef: on ? `leash.${on.slug}.${passkey.toLowerCase()}` : "",
      agentName: on ? on.name : "Your passkey wallet",
      tokenId: who?.tokenId ?? null,
      job: who?.job ?? null,
      tone: "moved",
      word: m.kind === "fund" ? "Sent" : "Withdrawn",
      text: m.kind === "fund" ? `You sent ${what} to your passkey wallet ${shortHex(passkey)}${on ? ` for ${on.name} to work with` : ""}.` : `You withdrew ${what} from your passkey wallet ${shortHex(passkey)} to ${shortHex(m.to)}.`,
      done: null,
      amount: null,
      txs: [{ step: m.kind, tx }],
    });
  }
  for (const h of input.house ?? []) {
    for (const r of h.runs) {
      rows.push({ id: `house.${h.slug}.${r.at}`, at: r.at, kind: "run", agentRef: `house.${h.slug}`, agentName: h.name, tokenId: h.tokenId, job: h.job, tone: RUN_TONE[r.outcome] ?? "checked", word: RUN_WORD[r.outcome] ?? "Checked", text: r.reason, done: null, amount: null, txs: r.txs ?? [] });
    }
  }
  for (const l of input.leashes) {
    const who = LEASHED[l.slug];
    if (!who) continue;
    const ref = `leash.${l.slug}.${l.wallet.toLowerCase()}`;
    for (const r of l.runs) {
      const run = crewRunOf(r);
      rows.push({ id: `run.${l.id}.${r.at}`, at: r.at, kind: "run", agentRef: ref, agentName: who.name, tokenId: who.tokenId, job: who.job, tone: RUN_TONE[run.outcome], word: RUN_WORD[run.outcome], text: r.reason, done: null, amount: null, txs: run.txs });
    }
  }
  for (const h of input.hires) {
    if (h.sponsored || !h.agentId || !h.at) continue;
    rows.push({
      id: `hire.${h.kind}.${h.tx ?? h.at}.${h.agentId}`,
      at: h.at,
      kind: "hire",
      agentRef: `hire.${h.agentId}`,
      agentName: agentLabel(h.agentId, h.agentName).name,
      tokenId: h.agentId,
      job: h.category,
      hireKind: h.kind,
      tone: "hired",
      word: HIRE_WORD[h.kind] ?? "Hired",
      // An escrowed job says where its money is now, when the escrow was read; otherwise what the record says.
      text: (h.jobId && escrowBy.get(h.jobId)?.state !== "unread" ? escrowBy.get(h.jobId)?.text : null) ?? hireText(h),
      done: h.completed,
      amount: h.amount ? { raw: h.amount, asset: h.asset } : null,
      txs: h.tx ? [{ step: "payment", tx: h.tx }] : [],
    });
  }
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
