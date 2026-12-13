/**
 * One call at the top of a judge-facing render.
 *
 * Loads any snapshot newer than the build from the database, then schedules
 * a census slice to run after the response if the reading is stale. Pages
 * stay synchronous below this line.
 */

import { DEFAULT_WARM, loadedLive, warm, type SnapshotName } from "@/lib/data/snapshots";
import { scheduleRefresh } from "@/lib/census/refresh";
import { registryRead, warmRegistry } from "@/lib/registry/tail";
import { warmOutcomes } from "@/lib/market/hire-law";
import { withTimeout } from "@/lib/cache";
import { keepClock } from "@/lib/ops/self-clock";
import { warmPaidRatings } from "@/lib/market/ratings";
import { warmKernelRecords } from "@/lib/escrow/kernel-record";

/** The market's own readings: without them a page would show the crawl committed with the build. */
const MARKET: SnapshotName[] = ["probe", "census"];

/**
 * Whether this instance holds the market's own readings, not the crawl
 * committed with the build. That crawl is months old: a cold server rendered
 * /agents from it as "0 agents you can hire now, 323 listed" (13 Dec), and
 * the edge then served that page for five minutes. A reading the database
 * does not have yet counts as held: there is nothing newer to wait for.
 */
export async function marketHeld(): Promise<boolean> {
  if (!registryRead()) return false;
  return (await Promise.all(MARKET.map((n) => loadedLive(n)))).every(Boolean);
}

/** Thrown when the market's readings have not reached this server: the edge keeps its last good page, and a visitor is asked to try again. */
export class MarketNotHeld extends Error {
  constructor() {
    super("The market's reading has not reached this server yet. Nothing is shown from an old one; try again in a moment.");
    this.name = "MarketNotHeld";
  }
}

/**
 * `names` adds to the defaults; it never replaces them. It used to replace
 * them, and /judges, asking only for the grid window, rendered a census
 * fifteen hours old while a fresher one sat in the database.
 */
export async function live(names: SnapshotName[] = [], opts: { market?: boolean } = {}): Promise<void> {
  // Agents minted since the committed crawl, read from the registry by the tail.
  // and every recorded paid call, so the hire law remembers a failure a visitor's own payment met.
  // Never longer than nine seconds: a database that stalls (a lock queued behind a
  // migration did, 27 Sep 18:00) leaves the page on the last reading it holds,
  // and the read finishes in the background, rather than every page timing out.
  const reading = Promise.all([
    warm([...new Set([...DEFAULT_WARM, ...names])]).catch(() => undefined),
    warmRegistry().catch(() => undefined),
    warmOutcomes().catch(() => undefined),
    warmPaidRatings().catch(() => undefined),
    warmKernelRecords().catch(() => undefined),
  ]);
  await withTimeout(reading, 9_000);
  /*
    A page that shows the market (`market: true`) is never rendered from the
    committed crawl. On a cold instance the first reading is waited for a while
    longer (it took about 14 s, 13 Dec); past that the page fails, so the edge
    keeps its last good copy and the reading finishes for the next request.
    Routes that only need an agent's endpoint (a relay, a status check) keep
    going on what this instance holds.
  */
  if (opts.market && !(await marketHeld())) {
    await withTimeout(reading, 21_000);
    // A build is never failed for it: the page is rendered again within five minutes of going live.
    if (!(await marketHeld()) && process.env.NEXT_PHASE !== "phase-production-build") throw new MarketNotHeld();
  }
  scheduleRefresh();
  // If the outside pinger has gone quiet, a page served starts the scheduled work itself.
  keepClock();
}
