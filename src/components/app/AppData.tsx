"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useIdentity } from "@/lib/identity/useIdentity";
import { activityOf, agentsOf, crewRunOf, HOUSE_CREW, houseNeedsOf, needsOf, type ActivityRow, type HireIn, type HouseIn, type LeashIn, type MoveIn, type NeedItem, type RefundDue, type WalletFunds, type YourAgent } from "@/lib/view/yours";
import { escrowOf, type EscrowItem, type JobIn } from "@/lib/view/escrow";
import { DEMO_ADDRESS } from "@/lib/demo-address";
import { useLive } from "@/lib/live/useLive";
import { BEAT_MS, beatOf, type CrewBeat, type CrewRun } from "@/lib/live/crew";
import { useWalletLive, type WalletLiveStatus } from "@/lib/live/useWalletLive";
import type { AgentSession } from "@/lib/view/altana";
import { bnbOfRun } from "@/components/scenes/Watch";
import { WITHDRAW_KEEPS_BNB } from "@/lib/leash/relay-fee";
import { mergeChecks, ownedWallets, type OwnedWallet, type WalletCheck } from "@/lib/core/checks";

/** One source's reading: still coming, read, or not read (and why). An unread source is never shown as nothing. */
export type Read<T> = { state: "loading" } | { state: "ok"; data: T; at: string } | { state: "unread"; why: string };

/** The wallet check, as GET /api/v1/diagnose/{address} serves it (what the app reads of it): lib/core/checks. */
export type { WalletCheck, CheckWallet } from "@/lib/core/checks";

export interface AppData {
  address: string | null;
  leashes: Read<LeashIn[]>;
  hires: Read<HireIn[]>;
  /** Money the person moved for a leash (funding sends, withdrawals), read with the leashes. */
  moves: Read<MoveIn[]>;
  /** Each escrowed job of theirs that may still hold money, with where it is (lib/view/escrow). */
  escrow: Read<EscrowItem[]>;
  /** The person's money, read from the chain: their own wallet, with every passkey wallet an agent of theirs works on added in (lib/core/checks). */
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
  /** On our demo account: the session each of our agents acts through, as the KeyStore holds it (GET /api/v1/altana); null for any other wallet. */
  sessions: Read<DemoSessions> | null;
  /** Hires this wallet made that are our own tests (it is one of our team wallets): left out of its agents and activity, counted here. */
  testHires: number;
  /** The BNB price in USDT the page has read (the wallet check, or a keeper's turn), for a scene that reads none itself; null when none was. */
  bnbUsd: number | null;
  demo: boolean;
  refresh: () => void;
}

/** The sessions our agents act through on the demo account, and where they are held. */
export interface DemoSessions {
  agents: AgentSession[];
  keystore: string | null;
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

const EMPTY: AppData = { address: null, leashes: { state: "loading" }, hires: { state: "loading" }, moves: { state: "loading" }, escrow: { state: "loading" }, check: { state: "loading" }, agents: [], needs: [], activity: [], live: "idle", beats: {}, house: null, sessions: null, testHires: 0, bnbUsd: null, demo: false, refresh: () => undefined };
const Ctx = createContext<AppData>(EMPTY);

async function getJson<T>(url: string, pick: (j: unknown) => T): Promise<Read<T>> {
  try {
    const r = await fetch(url, { cache: "no-store" });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; data?: unknown; error?: string } | null;
    // The API's own refusal is worded for programs ("rate limited: 10 requests per 60s"); a person gets what it means and what to do.
    if (r.status === 429) {
      const after = Number(r.headers.get("retry-after"));
      return { state: "unread", why: `Too many reads from this browser in the last minute. Read again ${after > 0 && after < 120 ? `in ${Math.ceil(after)} s` : "in a moment"}.` };
    }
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
  // Their other wallets (an agent's passkey wallet they own), and each one's check, by address.
  const [owned, setOwned] = useState<OwnedWallet[]>([]);
  const [ownedChecks, setOwnedChecks] = useState<Record<string, Read<WalletCheck>>>({});
  const [moves, setMoves] = useState<Read<MoveIn[]>>({ state: "loading" });
  const [escrow, setEscrow] = useState<Read<EscrowItem[]>>({ state: "loading" });
  const [now, setNow] = useState(() => Date.now());
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const shown = useRef<string | null>(null);
  const [beats, setBeats] = useState<Record<string, Beat>>({});
  const [house, setHouse] = useState<Read<HouseIn[]> | null>(null);
  const [sessions, setSessions] = useState<Read<DemoSessions> | null>(null);
  const [testHires, setTestHires] = useState(0);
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
      setOwned([]);
      setOwnedChecks({});
      setMoves({ state: "loading" });
      setEscrow({ state: "loading" });
      setHouse(null);
      setSessions(null);
      setTestHires(0);
    }
    setNow(Date.now());
    // Lowercase: the API checks a mixed-case address against its checksum, and a pasted one may not carry it.
    const a = address.toLowerCase();
    void getJson(`/api/leash?address=${a}`, (d) => d as { leashes?: LeashIn[]; moves?: MoveIn[] | null }).then((got) => {
      if (gone) return;
      const r: Read<LeashIn[]> = got.state === "ok" ? { state: "ok", at: got.at, data: got.data.leashes ?? [] } : got;
      setLeashes(r);
      // Moves the record could not read come back null: said as not read, never as none.
      setMoves(got.state !== "ok" ? got : Array.isArray(got.data.moves) ? { state: "ok", at: got.at, data: got.data.moves } : { state: "unread", why: "The record of money moved could not be read just now." });
      if (r.state !== "ok") return;
      // An agent on their leash may work on a passkey wallet they own: its money is theirs, read with their own.
      const others = ownedWallets(r.data, a, CREW_NAMES);
      setOwned(others);
      setOwnedChecks((was) => Object.fromEntries(others.map((o) => [o.address, was[o.address] ?? ({ state: "loading" } as const)])));
      for (const o of others) void getJson(`/api/v1/diagnose/${o.address}`, (d) => d as WalletCheck).then((x) => !gone && setOwnedChecks((was) => ({ ...was, [o.address]: x })));
    });
    // A wallet we run tests from: its hires are our own tests of hiring, never shown as the person's own demand. A person's own wallet keeps its hires, whoever they are.
    void getJson(`/api/v1/wallets/${a}/hires`, (d) => d as { hires?: HireIn[]; team?: boolean; person?: boolean }).then((r) => {
      if (gone) return;
      if (r.state !== "ok") return setHires(r);
      const list = r.data.hires ?? [];
      const team = r.data.team === true && r.data.person !== true;
      setTestHires(team ? list.filter((h) => !h.sponsored).length : 0);
      setHires({ state: "ok", at: r.at, data: team ? [] : list });
    });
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
      void getJson(`/api/v1/altana`, (d) => d as { agents?: AgentSession[]; contracts?: { name: string; address: string }[] }).then((r) => {
        if (gone) return;
        if (r.state !== "ok") return setSessions(r);
        if (!Array.isArray(r.data.agents)) return setSessions({ state: "unread", why: "It answered without its sessions." });
        const keystore = r.data.contracts?.find((c) => c.name === "Session KeyStore")?.address ?? null;
        setSessions({ state: "ok", at: r.at, data: { agents: r.data.agents, keystore } });
      });
    }
    return () => {
      gone = true;
    };
  }, [address, tick]);

  /*
    Each escrowed job that may still hold the person's money is asked of the
    kernel and its policy: one not yet delivered, or delivered within the last
    eight days (the dispute window is seven, plus the half hour to deliver).
    Newest twelve, so a long record costs little. A job the kernel did not
    answer for is kept as "not read", never guessed at.
  */
  useEffect(() => {
    if (hires.state !== "ok") return;
    let gone = false;
    const recent = Date.now() - 8 * 86_400_000;
    const open = hires.data
      .filter((h) => h.kind === "escrow-job" && !h.sponsored && h.jobId && (!h.completed || (h.at ? Date.parse(h.at) > recent : true)))
      .slice(0, 12);
    if (!open.length) {
      setEscrow({ state: "ok", at: new Date().toISOString(), data: [] });
      return;
    }
    void Promise.all(open.map(async (h) => [h.jobId!, await getJson(`/api/escrow/jobs/${h.jobId}`, (d) => d as JobIn)] as const)).then((reads) => {
      if (gone) return;
      const jobs = Object.fromEntries(reads.map(([id, r]) => [id, r.state === "ok" ? r.data : null]));
      const items = escrowOf(
        open.map((h) => ({ jobId: h.jobId!, agentId: h.agentId, agentName: h.agentName, asset: h.asset, amount: h.amount, at: h.at, tx: h.tx })),
        jobs,
        Date.now(),
      );
      setEscrow({ state: "ok", at: new Date().toISOString(), data: items });
    });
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

  const merged = useMemo(
    () => (address ? mergeChecks(check, id.kind === "watch" ? "This wallet" : "Your wallet", owned.map((o) => ({ ...o, read: ownedChecks[o.address] ?? { state: "loading" } })), address) : check),
    [address, check, owned, ownedChecks, id.kind],
  );

  const value = useMemo<AppData>(() => {
    const check = merged;
    const ls = leashes.state === "ok" ? leashes.data : [];
    const hs = hires.state === "ok" ? hires.data : [];
    const ms = moves.state === "ok" ? moves.data : [];
    const es = escrow.state === "ok" ? escrow.data : [];
    // An undelivered job past its expiry: the money waits for them to take back.
    const refunds: RefundDue[] = es.filter((e) => e.canRefund && e.raw).map((e) => ({ jobId: e.jobId, agentId: e.agentId, agentName: e.agentName, budget: e.raw!, asset: e.asset }));
    // Each passkey wallet's BNB (the relay's fee) and its worth, where read.
    const wallets: WalletFunds[] = owned.map((o) => fundsOf(o.address, ownedChecks[o.address]));
    const hl = house?.state === "ok" ? house.data : [];
    const venus = check.state === "ok" ? check.data.venus : null;
    const agents = agentsOf({ leashes: ls, hires: hs, house: hl, now });
    const checked = check.state === "ok" ? (check.data.idle?.bnbUsd ?? null) : null;
    const keeper = agents.find((x) => x.job === "rebalancing" && (x.leash?.runs[0] ?? x.house?.runs[0]));
    const bnbUsd = checked !== null && checked > 0 ? checked : bnbOfRun(keeper?.leash?.runs[0] ?? keeper?.house?.runs[0] ?? null);
    return {
      address,
      leashes,
      hires,
      moves,
      escrow,
      check,
      agents,
      needs: [...needsOf({ leashes: ls, venus, refunds, wallets, now, watching: id.kind === "watch" }), ...houseNeedsOf(agents)].sort((x, y) => x.rank - y.rank),
      activity: activityOf({ leashes: ls, hires: hs, house: hl, moves: ms, escrow: es, now }),
      // On the demo account its agents' turns come by our agents' own stream: say that stream's state.
      live: demo ? houseLive : live,
      beats,
      house: demo ? (house ?? { state: "loading" }) : null,
      sessions: demo ? (sessions ?? { state: "loading" }) : null,
      testHires,
      bnbUsd,
      demo,
      refresh,
    };
  }, [address, leashes, hires, moves, escrow, merged, owned, ownedChecks, now, live, houseLive, beats, house, sessions, testHires, demo, refresh, id.kind]);

  return (
    <Ctx.Provider value={address ? value : { ...EMPTY, refresh }}>
      {demo ? <HouseLiveBridge onTurn={onHouseTurn} onStatus={setHouseLive} /> : null}
      {children}
    </Ctx.Provider>
  );
}

const CREW_NAMES: Record<string, string> = Object.fromEntries(HOUSE_CREW.map((c) => [c.slug, c.name]));

/** A passkey wallet's BNB and its worth from its check; null for what was not read. */
function fundsOf(address: string, r: Read<WalletCheck> | undefined): WalletFunds {
  if (!r || r.state !== "ok") return { address, bnb: null, usd: null };
  const idle = r.data.idle;
  const v = r.data.venus;
  const bnb = idle ? (idle.holdings.find((h) => h.symbol === "BNB")?.amount ?? 0) : null;
  const supply = v ? (v.suppliedUsd ?? null) : 0;
  const usd = idle && supply !== null ? idle.totalUsd + supply + (v?.collateralUsd ?? 0) - (v?.borrowUsd ?? 0) : null;
  // A withdrawal leaves a little BNB to pay its relay; that part is not "left" for the person to take.
  const kept = bnb !== null && idle ? Math.min(bnb, Number(WITHDRAW_KEEPS_BNB) / 1e18) * idle.bnbUsd : null;
  const backUsd = usd !== null && kept !== null ? Math.max(0, usd - kept) : null;
  return { address, bnb, usd, backUsd };
}

/** GET /api/v1/agents/{slug}/runs, as the app reads it. */
interface HouseRuns {
  paused: { reason?: string } | string | null;
  cadenceMinutes: number | null;
  runs: HouseRunIn[];
  /** Its newest turn that sent something, however far back; null when it never has. */
  lastAction?: HouseRunIn | null;
}

type HouseRunIn = { at: string; mode: CrewRun["mode"]; outcome: CrewRun["outcome"]; reason: string; readings?: Record<string, unknown> | null; txs?: { step: string; tx: string }[] | null };
const runIn = (r: HouseRunIn): CrewRun => ({ at: r.at, mode: r.mode, outcome: r.outcome, reason: r.reason, readings: r.readings ?? {}, txs: r.txs ?? [] });

function houseIn(c: (typeof HOUSE_CREW)[number], d: HouseRuns): HouseIn {
  const paused = typeof d.paused === "string" ? { reason: d.paused } : d.paused && typeof d.paused === "object" ? { reason: d.paused.reason ?? "Paused by us." } : null;
  return {
    slug: c.slug,
    tokenId: c.tokenId,
    name: c.name,
    job: c.job,
    cadenceMin: d.cadenceMinutes ?? null,
    paused,
    runs: (d.runs ?? []).map(runIn),
    lastAction: d.lastAction ? runIn(d.lastAction) : null,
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

/**
 * Whether "nothing needs you" can be said yet. Everything a need rests on must
 * be read: the leashes, the hires, the wallet and each passkey wallet beside it
 * (the relay's BNB lives there), and the escrow (a refund due). A merged check
 * is "ok" while a passkey wallet is still reading, so its parts are asked too:
 * the desk said "Nothing needs you" a minute before the relay need landed (R2).
 */
export function needsRead(data: Pick<AppData, "leashes" | "hires" | "check" | "escrow" | "demo" | "house">): "loading" | "unread" | "ok" {
  const parts = data.check.state === "ok" ? (data.check.data.wallets ?? []) : [];
  if (data.leashes.state === "loading" || data.hires.state === "loading" || data.check.state === "loading" || data.escrow.state === "loading") return "loading";
  if (data.demo && (data.house === null || data.house.state === "loading")) return "loading";
  if (parts.some((w) => w.state === "loading")) return "loading";
  if (data.check.state === "unread" || data.leashes.state === "unread" || data.escrow.state === "unread" || parts.some((w) => w.state === "unread")) return "unread";
  return "ok";
}
