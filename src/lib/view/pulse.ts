/**
 * The market's pulse in one compact read: every listed agent's last call, and
 * our agents' latest turn, clock and last action. What a live view draws from.
 *
 * The census does not call one agent every couple of seconds. It calls the
 * agents that answered in the last day together, about 180 of them in about
 * six seconds, every five minutes (13 Dec reading), and the rest in turn. So
 * the pulse carries each agent's own call time and the newest round's span,
 * and a view plays the round at its real offsets and shows the quiet between
 * rounds as quiet.
 *
 * Pure: the route and the lab's data script both shape their reading here.
 * Unknown stays null, never 0: an agent never called has no call time.
 */

import type { Category } from "@/lib/config";

/** The four jobs, as the compact rows number them. -1 is unclassified. */
export const PULSE_JOBS = ["health-factor", "rebalancing", "yield-optimisation", "grid-trading"] as const;

/** Bits in a row's flags. */
export const FLAG = { ours: 1, hireable: 2, answered: 4, live: 8 } as const;

/**
 * One agent, compact: [token id, job index, flags, last call (unix s), last
 * answer (unix s), calls missed in a row, how long its last call took (ms)].
 * A time is null when there is none.
 */
export type PulseRow = [string, number, number, number | null, number | null, number | null, number | null];

export interface PulseAgentIn {
  tokenId: string;
  category: Category | null;
  ours: boolean;
  hireable: boolean;
  liveness: string;
  at: string | null;
  answered: boolean | null;
  lastAnsweredAt: string | null;
  misses: number | null;
  latencyMs: number | null;
  /** The price its card shows; null unless hireable. */
  priceUsd: number | null;
}

export interface PulseTurn {
  at: string;
  outcome: string;
  reason: string;
  readings: Record<string, unknown>;
  txs: { step: string; tx: string }[];
}

export interface PulseCrewIn {
  slug: string;
  pose: string;
  why: string;
  late: boolean;
  nextDue: string | null;
  lastAction: { at: string; txs: { step: string; tx: string }[] } | null;
  latest: PulseTurn | null;
}

export interface Pulse {
  readAt: string;
  /** The newest census round: when it started and ended, how many it called and how many answered. Null before any. */
  round: { start: string; end: string; calls: number; answered: number } | null;
  listed: number;
  hireable: number;
  agents: PulseRow[];
  /** The dollar price each hireable agent's card shows, by token id. Only hireable cards show one. */
  prices: Record<string, number>;
  crew: PulseCrewIn[] | null;
  graves: { took: number; refused: number; ours: number } | null;
}

const sec = (iso: string | null): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
};

/**
 * The newest round: calls that landed within `gapS` seconds of each other,
 * counted back from the newest call. A round is a burst; the quiet between
 * rounds is minutes, so a gap of a minute separates them.
 */
export function newestRound(calls: { at: number; answered: boolean; recent?: boolean }[], gapS = 60): Pulse["round"] {
  const sorted = calls.filter((c) => Number.isFinite(c.at)).sort((a, b) => b.at - a.at);
  if (!sorted.length) return null;
  const bursts: (typeof sorted)[] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const cur = bursts[bursts.length - 1];
    if (cur[cur.length - 1].at - sorted[i].at > gapS) bursts.push([sorted[i]]);
    else cur.push(sorted[i]);
  }
  /*
    The newest burst that called an agent which answered us lately: the census
    calls those every few minutes. A newer sweep of agents that never answer is
    real, but showing it as "the last round" read as a dead market (0 of 40
    answered, 16 Dec) while 175 agents had answered their last call. When no
    call is marked recent, the newest burst.
  */
  const inRound = sorted.some((c) => c.recent) ? bursts.find((b) => b.some((c) => c.recent))! : bursts[0];
  const start = inRound[inRound.length - 1].at;
  const end = inRound[0].at;
  return {
    start: new Date(start * 1000).toISOString(),
    end: new Date(end * 1000).toISOString(),
    calls: inRound.length,
    answered: inRound.filter((c) => c.answered).length,
  };
}

export function pulseOf(input: {
  now: Date;
  agents: PulseAgentIn[];
  crew: PulseCrewIn[] | null;
  graves: { took: number; refused: number; ours: number } | null;
}): Pulse {
  const agents: PulseRow[] = input.agents.map((a) => {
    const job = a.category ? (PULSE_JOBS as readonly string[]).indexOf(a.category) : -1;
    const flags = (a.ours ? FLAG.ours : 0) | (a.hireable ? FLAG.hireable : 0) | (a.answered ? FLAG.answered : 0) | (a.liveness === "live" ? FLAG.live : 0);
    return [a.tokenId, job, flags, sec(a.at), sec(a.lastAnsweredAt), a.misses, a.latencyMs];
  });
  // "Recent": it had answered us within the day before this call (newestRound).
  const calls = input.agents.flatMap((a) => {
    const at = sec(a.at);
    const la = sec(a.lastAnsweredAt);
    return at === null ? [] : [{ at, answered: Boolean(a.answered), recent: la !== null && at - la <= 86_400 }];
  });
  return {
    readAt: input.now.toISOString(),
    round: newestRound(calls),
    listed: agents.length,
    hireable: input.agents.filter((a) => a.hireable).length,
    agents,
    prices: Object.fromEntries(input.agents.flatMap((a) => (a.hireable && a.priceUsd !== null ? [[a.tokenId, a.priceUsd]] : []))),
    crew: input.crew,
    graves: input.graves,
  };
}
