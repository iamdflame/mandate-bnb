/**
 * The lab kit: what every concept prototype on /lab/c needs, in one place, so
 * eight prototypes draw the same truth the same way.
 *
 * Pure and client-safe. The data comes from `/api/v1/pulse` live (useFeed)
 * or from the snapshot in design/lab-data (fixture.ts, server only).
 *
 * The rules every prototype follows (design/lab-data/FACTS.md):
 * - the census is a burst: about 180 calls in about 6 s, every 5 minutes, then
 *   quiet. Play the newest round at its real offsets; show the quiet as quiet.
 * - our agents look every 10 to 20 min (Yield every 6 h) and nearly always
 *   find nothing to do. Real actions are weeks apart and replay only on demand,
 *   labelled "Replay" with their date.
 * - unknown is never 0: an agent never called has no call time.
 */

import { FLAG, PULSE_JOBS, type Pulse, type PulseRow } from "@/lib/view/pulse";
import { bnbAtTick } from "@/lib/house/range-words";

export { FLAG, PULSE_JOBS, bnbAtTick };
export type { Pulse, PulseRow };

/** The four jobs: key, our agent's name and token id, and the brand colour. */
export const JOB = {
  "health-factor": { key: "guard", name: "Guard-1", id: "344123", color: "#ef7a6a", label: "Health factor" },
  rebalancing: { key: "range", name: "Range-1", id: "344119", color: "#3cc4b4", label: "Rebalancing" },
  "yield-optimisation": { key: "yield", name: "Yield-1", id: "344122", color: "#6fcf6a", label: "Yield" },
  "grid-trading": { key: "grid", name: "Grid-1", id: "344121", color: "#e8a33a", label: "Grid trading" },
} as const;
export type JobId = keyof typeof JOB;
export const SEAL = "#13b98a";

/** Seeded, deterministic: the same token id always gives the same numbers (the character engine's hash and generator). */
export function hash(str: string): number {
  let h = 2166136261 >>> 0;
  for (const c of String(str)) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}
export function rng(seed: string): () => number {
  let a = hash(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Pick one of a list, seeded. */
export const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length) % list.length];

/** One agent, decoded from a pulse row. */
export interface Agent {
  id: string;
  job: JobId | null;
  ours: boolean;
  hireable: boolean;
  answered: boolean;
  live: boolean;
  /** Unix seconds; null when never called. */
  at: number | null;
  /** Unix seconds; null when it has never answered. */
  lastAnsweredAt: number | null;
  misses: number | null;
  latencyMs: number | null;
  priceUsd: number | null;
}
export function agentsOf(p: Pulse): Agent[] {
  return p.agents.map(([id, job, flags, at, la, misses, latency]) => ({
    id,
    job: job >= 0 ? (PULSE_JOBS[job] as JobId) : null,
    ours: Boolean(flags & FLAG.ours),
    hireable: Boolean(flags & FLAG.hireable),
    answered: Boolean(flags & FLAG.answered),
    live: Boolean(flags & FLAG.live),
    at,
    lastAnsweredAt: la,
    misses,
    latencyMs: latency ?? null,
    priceUsd: p.prices?.[id] ?? null,
  }));
}

/**
 * Freshness from time since its last answer: 1 at the answer, 0.7 at five
 * minutes (one census round), 0 at 24 hours, when it can no longer be ready.
 * Continuous, so a view built on it moves truthfully in every quiet minute.
 * Null when it has never answered: never answered is not "stale", it is a
 * different fact, and a view draws it differently.
 */
export function freshness(lastAnsweredAt: number | null, nowS: number): number | null {
  if (lastAnsweredAt === null) return null;
  const age = Math.max(0, nowS - lastAnsweredAt);
  if (age >= 86_400) return 0;
  if (age <= 300) return 1 - 0.3 * (age / 300);
  // 0.7 at 5 min down to 0 at 24 h, on a log curve so the first hour moves visibly.
  const k = Math.log(age / 300) / Math.log(86_400 / 300);
  return 0.7 * (1 - k);
}

/**
 * The newest round as a play list, in the order the calls were made. A view
 * that replays it later says "Replay" and when it happened. `offsetMs` is the
 * recorded second (the record keeps whole seconds); `showMs` spreads the calls
 * of one second evenly across it, in id order, so a replay can play them one
 * by one. The page says so wherever it plays them.
 */
export function roundSchedule(p: Pulse): { id: string; offsetMs: number; showMs: number; answered: boolean; latencyMs: number | null }[] {
  if (!p.round) return [];
  const start = Date.parse(p.round.start) / 1000;
  const end = Date.parse(p.round.end) / 1000;
  const calls = agentsOf(p)
    .filter((a) => a.at !== null && a.at >= start && a.at <= end)
    .sort((a, b) => (a.at! - b.at!) || a.id.localeCompare(b.id));
  const perSecond = new Map<number, number>();
  for (const a of calls) perSecond.set(a.at!, (perSecond.get(a.at!) ?? 0) + 1);
  const seen = new Map<number, number>();
  return calls.map((a) => {
    const i = seen.get(a.at!) ?? 0;
    seen.set(a.at!, i + 1);
    const offsetMs = (a.at! - start) * 1000;
    return { id: a.id, offsetMs, showMs: offsetMs + Math.round((i / perSecond.get(a.at!)!) * 1000), answered: a.answered, latencyMs: a.latencyMs };
  });
}

/** Seconds until the next round, from the newest one's start and a five-minute cadence; null before any round. */
export function nextRoundIn(p: Pulse, nowS: number): number | null {
  if (!p.round) return null;
  const start = Date.parse(p.round.start) / 1000;
  const due = start + 300;
  return Math.max(0, due - nowS);
}

/** Our agent's readings, typed loosely (what each job records). */
export interface Readings {
  healthFactor?: number;
  trigger?: number;
  collateralUsd?: number;
  borrowUsd?: number;
  tick?: number;
  range?: [number, number];
  capsLeft?: Record<string, string>;
  usdt?: string;
  venusApr?: number;
  aaveApr?: number;
}

/** Range-1's position against the price, in BNB dollars: lower, upper, price, and whether it is in range. */
export function rangeOf(r: Readings): { lower: number; upper: number; price: number; inRange: boolean } | null {
  if (typeof r.tick !== "number" || !Array.isArray(r.range)) return null;
  const [lo, hi] = r.range;
  // Price falls as the tick rises for this pool (USDT/WBNB), so the bounds swap.
  const a = bnbAtTick(lo);
  const b = bnbAtTick(hi);
  return { lower: Math.min(a, b), upper: Math.max(a, b), price: bnbAtTick(r.tick), inRange: r.tick >= lo && r.tick < hi };
}

/** A short "4 min ago" for a unix-seconds time. */
export function ago(atS: number | null, nowS: number): string {
  if (atS === null) return "never";
  const s = Math.max(0, Math.round(nowS - atS));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} d ago`;
}
