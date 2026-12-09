/**
 * Keeps the census fresh from the request path.
 *
 * There is no scheduler behind this deployment right now: GitHub Actions is
 * locked on billing and the Railway worker stopped on 6 September. Vercel's
 * hobby cron runs once a day. So the site refreshes itself from its own
 * traffic: judge-facing pages call `scheduleRefresh()` and, after the
 * response is sent, a budgeted census slice runs if the reading is older
 * than fifteen minutes. One instance at a time, by a lease row in Postgres.
 *
 * The visible effect: a judge who opens `/agents` at 2am sees the reading
 * from fifteen minutes ago at worst, taken by the previous visitor's request,
 * and the age is printed beside every count either way.
 */

import { after } from "next/server";
import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";
import { getProbes } from "@/lib/data/probes";
import { loadedLive, store, warm } from "@/lib/data/snapshots";
import { beat } from "@/lib/heartbeat";
import { runCensus } from "./run";
import { recordCalls } from "./days";
import { hotSet } from "./hot";

export const STALE_AFTER_MS = 15 * 60_000;
const LEASE_NAME = "census-refresh";

let inFlight: Promise<RefreshOutcome> | null = null;

export interface RefreshOutcome {
  ran: boolean;
  why: string;
  refreshed?: number;
  at?: string;
  ms?: number;
}

/*
  A lease row, not an advisory lock.

  Advisory locks belong to a database session, and behind a transaction-mode
  pooler the lock and the unlock can land on different server connections: the
  lock is then held by a connection nobody is using, and every later refresh
  sees "another instance holds the lock" forever. One atomic upsert with an
  expiry has no session state to lose.
*/
const LEASE_SECONDS = 90;

async function withLock<T>(fn: () => Promise<T>): Promise<T | null> {
  if (!pg) return fn();
  await ensureTables();
  const got = (await pg`
    insert into leases (name, until) values (${LEASE_NAME}, now() + ${`${LEASE_SECONDS} seconds`}::interval)
    on conflict (name) do update set until = excluded.until where leases.until < now()
    returning name
  `) as { name: string }[];
  if (!got.length) return null;
  try {
    return await fn();
  } finally {
    await pg`update leases set until = now() where name = ${LEASE_NAME}`.catch(() => undefined);
  }
}

/** Runs one census slice if the reading is stale. Safe to call concurrently. */
export async function refreshIfStale(opts: { maxAgeMs?: number; limit?: number; budgetMs?: number; force?: boolean; only?: string[] } = {}): Promise<RefreshOutcome> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      await warm(["probe"]);
      /*
        Only ever build on the live reading. On 19 Oct a slice ran on an
        instance whose database read had not finished, took the copy
        committed with the code (18 Sep) as its starting point, and saved it:
        a month of readings for 103 agents, our own four among them, were
        wiped in one write, and they fell out of the marketplace. With a
        database configured, a run that holds only the committed copy does
        not run.
      */
      if (!(await loadedLive("probe"))) {
        return { ran: false, why: "the live reading is not loaded on this instance; not building on the committed copy" };
      }
      const current = getProbes();
      const age = Date.now() - new Date(current.at).getTime();
      if (!opts.force && age < (opts.maxAgeMs ?? STALE_AFTER_MS)) {
        return { ran: false, why: `reading is ${Math.round(age / 60_000)} min old`, at: current.at };
      }
      const out = await withLock(async () => {
        const run = await runCensus({
          previous: current,
          limit: opts.limit ?? 60,
          only: opts.only,
          budgetMs: opts.budgetMs ?? 40_000,
          resolveConcurrency: 8,
          probeConcurrency: 12,
        });
        await store("probe", run.index, run.index.at);
        // Kept by agent and day, so a reply rate has a record behind it; a failed write costs the record one pass, not the census.
        await recordCalls(run.fresh).catch(() => 0);
        await beat("probe", 1, { refreshed: run.refreshed, probed: run.index.probed, answered: run.index.answered, ms: run.ms });
        return { ran: true, why: "reading was stale", refreshed: run.refreshed, at: run.index.at, ms: run.ms };
      });
      return out ?? { ran: false, why: "another instance holds the lock", at: current.at };
    } catch (e) {
      return { ran: false, why: `failed: ${(e as Error).message}` };
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/**
 * From a server component or route: refresh after the response goes out.
 * Never throws and never delays the page.
 */
export function scheduleRefresh(): void {
  try {
    after(() => refreshIfStale().catch(() => undefined));
  } catch {
    // Outside a request scope (a script, a test): nothing to schedule.
  }
}

export { HOT_EVERY_MINUTES, HOT_WINDOW_MS, hotSet } from "./hot";

/**
 * Calls the hot set, every agent that answered in the last day, from the
 * endpoints we already know. The rotation (refreshIfStale) reaches each of the
 * other listed agents in turn; this keeps what a buyer sees as "answered" no
 * more than a few minutes old. One census writes at a time: it takes the same
 * lease, and a pass that finds it held waits for the next tick.
 */
export async function refreshHot(opts: { budgetMs?: number } = {}): Promise<RefreshOutcome & { hot?: number }> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      await warm(["probe"]);
      if (!(await loadedLive("probe"))) {
        return { ran: false, why: "the live reading is not loaded on this instance; not building on the committed copy" };
      }
      const current = getProbes();
      const hot = hotSet(current.results);
      if (!hot.length) return { ran: false, why: "no agent answered in the last day" };
      const out = await withLock(async () => {
        const run = await runCensus({
          previous: current,
          only: hot,
          reuseEndpoints: true,
          budgetMs: opts.budgetMs ?? 30_000,
          resolveConcurrency: 16,
          probeConcurrency: 24,
        });
        await store("probe", run.index, run.index.at);
        await recordCalls(run.fresh).catch(() => 0);
        await beat("probe", 1, { refreshed: run.refreshed, hot: hot.length, probed: run.index.probed, answered: run.index.answered, ms: run.ms });
        return { ran: true, why: "hot pass", refreshed: run.refreshed, at: run.index.at, ms: run.ms, hot: hot.length };
      });
      return out ?? { ran: false, why: "another instance holds the lock", at: current.at };
    } catch (e) {
      return { ran: false, why: `failed: ${(e as Error).message}` };
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}
