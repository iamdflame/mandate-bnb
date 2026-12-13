"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useIdentity } from "@/lib/identity/useIdentity";
import { activityOf, agentsOf, crewRunOf, HOUSE_CREW, houseNeedsOf, needsOf, type ActivityRow, type HireIn, type HouseIn, type LeashIn, type NeedItem, type RefundDue, type YourAgent } from "@/lib/view/yours";
import { DEMO_ADDRESS } from "@/lib/demo-address";
import { useLive } from "@/lib/live/useLive";
import { BEAT_MS, beatOf, type CrewBeat, type CrewRun } from "@/lib/live/crew";
import { useWalletLive, type WalletLiveStatus } from "@/lib/live/useWalletLive";

/** One source's reading: still coming, read, or not read (and why). An unread source is never shown as nothing. */
export type Read<T> = { state: "loading" } | { state: "ok"; data: T; at: string } | { state: "unread"; why: string };

/** The wallet check, as GET /api/v1/diagnose/{address} serves it (what the app reads of it). */
export interface WalletCheck {
  blockNumber: string | null;
  venus: { healthFactor?: number | null; collateralUsd?: number; borrowUsd?: number; liquidityUsd?: number; shortfallUsd?: number; markets?: { symbol: string; collateralUsd: number; borrowUsd: number; collateralFactor: number; liquidationThreshold?: number }[]; active?: boolean } | null;
  positions: { tokenId: string; symbol0: string | null; symbol1: string | null; fee: number; tickLower: number; tickUpper: number; tick: number | null; inRange: boolean | null; ticksOut: number; closed: boolean; decimals0?: number | null; decimals1?: number | null }[];
  idle: { holdings: { symbol: string; amount: number; usd: number }[]; totalUsd: number; bnbUsd: number } | null;
  unread: string[];
}

export interface AppData {
  address: string | null;
  leashes: Read<LeashIn[]>;
  hires: Read<HireIn[]>;
  check: Read<WalletCheck>;
  agents: YourAgent[];
  needs: NeedItem[];
  activity: ActivityRow[];
  /** The wallet's live stream: whether a turn reaches the desk as it lands. */
  live: WalletLiveStatus;
  /** The one-off a turn that just landed plays on its agent, by agent ref, with the turn's own words. */
  beats: Record<string, Beat>;
  /** Watching our demo account: our four agents' records, read for it; null for any other wallet. */
  house: Read<HouseIn[]> | null;
  demo: boolean;
  refresh: () => void;
}

export interface Beat {
  beat: CrewBeat;
  id: number;
  reason: string;
  outcome: string;
  /** The turn itself, so its scene is drawn from what this turn read while it plays. */
  run: CrewRun;
}

/** How long a beat holds the stage: its motion (lib/live/crew BEAT_MS), and long enough to read the words. */
const BEAT_HOLD_MS = 6_000;
/** A turn older than this, met on a reconnect after time away, refreshes the desk without a show. */
const FRESH_MS = 120_000;

const EMPTY: AppData = { address: null, leashes: { state: "loading" }, hires: { state: "loading" }, check: { state: "loading" }, agents: [], needs: [], activity: [], live: "idle", beats: {}, house: null, demo: false, refresh: () => undefined };
const Ctx = createContext<AppData>(EMPTY);

async function getJson<T>(url: string, pick: (j: unknown) => T): Promise<Read<T>> {
  try {
    const r = await fetch(url, { cache: "no-store" });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; data?: unknown; error?: string } | null;
    if (!r.ok || !j || j.ok === false) return { state: "unread", why: j?.error ?? `It answered ${r.status}.` };
    return { state: "ok", data: pick(j.data), at: new Date().toISOString() };
  } catch {
    return { state: "unread", why: "It could not be reached just now." };
  }
}

/**
 * What the app knows about the person's own wallet, read once and shared by
 * the sidebar (its pins and the Needs you badge) and every section: their
 * leashes with each agent's runs, the agents they hired, and the wallet check
 * (Venus loan, PancakeSwap positions, idle cash) read from the chain. Read
 * again when the person changes, when the tab comes back, and every minute
 * while it is visible.
 */
export function AppDataProvider({ children }: { children: ReactNode }) {
  const id = useIdentity();
  const address = id.address;
  const [leashes, setLeashes] = useState<Read<LeashIn[]>>({ state: "loading" });
  const [hires, setHires] = useState<Read<HireIn[]>>({ state: "loading" });
  const [check, setCheck] = useState<Read<WalletCheck>>({ state: "loading" });
  const [refunds, setRefunds] = useState<RefundDue[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const shown = useRef<string | null>(null);
  const [beats, setBeats] = useState<Record<string, Beat>>({});
  const [house, setHouse] = useState<Read<HouseIn[]> | null>(null);
  const [houseLive, setHouseLive] = useState<WalletLiveStatus>("idle");
  const demo = Boolean(address && address.toLowerCase() === DEMO_ADDRESS.toLowerCase());

  // A turn that just landed plays once on the agent that took it; one met on a reconnect after time away does not.
  const play = useCallback((ref: string, id: number, run: CrewRun) => {
    const beat = beatOf(run);
    if (!beat || Date.now() - Date.parse(run.at) > FRESH_MS) return;
    setBeats((b) => ({ ...b, [ref]: { beat, id, reason: run.reason, outcome: run.outcome, run } }));
    window.setTimeout(
      () =>
        setBeats((b) => {
          if (b[ref]?.id !== id) return b;
          const rest = { ...b };
          delete rest[ref];
          return rest;
        }),
      Math.max(BEAT_MS[beat], BEAT_HOLD_MS),
    );
  }, []);

  // A turn on this wallet lands: read the desk again, and play it.
  const live = useWalletLive(address, (e) => {
    refresh();
    play(`leash.${e.slug}.${e.wallet}`, e.id, crewRunOf(e.run as LeashIn["runs"][number]));
  });
  // One of ours takes a turn on the demo account (the house stream, open only while it is watched).
  const onHouseTurn = useCallback(
    (slug: string, id: number, run: CrewRun) => {
      refresh();
      play(`house.${slug}`, id, run);
    },
    [play, refresh],
  );

  useEffect(() => {
    if (!address) return;
    let gone = false;
    // Another wallet: what was read for the last one is not this one's, so it goes back to loading. A re-read keeps it on screen.
    if (shown.current !== address) {
      shown.current = address;
      setLeashes({ state: "loading" });
      setHires({ state: "loading" });
      setCheck({ state: "loading" });
      setRefunds([]);
      setHouse(null);
    }
    setNow(Date.now());
    // Lowercase: the API checks a mixed-case address against its checksum, and a pasted one may not carry it.
    const a = address.toLowerCase();
    void getJson(`/api/leash?address=${a}`, (d) => (d as { leashes: LeashIn[] }).leashes ?? []).then((r) => !gone && setLeashes(r));
    void getJson(`/api/v1/wallets/${a}/hires`, (d) => (d as { hires: HireIn[] }).hires ?? []).then((r) => !gone && setHires(r));
    // The chain check is the slow one (positions, loans, balances); it arrives last and never blocks the rest.
    void getJson(`/api/v1/diagnose/${a}`, (d) => d as WalletCheck).then((r) => !gone && setCheck(r));
    // Our demo account: our four agents act on it through sessions its owner granted, so their records are its agents at work.
    if (a === DEMO_ADDRESS.toLowerCase()) {
      void Promise.all(HOUSE_CREW.map((c) => getJson(`/api/v1/agents/${c.slug}/runs?limit=12`, (d) => d as HouseRuns))).then((reads) => {
        if (gone) return;
        const bad = reads.find((r) => r.state === "unread");
        if (bad && bad.state === "unread") return setHouse({ state: "unread", why: bad.why });
        setHouse({ state: "ok", at: new Date().toISOString(), data: HOUSE_CREW.map((c, i) => houseIn(c, (reads[i] as { data: HouseRuns }).data)) });
      });
    }
    return () => {
      gone = true;
    };
  }, [address, tick]);

  /*
    An escrowed job the record does not show as delivered is asked of the
    kernel: still funded past its deadline means the person's money waits for
    them to take back. Only those jobs, newest eight, so a long record costs
    nothing extra.
  */
  useEffect(() => {
    if (hires.state !== "ok") return;
    let gone = false;
    const open = hires.data.filter((h) => h.kind === "escrow-job" && !h.completed && !h.sponsored && h.jobId).slice(0, 8);
    if (!open.length) {
      setRefunds([]);
      return;
    }
    void Promise.all(
      open.map(async (h): Promise<RefundDue | null> => {
        const r = await getJson(`/api/escrow/jobs/${h.jobId}`, (d) => d as { status: string; expiredAt: number; budget: string });
        if (r.state !== "ok" || r.data.status !== "FUNDED" || r.data.expiredAt * 1000 > Date.now()) return null;
        return { jobId: h.jobId!, agentId: h.agentId, agentName: h.agentName, budget: r.data.budget, asset: h.asset };
      }),
    ).then((list) => !gone && setRefunds(list.filter((x): x is RefundDue => x !== null)));
    return () => {
      gone = true;
    };
  }, [hires]);

  // Back to the tab, or a minute gone while watching: read again.
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    const t = window.setInterval(() => document.visibilityState === "visible" && refresh(), 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(t);
    };
  }, [refresh]);

  const value = useMemo<AppData>(() => {
    const ls = leashes.state === "ok" ? leashes.data : [];
    const hs = hires.state === "ok" ? hires.data : [];
    const hl = house?.state === "ok" ? house.data : [];
    const venus = check.state === "ok" ? check.data.venus : null;
    const agents = agentsOf({ leashes: ls, hires: hs, house: hl, now });
    return {
      address,
      leashes,
      hires,
      check,
      agents,
      needs: [...needsOf({ leashes: ls, venus, refunds, now }), ...houseNeedsOf(agents)].sort((x, y) => x.rank - y.rank),
      activity: activityOf({ leashes: ls, hires: hs, house: hl }),
      // On the demo account its agents' turns come by our agents' own stream: say that stream's state.
      live: demo ? houseLive : live,
      beats,
      house: demo ? (house ?? { state: "loading" }) : null,
      demo,
      refresh,
    };
  }, [address, leashes, hires, check, refunds, now, live, houseLive, beats, house, demo, refresh]);

  return (
    <Ctx.Provider value={address ? value : { ...EMPTY, refresh }}>
      {demo ? <HouseLiveBridge onTurn={onHouseTurn} onStatus={setHouseLive} /> : null}
      {children}
    </Ctx.Provider>
  );
}

/** GET /api/v1/agents/{slug}/runs, as the app reads it. */
interface HouseRuns {
  paused: { reason?: string } | string | null;
  cadenceMinutes: number | null;
  runs: { at: string; mode: CrewRun["mode"]; outcome: CrewRun["outcome"]; reason: string; readings?: Record<string, unknown> | null; txs?: { step: string; tx: string }[] | null }[];
}

function houseIn(c: (typeof HOUSE_CREW)[number], d: HouseRuns): HouseIn {
  const paused = typeof d.paused === "string" ? { reason: d.paused } : d.paused && typeof d.paused === "object" ? { reason: d.paused.reason ?? "Paused by us." } : null;
  return {
    slug: c.slug,
    tokenId: c.tokenId,
    name: c.name,
    job: c.job,
    cadenceMin: d.cadenceMinutes ?? null,
    paused,
    runs: (d.runs ?? []).map((r) => ({ at: r.at, mode: r.mode, outcome: r.outcome, reason: r.reason, readings: r.readings ?? {}, txs: r.txs ?? [] })),
  };
}

/**
 * Listens to our agents' own stream (lib/live/useLive) while the demo account
 * is watched, and hands each turn that lands to the desk once. Mounted only
 * then, so watching any other wallet opens no second stream.
 */
function HouseLiveBridge({ onTurn, onStatus }: { onTurn: (slug: string, id: number, run: CrewRun) => void; onStatus: (s: WalletLiveStatus) => void }) {
  const live = useLive();
  const seen = useRef(new Set<number>());
  useEffect(() => onStatus(live.status), [live.status, onStatus]);
  useEffect(() => {
    for (const [slug, b] of Object.entries(live.beats)) {
      if (seen.current.has(b.id)) continue;
      seen.current.add(b.id);
      const r = live.runs.find((x) => x.id === b.id);
      if (r) onTurn(slug, b.id, r.run);
    }
  }, [live.beats, live.runs, onTurn]);
  return null;
}

export const useAppData = () => useContext(Ctx);
