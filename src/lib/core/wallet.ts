/**
 * The wallet's core: one wallet and the agents at work on it, as one picture
 * the app draws live (components/core). Pure, so the stage, the cards and
 * the tests read the same answer from the same records.
 *
 *   accountOf   what the wallet holds, by where it sits: idle in the wallet,
 *               on Venus (collateral less what it owes), in PancakeSwap
 *               positions at the pool's own price. A part not read is null
 *               and the total is then null too: never a sum with a hole.
 *   agentsOn    every agent on the wallet, at the place it works (Venus,
 *               the pool, or the market for one hired by the job), with the
 *               reading it watches, its next look, its cap, and the series
 *               of that reading over its recorded turns.
 *   eventsOf    every turn and hire as an event the stage plays: a look, an
 *               action that moved money (and which way), a failure, a hire.
 *
 * Nothing here is invented: every figure is a value a turn recorded or the
 * chain check read, and an unread one stays null.
 */

import type { CrewRun } from "@/lib/live/crew";
import { bnbAtTick } from "@/lib/scenes/inputs";
import { needOf } from "@/lib/scenes/state";
import type { HireIn, YourAgent } from "@/lib/view/yours";
import { tokenOf } from "@/lib/view/desk";

export type CoreJob = "guard" | "range" | "yield" | "grid";
/** Where an agent works: the loan market, the liquidity pool, or the market it was hired from. */
export type CoreNode = "venus" | "pool" | "market";

const JOB_OF: Record<string, CoreJob> = { "health-factor": "guard", rebalancing: "range", "yield-optimisation": "yield", "grid-trading": "grid" };
export const jobOf = (job: string | null | undefined): CoreJob | null => (job ? (JOB_OF[job] ?? null) : null);

/** The wallet check as the app reads it (components/app/AppData WalletCheck), structurally. */
export interface CheckIn {
  blockNumber: string | null;
  venus: { healthFactor?: number | null; collateralUsd?: number; borrowUsd?: number; suppliedUsd?: number; active?: boolean } | null;
  positions: { tokenId: string; symbol0: string | null; symbol1: string | null; tickLower: number; tickUpper: number; tick: number | null; inRange: boolean | null; closed: boolean; liquidity?: string; decimals0?: number | null; decimals1?: number | null }[];
  idle: { holdings: { symbol: string; amount: number; usd: number }[]; totalUsd: number; bnbUsd: number } | null;
  unread: string[];
  /** Present when the person's wallets are read as one (lib/core/checks mergeChecks). */
  wallets?: { address: string; label: string; who: string[]; state: "ok" | "loading" | "unread" }[];
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const pair = (v: unknown): [number, number] | null => {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const a = num(v[0]);
  const b = num(v[1]);
  return a === null || b === null ? null : [a, b];
};

// ---------------------------------------------------------------- the money

/**
 * A concentrated-liquidity position's two amounts, in raw token units, from
 * its liquidity and the pool's tick (the Uniswap v3 formulas PancakeSwap v3
 * uses). Fees not yet collected are not in it.
 */
export function positionAmounts(liquidity: number, tick: number, lower: number, upper: number): { a0: number; a1: number } {
  const sa = Math.pow(1.0001, lower / 2);
  const sb = Math.pow(1.0001, upper / 2);
  if (tick < lower) return { a0: (liquidity * (sb - sa)) / (sa * sb), a1: 0 };
  if (tick >= upper) return { a0: 0, a1: liquidity * (sb - sa) };
  const sp = Math.pow(1.0001, tick / 2);
  return { a0: (liquidity * (sb - sp)) / (sp * sb), a1: liquidity * (sp - sa) };
}

/** BNB's price in USDT at a tick of a USDT/WBNB pool, and whether a position is that pair (the only one we price here). */
const isBnbUsdt = (p: CheckIn["positions"][number]) => p.symbol0 === "USDT" && (p.symbol1 === "WBNB" || p.symbol1 === "BNB");

export interface CorePosition {
  id: string;
  /** Its range in BNB's price, low to high. */
  lo: number;
  hi: number;
  inRange: boolean | null;
  /** What it holds at the pool's price now, fees left out; null when its pair or liquidity was not read. */
  usd: number | null;
}

export interface CoreAccount {
  /** Everything, read: idle, plus what is on Venus less debt, plus positions. Null when any part was not read. */
  valueUsd: number | null;
  idleUsd: number | null;
  collateralUsd: number | null;
  /** Supplied to Venus outside the collateral markets: earning, nothing borrowed against it. */
  suppliedUsd: number | null;
  borrowUsd: number | null;
  poolUsd: number | null;
  /** A wallet of the person's still being read: the total waits for it. */
  reading: boolean;
  /** The person's wallets, when more than one is read as one. */
  wallets: NonNullable<CheckIn["wallets"]>;
  holdings: { symbol: string; amount: number; usd: number }[];
  /** BNB's price the check read (from the wallet's idle holdings, else the pool). */
  bnbUsd: number | null;
  block: string | null;
  unread: string[];
}

export interface CorePool {
  /** BNB's price in USDT at the pool's tick now. */
  price: number | null;
  positions: CorePosition[];
}

export interface CoreVenus {
  /** Null: the wallet owes nothing, so there is no health factor to guard. */
  hf: number | null;
  collateralUsd: number;
  borrowUsd: number;
  /** Supplied outside the collateral markets; null when that part was not read. */
  suppliedUsd: number | null;
}

export function poolOf(check: CheckIn | null): CorePool | null {
  if (!check) return null;
  const open = check.positions.filter((p) => !p.closed && isBnbUsdt(p));
  if (!open.length) return null;
  const tick = open.find((p) => typeof p.tick === "number")?.tick ?? null;
  const price = tick === null ? null : bnbAtTick(tick);
  return {
    price,
    positions: open.map((p) => {
      const liq = num(p.liquidity);
      let usd: number | null = null;
      if (liq !== null && p.tick !== null && price !== null) {
        const { a0, a1 } = positionAmounts(liq, p.tick, p.tickLower, p.tickUpper);
        usd = a0 / 10 ** (p.decimals0 ?? 18) + (a1 / 10 ** (p.decimals1 ?? 18)) * price;
      }
      // A higher tick is a lower BNB price: the range's low end is its upper tick.
      return { id: p.tokenId, lo: bnbAtTick(p.tickUpper), hi: bnbAtTick(p.tickLower), inRange: p.inRange, usd };
    }),
  };
}

/** Venus answered, but not with what was supplied outside its collateral markets (lib/diagnose names it "Venus supply"). */
const supplyUnread = (check: CheckIn) => check.unread.some((u) => /venus supply/i.test(u));

export function venusOf(check: CheckIn | null): CoreVenus | null {
  const v = check?.venus;
  if (!v || typeof v.collateralUsd !== "number") return null;
  const borrow = v.borrowUsd ?? 0;
  const supplied = supplyUnread(check!) ? null : (v.suppliedUsd ?? 0);
  return { hf: borrow > 0 && typeof v.healthFactor === "number" ? v.healthFactor : null, collateralUsd: v.collateralUsd, borrowUsd: borrow, suppliedUsd: supplied };
}

export function accountOf(check: CheckIn | null): CoreAccount | null {
  if (!check) return null;
  const pool = poolOf(check);
  const venus = venusOf(check);
  const idleUsd = check.idle ? check.idle.totalUsd : null;
  // No position open is nothing in pools (a read zero); an open one that could not be priced is a hole.
  const openAny = check.positions.some((p) => !p.closed);
  const poolUsd = !openAny ? 0 : pool && pool.positions.every((p) => p.usd !== null) && check.positions.filter((p) => !p.closed).every(isBnbUsdt) ? pool.positions.reduce((s, p) => s + (p.usd ?? 0), 0) : null;
  // In Venus's markets but their amounts not read is not read, never none.
  const venusRead = check.venus !== null && !check.unread.some((u) => /venus borrowing/i.test(u)) && (typeof check.venus.collateralUsd === "number" || !check.venus.active);
  const collateralUsd = venus ? venus.collateralUsd : venusRead ? 0 : null;
  const borrowUsd = venus ? venus.borrowUsd : venusRead ? 0 : null;
  const suppliedUsd = venus ? venus.suppliedUsd : venusRead && !supplyUnread(check) ? (check.venus?.suppliedUsd ?? 0) : null;
  // A wallet of the person's not read (or still coming) leaves the whole a hole, however much the others hold.
  const wallets = check.wallets ?? [];
  const whole = wallets.every((w) => w.state === "ok");
  const parts = [idleUsd, collateralUsd, suppliedUsd, borrowUsd, poolUsd];
  const valueUsd = whole && parts.every((x) => x !== null) ? idleUsd! + collateralUsd! + suppliedUsd! - borrowUsd! + poolUsd! : null;
  const bnbUsd = check.idle?.bnbUsd && check.idle.bnbUsd > 0 ? check.idle.bnbUsd : (pool?.price ?? null);
  return {
    valueUsd,
    idleUsd,
    collateralUsd,
    suppliedUsd,
    borrowUsd,
    poolUsd,
    reading: wallets.some((w) => w.state === "loading"),
    wallets,
    holdings: check.idle?.holdings ?? [],
    bnbUsd,
    block: check.blockNumber,
    unread: check.unread,
  };
}

// ---------------------------------------------------------------- the agents

export type CoreState = "awake" | "working" | "needs" | "failed" | "paused" | "dozing" | "ready";

export interface CorePoint {
  /** ms since epoch */
  t: number;
  v: number;
  /** A range's band at that turn (Range-1), in the same price. */
  lo?: number;
  hi?: number;
  /** The turn sent something that landed. */
  acted?: boolean;
  failed?: boolean;
}

export interface CoreAgent {
  ref: string;
  name: string;
  tokenId: string | null;
  kind: YourAgent["kind"];
  ours: boolean;
  job: CoreJob | null;
  node: CoreNode;
  state: CoreState;
  /** Its state in a word or two, lowercase, for the HUD label. */
  word: string;
  /** The reading it watches, as the HUD says it ("hf 51.19"); null when none was read. */
  figure: string | null;
  /** Its reading as a number, for the big figure on its card, with how to say it. */
  big: { value: string; unit: string; label: string } | null;
  /** What only its owner can unblock, in its record's words. */
  need: string | null;
  nextDue: string | null;
  cadenceMs: number | null;
  lastAt: string | null;
  lastAction: CrewRun | null;
  /** The reading it watches, over its recorded turns, oldest first. */
  series: CorePoint[];
  seriesLabel: string | null;
  /** A line its reading is judged against (Guard-1's trigger), when it records one. */
  line: { value: number; label: string } | null;
  /** What it may still spend, from its own record. */
  cap: { label: string; left: number | null; of: number | null; unit: string } | null;
  /** Its turns in the 24 h before `now`. */
  day: { turns: number; acted: number; failed: number };
  hires?: { count: number; latest: HireIn };
}

const NODE_OF: Record<CoreJob, CoreNode> = { guard: "venus", yield: "venus", range: "pool", grid: "pool" };
const DAY = 86_400_000;
const sentRun = (r: CrewRun) => r.mode === "live" && (r.outcome === "acted" || r.outcome === "partial") && r.txs.length > 0;
const f2 = (n: number) => n.toFixed(2);
const price = (n: number) => (n >= 100 ? n.toFixed(1) : n.toFixed(2));

/** The reading a turn of this job recorded, as a point; null when that turn read none. */
export function pointOf(job: CoreJob, r: CrewRun): CorePoint | null {
  const x = obj(r.readings);
  const t = Date.parse(r.at);
  if (!Number.isFinite(t)) return null;
  const marks = { acted: r.mode === "live" && (r.outcome === "acted" || r.outcome === "partial"), failed: r.outcome === "failed" };
  if (job === "guard") {
    const hf = num(x.healthFactorAfter) ?? num(x.healthFactor);
    return hf === null ? null : { t, v: hf, ...marks };
  }
  if (job === "range") {
    // A recenter records the new position under `after`, the old one under `before`.
    const after = obj(x.after);
    const tick = num(after.tick) ?? num(x.tick);
    const band = pair(after.range) ?? pair(x.range);
    if (tick === null) return null;
    return { t, v: bnbAtTick(tick), ...(band ? { lo: bnbAtTick(band[1]), hi: bnbAtTick(band[0]) } : {}), ...marks };
  }
  if (job === "yield") {
    const usdt = num(x.usdt);
    const reserve = num(x.reserve);
    return usdt === null || reserve === null ? null : { t, v: Math.max(0, usdt - reserve), ...marks };
  }
  return null;
}

const stateOf = (a: YourAgent): CoreState => {
  if (a.kind === "hire") return "ready";
  if (a.group === "stopped") return a.house?.paused ? "paused" : "dozing";
  if (a.pose === "needs-you" || a.pose === "alarmed") return "needs";
  if (a.pose === "failed") return "failed";
  if (a.pose === "asleep") return "dozing";
  return "awake";
};

const WORD: Record<CoreState, string> = { awake: "watching", working: "working", needs: "needs you", failed: "failed", paused: "paused", dozing: "asleep", ready: "between hires" };

function figureOf(job: CoreJob | null, run: CrewRun | null): { figure: string | null; big: CoreAgent["big"]; word?: string; line: CoreAgent["line"] } {
  const x = obj(run?.readings);
  if (job === "guard") {
    const hf = num(x.healthFactorAfter) ?? num(x.healthFactor);
    const trigger = num(x.trigger);
    const debt = num(x.debt);
    if (hf === null) return { figure: debt === 0 ? "no loan" : null, big: debt === 0 ? { value: "None", unit: "", label: "Loan" } : null, line: null };
    return { figure: `hf ${f2(hf)}`, big: { value: f2(hf), unit: "", label: "Health factor" }, line: trigger !== null ? { value: trigger, label: `acts under ${f2(trigger)}` } : null, word: trigger !== null && hf < trigger ? "under its trigger" : undefined };
  }
  if (job === "range") {
    const p = run ? pointOf("range", run) : null;
    if (!p) return { figure: null, big: null, line: null };
    const out = p.lo !== undefined && p.hi !== undefined && (p.v < p.lo || p.v > p.hi);
    return { figure: `bnb ${price(p.v)}`, big: { value: price(p.v), unit: "USDT", label: "BNB at the pool" }, line: null, word: p.lo === undefined ? undefined : out ? "out of range" : "in range" };
  }
  if (job === "yield") {
    const p = run ? pointOf("yield", run) : null;
    const apr = num(x.venusApr);
    if (!p) return { figure: apr !== null ? `venus ${(apr * 100).toFixed(2)}%` : null, big: null, line: null };
    return { figure: `idle ${p.v.toFixed(2)}${apr !== null ? `  venus ${(apr * 100).toFixed(2)}%` : ""}`, big: { value: p.v.toFixed(2), unit: "USDT", label: "Idle above its reserve" }, line: null };
  }
  return { figure: null, big: null, line: null };
}

function capOf(a: YourAgent, job: CoreJob | null, run: CrewRun | null): CoreAgent["cap"] {
  const x = obj(run?.readings);
  if (job === "range") {
    const left = num(obj(x.capsLeft).usdt);
    return left === null ? null : { label: "USDT it may still put in", left, of: null, unit: "USDT" };
  }
  if (a.leash) {
    const daily = num(a.leash.dailyUsdt);
    const moved = num(job === "guard" ? x.repaidToday : x.suppliedToday);
    return daily === null ? null : { label: "Daily limit signed for it", left: moved === null ? null : Math.max(0, daily - moved), of: daily, unit: "USDT" };
  }
  return null;
}

/**
 * Every agent on the wallet as the core draws it. `history` holds longer
 * runs than the agent's own page of turns, by ref, newest first; without it
 * the agent's own runs are its series.
 */
export function agentsOn(agents: YourAgent[], history: Record<string, CrewRun[]>, now: number): CoreAgent[] {
  return agents.map((a) => {
    const job = jobOf(a.job);
    const runs = history[a.ref]?.length ? history[a.ref]! : (a.leash?.runs ?? a.house?.runs ?? []);
    const latest = runs.find((r) => r.outcome !== "skipped") ?? runs[0] ?? null;
    const state = stateOf(a);
    const f = a.kind === "hire" ? { figure: null, big: null, line: null } : figureOf(job, latest);
    const need = state === "needs" && runs[0] ? (needOf(runs[0])?.limit ?? null) : null;
    const series = job && a.kind !== "hire" ? runs.map((r) => pointOf(job, r)).filter((p): p is CorePoint => p !== null).reverse() : [];
    const day = runs.filter((r) => now - Date.parse(r.at) < DAY && Date.parse(r.at) <= now);
    const cadence = a.state && a.nextDue && a.lastAt ? Date.parse(a.nextDue) - Date.parse(a.lastAt) : null;
    return {
      ref: a.ref,
      name: a.name,
      tokenId: a.tokenId,
      kind: a.kind,
      ours: a.ours,
      job,
      node: a.kind === "hire" || !job ? "market" : NODE_OF[job],
      state,
      // Its own word first when it needs its owner or stopped; else what its reading says.
      // A leash revoked or ended says so ("revoked", "ended"), never "asleep": asleep reads as resting and coming back.
      word: a.group === "stopped" && a.leash && !a.house?.paused ? (a.leash.revoked ? "revoked" : "ended") : state === "awake" && "word" in f && f.word ? f.word : state === "dozing" && a.state?.late ? "late" : WORD[state],
      figure: f.figure,
      big: f.big,
      need,
      nextDue: a.nextDue,
      cadenceMs: cadence !== null && cadence > 0 ? cadence : null,
      lastAt: a.lastAt,
      lastAction: a.lastAction ?? runs.find(sentRun) ?? null,
      series,
      seriesLabel: job === "guard" ? "Health factor" : job === "range" ? "BNB at the pool, USDT" : job === "yield" ? "Idle USDT above its reserve" : null,
      line: f.line,
      cap: capOf(a, job, latest),
      day: { turns: day.filter((r) => r.outcome !== "skipped").length, acted: day.filter(sentRun).length, failed: day.filter((r) => r.outcome === "failed").length },
      ...(a.hires ? { hires: a.hires } : {}),
    };
  });
}

// ---------------------------------------------------------------- the events

export type CoreEventKind = "look" | "act" | "fail" | "skip" | "would" | "hire";

/**
 * What a turn read, labelled, in the order a person checks it: the reading
 * the agent judges, the line it judges it against, then what it may move.
 * Only values the turn recorded; nothing is filled in.
 */
export function readingsOf(job: CoreJob | null, readings: Record<string, unknown>): [string, string][] {
  const x = obj(readings);
  const out: [string, string][] = [];
  const put = (k: string, v: string | null) => v !== null && out.push([k, v]);
  const n = (v: unknown, d = 2) => {
    const z = num(v);
    return z === null ? null : z.toFixed(d);
  };
  const usdt = (v: unknown) => {
    const z = num(v);
    return z === null ? null : `${shortAmount(String(z))} USDT`;
  };
  if (job === "guard") {
    put("Health factor", n(x.healthFactor));
    put("It repays under", n(x.trigger));
    put("Owed", usdt(x.debt));
    put("USDT to repay with", usdt(x.usdt));
    put("Repaid today", usdt(x.repaidToday));
    put("Health factor after", n(x.healthFactorAfter));
  } else if (job === "range") {
    const after = obj(x.after);
    const tick = num(after.tick) ?? num(x.tick);
    const band = pair(after.range) ?? pair(x.range);
    put("BNB at the pool", tick === null ? null : `${price(bnbAtTick(tick))} USDT`);
    put("Its range", band ? `${price(bnbAtTick(band[1]))} to ${price(bnbAtTick(band[0]))} USDT` : null);
    put("Position", typeof x.position === "string" ? `#${x.position}` : null);
    put("USDT it may still put in", usdt(obj(x.capsLeft).usdt));
  } else if (job === "yield") {
    put("USDT in the wallet", usdt(x.usdt));
    put("Kept for repayments", usdt(x.reserve));
    const v = num(x.venusApr);
    const a = num(x.aaveApr);
    put("Venus pays", v === null ? null : `${(v * 100).toFixed(2)}% a year`);
    put("Aave pays (not used)", a === null ? null : `${(a * 100).toFixed(2)}% a year`);
    put("Supplied today", usdt(x.suppliedToday));
  }
  put("Moved", usdt(x.amount));
  return out;
}

export interface CoreEvent {
  id: string;
  /** ms since epoch */
  t: number;
  at: string;
  ref: string;
  name: string;
  job: CoreJob | null;
  node: CoreNode;
  kind: CoreEventKind;
  /** The record's own words. */
  text: string;
  /** The reading it took, as the HUD says it. */
  figure: string | null;
  /** Money it moved, and which way: out of the wallet to the place it works, back in, or out and back (a recenter). */
  amount: { value: string; token: string } | null;
  flow: "out" | "in" | "both" | null;
  tx: string | null;
  /** Every transaction it sent, by step. */
  txs: { step: string; tx: string }[];
  /** What the turn read, labelled (readingsOf). */
  read: [string, string][];
  /** It found what only the owner can unblock (lib/scenes needOf): a look that could not act. */
  blocked: boolean;
}

const KIND: Record<CrewRun["outcome"], CoreEventKind> = { nothing: "look", acted: "act", partial: "act", failed: "fail", skipped: "skip", "would-act": "would" };

/** A short amount: 0.064775720916622458 is 0.0648. */
export const shortAmount = (v: string): string => {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  return n === 0 ? "0" : n >= 100 ? n.toFixed(0) : n >= 1 ? n.toFixed(2) : Number(n.toPrecision(3)).toString();
};

export function eventOfRun(a: Pick<CoreAgent, "ref" | "name" | "job" | "node">, r: CrewRun): CoreEvent {
  const x = obj(r.readings);
  const kind = r.mode === "dry" && r.outcome !== "skipped" ? "would" : KIND[r.outcome];
  const amt = num(x.amount);
  const flow: CoreEvent["flow"] = kind !== "act" ? null : a.job === "range" ? "both" : "out";
  const f = a.job ? figureOf(a.job, r).figure : null;
  return {
    id: `${a.ref}.${r.at}`,
    t: Date.parse(r.at),
    at: r.at,
    ref: a.ref,
    name: a.name,
    job: a.job,
    node: a.node,
    kind,
    text: r.reason,
    figure: f,
    amount: kind === "act" && amt !== null && amt > 0 ? { value: shortAmount(String(x.amount)), token: "USDT" } : null,
    flow,
    tx: r.txs[0]?.tx ?? null,
    txs: r.txs,
    read: readingsOf(a.job, x),
    blocked: needOf(r) !== null,
  };
}

const WEI_DECIMALS: Record<string, number> = { BNB: 18, USDT: 18, U: 18, USD1: 18 };

/** A hire as an event: money out of the wallet to the agent hired, and whether it delivered. */
export function eventOfHire(a: Pick<CoreAgent, "ref" | "name" | "job">, h: HireIn): CoreEvent | null {
  if (!h.at) return null;
  // The record names the token by its contract address (an escrowed job's $U) or by its symbol: an address is read as its symbol, never shown raw (14 Dec).
  const known = h.asset && /^0x[0-9a-f]{40}$/i.test(h.asset) ? tokenOf(h.asset) : null;
  const token = known ? known.symbol : (h.asset ?? "");
  const raw = h.amount ? Number(h.amount) : NaN;
  const dec = known ? known.decimals : (WEI_DECIMALS[token.toUpperCase()] ?? null);
  const value = Number.isFinite(raw) ? (dec !== null && raw >= 1e9 ? raw / 10 ** dec : raw) : null;
  const what = h.kind === "paid-call" ? (h.completed ? "Paid call: it answered." : "Paid call: it did not answer.") : h.kind === "escrow-job" ? (h.completed ? "Escrowed job: it delivered." : "Escrowed job: not delivered yet.") : h.completed ? "Job on the market: it ran its term." : "Job on the market: not finished.";
  return {
    id: `${a.ref}.${h.tx ?? h.jobId ?? h.at}`,
    t: Date.parse(h.at),
    at: h.at,
    ref: a.ref,
    name: a.name,
    job: a.job,
    node: "market",
    kind: "hire",
    text: what,
    figure: null,
    amount: value !== null ? { value: shortAmount(String(value)), token: token || "" } : null,
    flow: "out",
    tx: h.tx,
    txs: h.tx ? [{ step: "pay", tx: h.tx }] : [],
    read: [],
    blocked: false,
  };
}

/** Every turn and hire on the wallet, oldest first. */
export function eventsOf(core: CoreAgent[], history: Record<string, CrewRun[]>, agents: YourAgent[], hires: HireIn[]): CoreEvent[] {
  const out: CoreEvent[] = [];
  for (const c of core) {
    const a = agents.find((x) => x.ref === c.ref);
    if (c.kind === "hire") {
      for (const h of hires) if (!h.sponsored && h.agentId === c.tokenId) {
        const e = eventOfHire(c, h);
        if (e) out.push(e);
      }
      continue;
    }
    const runs = history[c.ref]?.length ? history[c.ref]! : (a?.leash?.runs ?? a?.house?.runs ?? []);
    for (const r of runs) out.push(eventOfRun(c, r));
  }
  const seen = new Set<string>();
  return out.filter((e) => Number.isFinite(e.t) && !seen.has(e.id) && seen.add(e.id)).sort((x, y) => x.t - y.t);
}

/**
 * A time-lapse of the recorded turns: each event's time compressed so a
 * window plays in `playMs`, oldest first. Its speed is returned so the stage
 * says it ("24 h at 1440x").
 */
export function timelapse(events: CoreEvent[], fromT: number, toT: number, playMs: number): { at: number; e: CoreEvent }[] & { speed?: number } {
  const span = Math.max(1, toT - fromT);
  const list = events.filter((e) => e.t >= fromT && e.t <= toT && e.kind !== "skip").map((e) => ({ at: ((e.t - fromT) / span) * playMs, e }));
  return Object.assign(list, { speed: Math.round(span / playMs) });
}
