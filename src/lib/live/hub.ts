/**
 * One reader per instance, many watchers: the live spine's server half.
 *
 * Every open /api/live stream on an instance shares one poll of the database
 * for our agents' new runs, so a hundred viewers cost one query every few
 * seconds, not a hundred. Events carry the row id they came from: a stream
 * that reconnects with Last-Event-ID is sent exactly the rows after it, from
 * the ring when they are still in it and from the table when they are not,
 * so a reconnect never skips or repeats a run.
 *
 * The poll runs only while someone is watching, and stops a little after the
 * last stream closes.
 */

import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";
import { crewState, type CrewRun, type CrewState } from "@/lib/live/crew";
import { HOUSE_CADENCE_MIN } from "@/lib/house/run";
import { pauseForSlug } from "@/lib/market/paused";

export const CREW = ["range-1", "grid-1", "yield-1", "guard-1"] as const;
export type CrewSlug = (typeof CREW)[number];

export interface RunEvent {
  /** The house_runs row id: the stream's cursor. */
  id: number;
  slug: CrewSlug;
  run: CrewRun;
  /** The agent's state with this run landed. */
  state: CrewState;
}

const POLL_MS = 4_000;
const RING = 300;
/** Runs kept per agent to compute its state from. */
const PER_AGENT = 12;
const IDLE_STOP_MS = 30_000;

interface Row {
  id: string | number;
  slug: CrewSlug;
  at: Date | string;
  mode: CrewRun["mode"];
  outcome: CrewRun["outcome"];
  reason: string;
  readings: Record<string, unknown> | null;
  txs: { step: string; tx: string }[] | null;
}

const toRun = (r: Row): CrewRun & { id: number; slug: CrewSlug } => ({
  id: Number(r.id),
  slug: r.slug,
  at: new Date(r.at).toISOString(),
  mode: r.mode,
  outcome: r.outcome,
  reason: r.reason,
  readings: r.readings ?? {},
  txs: r.txs ?? [],
});

const ring: RunEvent[] = [];
const recent = new Map<CrewSlug, CrewRun[]>();
const listeners = new Set<(e: RunEvent) => void>();
let maxId: number | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let idleSince: number | null = null;
let busy = false;

const cadenceOf = (slug: CrewSlug): number | null => (HOUSE_CADENCE_MIN as Record<string, number>)[slug] ?? null;

/** The agent's state from the runs held for it, as of now. */
export function stateOf(slug: CrewSlug, now = Date.now()): CrewState {
  const p = pauseForSlug(slug);
  return crewState({ slug, cadenceMin: cadenceOf(slug), paused: p ? { reason: p.reason } : null, runs: recent.get(slug) ?? [], now });
}

/** Loads each agent's latest runs and the newest row id, once per instance. */
async function prime(): Promise<boolean> {
  if (maxId !== null) return true;
  if (!pg || !(await ensureTables())) return false;
  const rows = (await pg`
    select id, slug, at, mode, outcome, reason, readings, txs from (
      select *, row_number() over (partition by slug order by id desc) as n from house_runs
    ) t where n <= ${PER_AGENT} order by id asc
  `) as Row[];
  for (const r of rows.map(toRun)) recent.set(r.slug, [r, ...(recent.get(r.slug) ?? [])].slice(0, PER_AGENT));
  // Each agent's last real action, however long ago, so a quiet agent still shows what it last did.
  const acted = (await pg`
    select distinct on (slug) id, slug, at, mode, outcome, reason, readings, txs from house_runs
    where mode = 'live' and outcome in ('acted', 'partial') order by slug, id desc
  `) as Row[];
  for (const r of acted.map(toRun)) {
    const held = recent.get(r.slug) ?? [];
    if (!held.some((x) => x.at === r.at && x.outcome === r.outcome)) recent.set(r.slug, [...held, r]);
  }
  const [m] = (await pg`select coalesce(max(id), 0)::text as id from house_runs`) as { id: string }[];
  maxId = Number(m?.id ?? 0);
  return true;
}

function land(r: CrewRun & { id: number; slug: CrewSlug }): RunEvent {
  // The newest runs, and the last action kept at the end even when it has scrolled past them.
  const held = recent.get(r.slug) ?? [];
  const action = held.find((x) => x.mode === "live" && (x.outcome === "acted" || x.outcome === "partial"));
  const next = [r, ...held].slice(0, PER_AGENT);
  recent.set(r.slug, action && !next.includes(action) ? [...next, action] : next);
  const { id, slug, ...run } = r;
  const e: RunEvent = { id, slug, run, state: stateOf(slug) };
  ring.push(e);
  if (ring.length > RING) ring.splice(0, ring.length - RING);
  maxId = Math.max(maxId ?? 0, id);
  return e;
}

async function poll(): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    if (!(await prime()) || !pg) return;
    const rows = (await pg`select id, slug, at, mode, outcome, reason, readings, txs from house_runs where id > ${maxId ?? 0} order by id asc limit 100`) as Row[];
    for (const r of rows.map(toRun)) {
      const e = land(r);
      for (const l of listeners) l(e);
    }
  } catch {
    // A failed poll is tried again on the next beat; nothing is invented meanwhile.
  } finally {
    busy = false;
    if (!listeners.size && idleSince !== null && Date.now() - idleSince > IDLE_STOP_MS && timer) {
      clearInterval(timer);
      timer = null;
    }
  }
}

/**
 * Watches for new runs. Returns what the watcher missed since `after` (the
 * last row id it saw), oldest first, and a function to stop watching.
 */
export async function watchRuns(after: number | null, on: (e: RunEvent) => void): Promise<{ missed: RunEvent[]; stop: () => void; ready: boolean }> {
  const ready = await prime().catch(() => false);
  let missed: RunEvent[] = [];
  if (ready && after !== null && maxId !== null && after < maxId) {
    const oldest = ring[0]?.id ?? Infinity;
    if (after >= oldest - 1) missed = ring.filter((e) => e.id > after);
    else if (pg) {
      // Further back than the ring holds: read the gap from the table itself.
      const rows = (await pg`select id, slug, at, mode, outcome, reason, readings, txs from house_runs where id > ${after} order by id asc limit 200`.catch(() => [])) as Row[];
      missed = rows.map(toRun).map((r) => {
        const { id, slug, ...run } = r;
        return { id, slug, run, state: stateOf(slug) };
      });
    }
  }
  listeners.add(on);
  idleSince = null;
  if (!timer) timer = setInterval(() => void poll(), POLL_MS);
  return {
    missed,
    ready,
    stop: () => {
      listeners.delete(on);
      if (!listeners.size) idleSince = Date.now();
    },
  };
}

/** The newest runs across our agents, newest first, as a stream's first view of the work. */
export function recentRuns(limit = 12): RunEvent[] {
  const all = [...recent.entries()].flatMap(([slug, runs]) => runs.map((r) => ({ r: r as CrewRun & { id?: number }, slug })));
  return all
    .filter((x) => typeof x.r.id === "number")
    .sort((a, b) => (b.r.id ?? 0) - (a.r.id ?? 0))
    .slice(0, limit)
    .map(({ r, slug }) => {
      const { id, ...run } = r as CrewRun & { id: number; slug?: string };
      delete (run as { slug?: string }).slug;
      return { id, slug, run, state: stateOf(slug) };
    });
}

/** Each agent's newest turn, readings and all, so a scene can draw what it last read (lib/scenes/inputs); null before any. */
export function latestRuns(): Record<CrewSlug, CrewRun | null> {
  return Object.fromEntries(
    CREW.map((s) => {
      const r = (recent.get(s) ?? [])[0] as (CrewRun & { id?: number; slug?: string }) | undefined;
      if (!r) return [s, null];
      const { id: _id, slug: _slug, ...run } = r;
      return [s, run as CrewRun];
    }),
  ) as Record<CrewSlug, CrewRun | null>;
}

/** Each agent's newest turn, for a page's first render before its stream connects. */
export async function latestNow(): Promise<Record<CrewSlug, CrewRun | null> | null> {
  const ok = await prime().catch(() => false);
  return ok ? latestRuns() : null;
}

/** Each agent's state now, for a page's first render before its stream connects. */
export async function crewNow(): Promise<Record<CrewSlug, CrewState> | null> {
  const ok = await prime().catch(() => false);
  return ok ? (Object.fromEntries(CREW.map((s) => [s, stateOf(s)])) as Record<CrewSlug, CrewState>) : null;
}

/** The newest row id seen on this instance, for a first connection's cursor; null before the table is read. */
export const cursorNow = (): number | null => maxId;
