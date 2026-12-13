/**
 * The live spine for a person's own wallet: the turns of the agents on their
 * leash, as they land, for the app (/app).
 *
 * One poll of leash_runs per instance (each run joined to its leash for the
 * wallet it acts on and the main wallet that granted it), shared by every open
 * wallet stream and fanned out by wallet: a hundred people watching cost one
 * query every few seconds. A run's row id is the stream's cursor. A stream
 * that reconnects with Last-Event-ID is sent exactly that wallet's turns after
 * it, read from the table, so nothing is skipped; the browser drops an id it
 * already has, so nothing is shown twice.
 *
 * A row id is handed out when its insert starts and becomes visible when it
 * commits, so a lower id can appear after a higher one. The poll re-reads a
 * few ids behind the highest it has seen and drops those it already sent, so
 * a late commit still lands. No new table and no trigger: the cursor is the
 * id leash_runs already has.
 */

import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";

export interface WalletRunEvent {
  /** The leash_runs row id: the stream's cursor. */
  id: number;
  leashId: string;
  /** The wallet the agent acts on, lowercase. */
  wallet: string;
  /** The main wallet that granted the leash, lowercase, when it is another. */
  owner: string | null;
  slug: string;
  run: { at: string; outcome: string; reason: string; readings: Record<string, unknown>; txs: { step: string; tx: string }[] };
}

export interface WalletRunRow {
  id: string | number;
  leash_id: string;
  wallet: string;
  owner: string | null;
  slug: string;
  at: Date | string;
  outcome: string;
  reason: string;
  readings: Record<string, unknown> | null;
  txs: { step: string; tx: string }[] | null;
}

const POLL_MS = 4_000;
/** Ids behind the highest seen that each poll reads again, for inserts that committed late. */
export const LOOKBACK = 50;
const SEEN_MAX = 2_000;
const IDLE_STOP_MS = 30_000;

export function toEvent(r: WalletRunRow): WalletRunEvent {
  const wallet = r.wallet.toLowerCase();
  const owner = r.owner ? r.owner.toLowerCase() : null;
  return {
    id: Number(r.id),
    leashId: r.leash_id,
    wallet,
    owner: owner && owner !== wallet ? owner : null,
    slug: r.slug,
    run: { at: new Date(r.at).toISOString(), outcome: r.outcome, reason: r.reason, readings: r.readings ?? {}, txs: r.txs ?? [] },
  };
}

/** Who a turn is for: the wallet the agent acts on, and the main wallet that granted the leash. */
export const walletsOf = (e: WalletRunEvent): string[] => (e.owner ? [e.wallet, e.owner] : [e.wallet]);

/**
 * Of the rows a poll read, the ones to send now, oldest first: above the
 * floor (the history before this instance started watching) and not sent
 * already. Pure, for tests.
 */
export function toSend(rows: WalletRunEvent[], floor: number, sent: ReadonlySet<number>): WalletRunEvent[] {
  return rows.filter((e) => e.id > floor && !sent.has(e.id)).sort((a, b) => a.id - b.id);
}

const watchers = new Map<string, Set<(e: WalletRunEvent) => void>>();
const sent = new Set<number>();
const sentOrder: number[] = [];
/** History ends here for this instance: the newest id when it began watching. */
let floor: number | null = null;
let maxId: number | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let idleSince: number | null = null;
let busy = false;

/** The three reads the hub makes, as one seam: the table in production, a stand-in in tests. */
export const store = {
  /** The newest leash_runs id, or null when the table cannot be read. */
  async newest(): Promise<number | null> {
    if (!pg || !(await ensureTables())) return null;
    const [m] = (await pg`select coalesce(max(id), 0)::text as id from leash_runs`) as { id: string }[];
    return Number(m?.id ?? 0);
  },
  /** Every turn after an id, oldest first. */
  async since(from: number): Promise<WalletRunRow[]> {
    if (!pg) return [];
    return (await pg`
      select r.id, r.leash_id, l.wallet, l.owner, l.slug, r.at, r.outcome, r.reason, r.readings, r.txs
      from leash_runs r join user_leashes l on l.id = r.leash_id
      where r.id > ${from} order by r.id asc limit 200
    `) as WalletRunRow[];
  },
  /** One wallet's turns after an id, as the wallet it acts on or the main wallet that granted it, oldest first. */
  async missedFor(wallet: string, after: number): Promise<WalletRunRow[]> {
    if (!pg) return [];
    return (await pg`
      select r.id, r.leash_id, l.wallet, l.owner, l.slug, r.at, r.outcome, r.reason, r.readings, r.txs
      from leash_runs r join user_leashes l on l.id = r.leash_id
      where r.id > ${after} and (lower(l.wallet) = ${wallet} or lower(l.owner) = ${wallet})
      order by r.id asc limit 100
    `) as WalletRunRow[];
  },
};

function remember(id: number) {
  if (sent.has(id)) return;
  sent.add(id);
  sentOrder.push(id);
  if (sentOrder.length > SEEN_MAX) sent.delete(sentOrder.shift()!);
}

async function prime(): Promise<boolean> {
  if (floor !== null) return true;
  const newest = await store.newest();
  if (newest === null) return false;
  floor = newest;
  maxId = newest;
  return true;
}

async function poll(): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    if (!(await prime()) || floor === null) return;
    const from = Math.max(floor, (maxId ?? floor) - LOOKBACK);
    const rows = await store.since(from);
    for (const e of toSend(rows.map(toEvent), floor, sent)) {
      remember(e.id);
      maxId = Math.max(maxId ?? 0, e.id);
      for (const w of walletsOf(e)) for (const l of watchers.get(w) ?? []) l(e);
    }
  } catch {
    // A failed poll is tried again on the next beat; nothing is invented meanwhile.
  } finally {
    busy = false;
    if (!watchers.size && idleSince !== null && Date.now() - idleSince > IDLE_STOP_MS && timer) {
      clearInterval(timer);
      timer = null;
      // Nobody watched in between, so the next watcher starts from the table's newest id again.
      floor = null;
      maxId = null;
    }
  }
}

/** Clears what this instance holds, and its clock: for tests. */
export function resetWalletLive(): void {
  watchers.clear();
  sent.clear();
  sentOrder.length = 0;
  floor = null;
  maxId = null;
  if (timer) clearInterval(timer);
  timer = null;
  idleSince = null;
  busy = false;
}

/** One poll, now: for tests, which drive the hub themselves. */
export const pollNow = (): Promise<void> => poll();

/**
 * Watches one wallet's turns. Returns that wallet's turns after `after` (the
 * last row id its browser saw), oldest first, the cursor a first connection
 * starts from, and a function to stop watching.
 */
export async function watchWallet(
  wallet: string,
  after: number | null,
  on: (e: WalletRunEvent) => void,
): Promise<{ missed: WalletRunEvent[]; cursor: number | null; ready: boolean; stop: () => void }> {
  const w = wallet.toLowerCase();
  const ready = await prime().catch(() => false);
  /*
    Listen first and hold what lands meanwhile, then read what was missed:
    a turn the poll sends while the table is being read is in one or the
    other, never in neither. The browser drops an id it already has.
  */
  let held: WalletRunEvent[] | null = [];
  const relay = (e: WalletRunEvent) => (held ? held.push(e) : on(e));
  const set = watchers.get(w) ?? new Set();
  set.add(relay);
  watchers.set(w, set);
  idleSince = null;
  if (!timer) timer = setInterval(() => void poll(), POLL_MS);
  let missed: WalletRunEvent[] = [];
  if (ready && after !== null) missed = (await store.missedFor(w, after).catch(() => [] as WalletRunRow[])).map(toEvent);
  const byId = new Map([...missed, ...held].map((e) => [e.id, e]));
  held = null;
  return {
    missed: [...byId.values()].sort((a, b) => a.id - b.id),
    cursor: maxId,
    ready,
    stop: () => {
      const s = watchers.get(w);
      s?.delete(relay);
      if (s && !s.size) watchers.delete(w);
      if (!watchers.size) idleSince = Date.now();
    },
  };
}
