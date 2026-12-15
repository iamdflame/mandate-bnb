"use client";

/**
 * The wallet's core: the wallet and its agents at work, live. One dark stage
 * (components/core/stage) with its HUD written over it in HTML, so every
 * word stays crisp, selectable and read by screen readers; then the money,
 * one card per agent with the series of what it watches, and its turns.
 *
 * What plays on the stage, and when:
 *   on open   each agent's newest turn, once, said with its age
 *   live      a turn as it lands on the wallet's stream (AppData beats)
 *   replay    the last 24 h of recorded turns as a time-lapse, said so with
 *             its speed and the replayed clock; or one agent's last action
 * Nothing else is an event. Pause motion and reduced motion hold a still.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ExternalLink, History, Pause, Play as PlayIcon, Square } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useAppData } from "@/components/app/AppData";
import { useMotion } from "@/components/app/Motion";
import { MASK, Val, useHideValues, useMask } from "@/components/app/HideValues";
import { moneyText } from "@/components/app/Funds";
import { AMBER, COLOR, SEAL } from "@/components/lab/core/bot";
import type { CrewRun } from "@/lib/live/crew";
import { crewRunOf, type LeashIn, type YourAgent } from "@/lib/view/yours";
import { sinceText, untilText, whenUtc } from "@/lib/view/format";
import { txUrl } from "@/lib/config";
import { accountOf, agentsOn, eventOfRun, eventsOf, poolOf, timelapse, venusOf, type CoreAgent, type CoreEvent, type CorePoint } from "@/lib/core/wallet";
import { MARKET_SHOWN, PLAY_MS, RED, botAt, drawStage, layoutStage, midOf, progress, type Gauge, type Play, type StageLayout } from "./stage";

const DAY = 86_400_000;
/** A 24 h time-lapse plays in this long. */
const REPLAY_MS = 48_000;
const T0 = typeof performance !== "undefined" ? performance.now() : 0;
const clock = () => (typeof performance !== "undefined" ? performance.now() - T0 : 0);

// ---------------------------------------------------------------- history

type RunIn = { at: string; mode: CrewRun["mode"]; outcome: CrewRun["outcome"]; reason: string; readings?: Record<string, unknown> | null; txs?: { step: string; tx: string }[] | null };
const runIn = (r: RunIn): CrewRun => ({ at: r.at, mode: r.mode, outcome: r.outcome, reason: r.reason, readings: r.readings ?? {}, txs: r.txs ?? [] });

/**
 * Up to 100 turns per agent on the wallet, read once per wallet, for the
 * series its card draws and the replay; a turn that lands on the stream is
 * added to the front. The desk's own read keeps its short page of turns.
 */
function useHistory(address: string | null, agents: YourAgent[]): Record<string, CrewRun[]> {
  const [hist, setHist] = useState<Record<string, CrewRun[]>>({});
  const { beats } = useAppData();
  const refs = agents
    .filter((a) => a.kind !== "hire")
    .map((a) => a.ref)
    .sort()
    .join(",");
  useEffect(() => {
    if (!address || !refs) return;
    let gone = false;
    const a = address.toLowerCase();
    const house = agents.filter((x) => x.kind === "house" && x.slug);
    const leashed = agents.some((x) => x.kind === "leash");
    void Promise.all([
      ...house.map(async (x) => {
        try {
          const r = await fetch(`/api/v1/agents/${x.slug}/runs?limit=100`, { cache: "no-store" });
          const j = (await r.json()) as { ok?: boolean; data?: { runs?: RunIn[] } };
          return j.ok && j.data?.runs ? ([[x.ref, j.data.runs.map(runIn)]] as [string, CrewRun[]][]) : [];
        } catch {
          return [];
        }
      }),
      (async () => {
        if (!leashed) return [] as [string, CrewRun[]][];
        try {
          const r = await fetch(`/api/leash?address=${a}&runs=100`, { cache: "no-store" });
          const j = (await r.json()) as { ok?: boolean; data?: { leashes?: LeashIn[] } };
          return (j.data?.leashes ?? []).map((l) => [`leash.${l.slug}.${l.wallet.toLowerCase()}`, l.runs.map(crewRunOf)] as [string, CrewRun[]]);
        } catch {
          return [] as [string, CrewRun[]][];
        }
      })(),
    ]).then((lists) => {
      if (gone) return;
      setHist(Object.fromEntries(lists.flat()));
    });
    return () => {
      gone = true;
    };
    // Read again only for another wallet or another set of agents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, refs]);
  // A turn that lands joins the front of its agent's history.
  useEffect(() => {
    setHist((h) => {
      let changed = false;
      const next = { ...h };
      for (const [ref, b] of Object.entries(beats)) {
        const list = next[ref] ?? [];
        if (list.some((r) => r.at === b.run.at)) continue;
        next[ref] = [b.run, ...list].slice(0, 100);
        changed = true;
      }
      return changed ? next : h;
    });
  }, [beats]);
  return hist;
}

// ---------------------------------------------------------------- words

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};
const dayMonth = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
/** "4:12" to the next look, "due now" past it. */
function countdown(iso: string, now: number): string {
  const s = Math.round((Date.parse(iso) - now) / 1000);
  if (s <= 0) return "due now";
  if (s >= 3600) return untilText(iso, now);
  return `in ${Math.floor(s / 60)}:${pad(s % 60)}`;
}
const KIND_WORD: Record<CoreEvent["kind"], string> = { look: "looked", would: "would act", act: "acted", fail: "failed", skip: "skipped", hire: "hired" };
const STATE_TONE: Record<CoreAgent["state"], string> = { awake: "ok", working: "ok", needs: "warn", failed: "err", paused: "dim", dozing: "dim", ready: "dim" };

// ---------------------------------------------------------------- sparkline

/**
 * What an agent watches, over its recorded turns: the reading as a line (a
 * range's band behind it), the line it acts on, a dot where it acted, and a
 * playhead during a replay.
 */
function Spark({ a, head }: { a: CoreAgent; head: number | null }) {
  const pts = a.series;
  if (pts.length < 2) return <div className="wc-spark wc-spark--none">{a.state === "paused" ? "Paused: no turns to draw" : "Not enough turns on record yet"}</div>;
  const W = 300;
  const H = 64;
  const t0 = pts[0]!.t;
  const t1 = pts[pts.length - 1]!.t;
  const log = a.job === "guard";
  const tf = (v: number) => (log ? Math.log10(Math.max(1, v)) : v);
  const vals = pts.flatMap((p) => [p.v, ...(p.lo !== undefined ? [p.lo, p.hi!] : [])]);
  if (a.line) vals.push(a.line.value);
  let lo = Math.min(...vals.map(tf));
  let hi = Math.max(...vals.map(tf));
  if (log) lo = 0;
  if (hi - lo < 1e-9) {
    hi += 1;
    lo -= log ? 0 : 1;
  }
  const pad = (hi - lo) * 0.1;
  lo -= log ? 0 : pad;
  hi += pad;
  const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * W;
  const y = (v: number) => H - ((tf(v) - lo) / (hi - lo)) * H;
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const band = pts.some((p) => p.lo !== undefined)
    ? `M${pts.map((p) => `${x(p.t).toFixed(1)},${y(p.hi ?? p.v).toFixed(1)}`).join("L")}L${[...pts]
        .reverse()
        .map((p) => `${x(p.t).toFixed(1)},${y(p.lo ?? p.v).toFixed(1)}`)
        .join("L")}Z`
    : null;
  const color = a.job ? COLOR[a.job] : "#9fb0b6";
  const hx = head !== null && head >= t0 && head <= t1 ? x(head) : null;
  return (
    <svg className="wc-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${a.seriesLabel ?? "Reading"} over its last ${pts.length} turns, ${dayMonth(t0)} to ${dayMonth(t1)}`}>
      {band ? <path d={band} fill={color} opacity="0.22" /> : null}
      {a.line ? <line x1="0" x2={W} y1={y(a.line.value)} y2={y(a.line.value)} stroke={AMBER} strokeDasharray="3 4" strokeWidth="1" vectorEffect="non-scaling-stroke" /> : null}
      <path d={line} fill="none" stroke={band ? "#f3fbfa" : color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      {pts.map((p, i) => (p.acted || p.failed ? <circle key={i} cx={x(p.t)} cy={y(p.v)} r="3" fill={p.failed ? RED : SEAL} /> : null))}
      {hx !== null ? <line x1={hx} x2={hx} y1="0" y2={H} stroke="#ffffff" strokeWidth="1" vectorEffect="non-scaling-stroke" opacity="0.8" /> : null}
    </svg>
  );
}

// ---------------------------------------------------------------- the component

interface Replay {
  start: number;
  from: number;
  to: number;
  speed: number;
  /** One agent's last action, said with its date, rather than the day's time-lapse. */
  one?: string;
}

/**
 * `focus`: one agent's page. The stage holds that agent alone with the place
 * it works, its card and its turns; the wallet's money stays, since it is
 * what the agent works on.
 */
export default function WalletCore({ title, focus }: { title: string; focus?: string }) {
  const data = useAppData();
  const motion = useMotion();
  const reduced = !!useReducedMotion();
  const still = reduced || motion.paused;
  const mask = useMask();
  const { hidden } = useHideValues();
  const hist = useHistory(data.address, data.agents);

  const [now, setNow] = useState(() => Date.now());
  const [, setTick] = useState(0);
  const minute = Math.floor(now / 60_000);
  const core = useMemo(() => {
    const all = agentsOn(data.agents, hist, now);
    return focus ? all.filter((a) => a.ref === focus) : all;
  }, [data.agents, hist, minute, focus]); // eslint-disable-line react-hooks/exhaustive-deps
  const hiresIn = data.hires.state === "ok" ? data.hires.data : [];
  const events = useMemo(() => eventsOf(core, hist, data.agents, hiresIn), [core, hist, data.agents, hiresIn]);
  const check = data.check.state === "ok" ? data.check.data : null;
  const account = useMemo(() => accountOf(check), [check]);
  const pool = useMemo(() => poolOf(check), [check]);
  const venus = useMemo(() => venusOf(check), [check]);

  // ------------------------------------------------ plays
  const plays = useRef<Play[]>([]);
  const [replay, setReplay] = useState<Replay | null>(null);
  const replayRef = useRef<Replay | null>(null);
  replayRef.current = replay;
  const add = useCallback((list: Play[]) => {
    const t = clock();
    plays.current = [...plays.current.filter((p) => t - p.start < PLAY_MS[p.e.kind] + 200), ...list];
  }, []);

  // On open: each agent's newest turn, once, said with its age.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || still || !core.length || !events.length) return;
    if (data.agents.some((a) => a.kind !== "hire") && !Object.keys(hist).length) return;
    opened.current = true;
    const t = clock();
    const newest = core
      .map((a) => [...events].reverse().find((e) => e.ref === a.ref && e.kind !== "skip"))
      .filter((e): e is CoreEvent => Boolean(e))
      .sort((x, y) => x.t - y.t);
    add(newest.map((e, i) => ({ e, start: t + 700 + i * 1100, how: "intro" as const })));
  }, [core, events, hist, still, add, data.agents]);

  // Live: a turn as it lands on the wallet.
  const seenBeat = useRef(new Set<number>());
  useEffect(() => {
    const list: Play[] = [];
    for (const [ref, b] of Object.entries(data.beats)) {
      if (seenBeat.current.has(b.id)) continue;
      seenBeat.current.add(b.id);
      const a = core.find((c) => c.ref === ref);
      if (a && !still) list.push({ e: eventOfRun(a, b.run), start: clock(), how: "live" });
    }
    if (list.length) add(list);
  }, [data.beats, core, still, add]);

  const startDay = () => {
    const to = Date.now();
    const from = to - DAY;
    const lapse = timelapse(events, from, to, REPLAY_MS);
    const t = clock() + 400;
    plays.current = lapse.map(({ at, e }) => ({ e, start: t + at, how: "replay" as const }));
    setReplay({ start: t, from, to, speed: lapse.speed ?? Math.round(DAY / REPLAY_MS) });
  };
  /** One recorded turn, played again on the stage at its own pace, said with its date. */
  const startEvent = (e: CoreEvent, what: string) => {
    const t = clock() + 300;
    plays.current = [{ e, start: t, how: "replay" }];
    setReplay({ start: t, from: e.t, to: e.t, speed: 1, one: what });
  };
  const startOne = (a: CoreAgent) => {
    if (a.lastAction) startEvent(eventOfRun(a, a.lastAction), `${a.name}'s last action`);
  };
  const stop = () => {
    plays.current = [];
    setReplay(null);
  };

  // The clock the stage and the cards read: the replayed time during a replay.
  const replayNow = (t: number): number | null => {
    const r = replayRef.current;
    if (!r) return null;
    if (r.one) return r.from;
    return Math.min(r.to, r.from + Math.max(0, t - r.start) * r.speed);
  };

  // ------------------------------------------------ canvas
  // The stage's element, by a callback ref: the placeholder and the stage are different elements, and the
  // size must follow whichever is mounted (an observer left on the placeholder kept its width).
  const [wrapEl, wrap] = useState<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => {
    const el = wrapEl;
    if (!el) return;
    const on = () => {
      const w = Math.round(el.clientWidth);
      if (!w) return;
      const phone = w < 640;
      const h = phone ? 580 : Math.round(Math.min(640, Math.max(520, w * 0.72)));
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, [wrapEl]);
  const layout: StageLayout | null = useMemo(() => (size ? layoutStage(size.w, size.h, core, size.w < 640) : null), [size, core]);

  // The values the gauges show: the chain check now, or the replayed turn's own readings.
  const guard = core.find((a) => a.job === "guard");
  const range = core.find((a) => a.job === "range");
  const at = (a: CoreAgent | undefined, t: number): CorePoint | null => {
    if (!a) return null;
    let best: CorePoint | null = null;
    for (const p of a.series) if (p.t <= t) best = p;
    return best;
  };
  const gaugeAt = useCallback(
    (rt: number | null): Gauge => {
      const g = rt !== null ? at(guard, rt) : null;
      const r = rt !== null ? at(range, rt) : null;
      const managedNow = r && r.lo !== undefined ? { lo: r.lo, hi: r.hi! } : range?.series.length ? (() => {
        const last = range.series[range.series.length - 1]!;
        return last.lo !== undefined ? { lo: last.lo, hi: last.hi! } : null;
      })() : null;
      return {
        venus: venus || g ? { hf: g ? g.v : (venus?.hf ?? null), trigger: guard?.line?.value ?? null, collateralUsd: venus?.collateralUsd ?? null, borrowUsd: venus?.borrowUsd ?? null, suppliedUsd: venus?.suppliedUsd ?? null } : null,
        pool: pool || r ? { price: r ? r.v : (pool?.price ?? null), managed: managedNow, others: (pool?.positions ?? []).filter((p) => !managedNow || Math.abs(p.lo - managedNow.lo) > 1e-6).map((p) => ({ lo: p.lo, hi: p.hi })) } : null,
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [venus, pool, guard, range],
  );

  useEffect(() => {
    const c = canvas.current;
    if (!c || !layout) return;
    const dpr = Math.min(window.devicePixelRatio || 1, layout.phone ? 1.5 : 2);
    c.width = Math.round(layout.w * dpr);
    c.height = Math.round(layout.h * dpr);
    c.style.width = `${layout.w}px`;
    c.style.height = `${layout.h}px`;
    const ctx = c.getContext("2d")!;
    let raf = 0;
    let visible = true;
    const draw = () => {
      const t = clock();
      const rt = replayNow(t);
      // A finished replay goes back to now.
      const r = replayRef.current;
      if (r && (r.one ? t > r.start + 5200 : t > r.start + REPLAY_MS + 3000)) {
        plays.current = [];
        setReplay(null);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawStage(ctx, layout, { t, now: rt ?? Date.now(), still, agents: core, gauge: gaugeAt(rt), plays: plays.current, hover, replaying: rt !== null });
    };
    const loop = () => {
      raf = 0;
      draw();
      if (!still && visible && document.visibilityState === "visible") raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf && !still && visible && document.visibilityState === "visible") raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([en]) => {
      visible = Boolean(en?.isIntersecting);
      if (visible) kick();
    });
    io.observe(c);
    document.addEventListener("visibilitychange", kick);
    draw();
    kick();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", kick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, core, still, hover, gaugeAt, replay]);

  // The HUD's own clock: chips come and go with their plays; the countdowns tick each second.
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
      setTick((n) => n + 1);
    }, replay || plays.current.length ? 250 : 1000);
    return () => window.clearInterval(id);
  }, [replay]);

  if (!layout || !size) {
    return (
      <section className="wc" aria-label={title}>
        <div ref={wrap} className="wc-stage" style={{ height: 520 }} />
      </section>
    );
  }

  const t = clock();
  const rt = replayNow(t);
  const live = data.live === "live" && !replay;
  const active = plays.current.map((p) => ({ p, q: progress(p, t) })).filter((x): x is { p: Play; q: number } => x.q !== null);
  const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;
  const onDuty = core.filter((a) => a.kind !== "hire" && (a.state === "awake" || a.state === "needs" || a.state === "failed")).length;
  const onWallet = core.filter((a) => a.kind !== "hire").length;
  const next = core.filter((a) => a.nextDue).sort((x, y) => Date.parse(x.nextDue!) - Date.parse(y.nextDue!))[0];
  const lastAct = [...events].reverse().find((e) => e.kind === "act" || e.kind === "hire");
  const hiredCount = core.filter((a) => a.kind === "hire").length;
  const g = gaugeAt(rt);
  const managed = g.pool?.managed ?? null;
  const out = managed && g.pool?.price != null ? g.pool.price < managed.lo || g.pool.price > managed.hi : null;
  // Only the 24 h time-lapse winds the log and the grid back; one replayed turn leaves the record as it is now.
  const cut = replay && !replay.one ? rt : null;
  const logRows = fold([...events].filter((e) => e.kind !== "skip" && (cut === null || e.t <= cut)).reverse()).slice(0, 14);
  const ageOf = (p: Play) => (p.how === "live" ? "just now" : p.how === "replay" ? (replay?.one ? `${dayMonth(p.e.t)}, ${hhmm(p.e.t)} UTC` : `${hhmm(p.e.t)} UTC`) : sinceText(p.e.at, now));
  const money = (v: number | null) => (v === null ? "not read" : moneyText(v));

  // Beside its agent on a wide stage the chip need not repeat the name its label shows; in the phone's strip it does.
  const chip = ({ p, q }: { p: Play; q: number }, named: boolean) => {
    const a = core.find((c) => c.ref === p.e.ref);
    const e = p.e;
    const fade = q < 0.08 ? q / 0.08 : q > 0.9 ? (1 - q) / 0.1 : 1;
    const tone = e.kind === "fail" ? "err" : e.kind === "act" || e.kind === "hire" ? "ok" : e.kind === "would" || e.blocked ? "warn" : "plain";
    return (
      <span className={`wc-ev wc-ev--${tone}`} style={{ opacity: Math.max(0, Math.min(1, fade)) }}>
        {named ? <b style={{ color: a ? (a.job ? COLOR[a.job] : undefined) : undefined }}>{e.name}</b> : null}
        <span>{e.blocked && e.kind === "look" ? "looked, blocked" : KIND_WORD[e.kind]}</span>
        {e.figure ? <span className="wc-mono">{e.figure}</span> : null}
        {e.amount ? (
          <span className="wc-mono">
            <Val>{e.amount.value}</Val> {e.amount.token}
          </span>
        ) : null}
        <span className="wc-dim">{ageOf(p)}</span>
        {e.tx ? (
          <a href={txUrl(e.tx)} target="_blank" rel="noreferrer" className="wc-ev__tx">
            tx <ExternalLink size={11} aria-hidden="true" />
          </a>
        ) : null}
      </span>
    );
  };

  return (
    <section className="wc" aria-labelledby="wc-h" data-still={still ? "" : undefined}>
      <header className="wc-bar">
        <div className="wc-bar__title">
          <h2 id="wc-h">{title}</h2>
          {data.address ? <span className="wc-addr wc-mono">{`${data.address.slice(0, 6)}…${data.address.slice(-4)}`}</span> : null}
          {replay ? (
            <span className="wc-pill wc-pill--replay">
              <i aria-hidden="true" /> Replay
            </span>
          ) : (
            <span className={`wc-pill${live ? " is-on" : ""}`} title={live ? "A turn lands here as it happens" : "Read every minute"}>
              <i aria-hidden="true" /> {live ? "Live" : data.live === "connecting" ? "Connecting" : "Read every minute"}
            </span>
          )}
        </div>
        <dl className="wc-stats">
          <div>
            <dt>BNB price</dt>
            <dd className="wc-num">{account?.bnbUsd ? `$${account.bnbUsd.toFixed(2)}` : <span className="wc-dim">{data.check.state === "loading" || account?.reading ? "Reading" : "Not read"}</span>}</dd>
          </div>
          {onWallet ? (
            <div>
              <dt>On duty</dt>
              <dd className="wc-num">
                {onDuty} <small>of {onWallet}</small>
              </dd>
            </div>
          ) : null}
          {next?.nextDue ? (
            <div>
              <dt>Next look</dt>
              <dd className="wc-num">
                <span style={{ color: next.job ? COLOR[next.job] : undefined }}>{next.name}</span> <small>{countdown(next.nextDue, now)}</small>
              </dd>
            </div>
          ) : null}
          {lastAct ? (
            <div>
              <dt>Last action</dt>
              <dd className="wc-num">
                {lastAct.name} <small>{sinceText(lastAct.at, now)}</small>
              </dd>
            </div>
          ) : null}
        </dl>
        <div className="wc-tools">
          {!still ? (
            replay ? (
              <button type="button" className="wc-btn" onClick={stop}>
                <Square size={13} aria-hidden="true" /> Back to live
              </button>
            ) : (
              <button type="button" className="wc-btn wc-btn--seal" onClick={startDay} disabled={!events.length}>
                <History size={14} aria-hidden="true" /> Replay last 24 h
              </button>
            )
          ) : null}
          <button type="button" className="wc-btn wc-btn--ghost" aria-pressed={motion.paused} onClick={motion.toggle}>
            {motion.paused ? <PlayIcon size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
            {motion.paused ? "Play motion" : "Pause motion"}
          </button>
        </div>
      </header>

      <div className="wc-main">
        <div
          ref={wrap}
          className="wc-stage"
          onMouseMove={(ev) => {
            const r = ev.currentTarget.getBoundingClientRect();
            setHover(botAt(layout, ev.clientX - r.left, ev.clientY - r.top));
          }}
          onMouseLeave={() => setHover(null)}
          style={{ height: layout.h }}
        >
          <canvas ref={canvas} aria-hidden="true" />

          {replay ? (
            <p className="wc-replay" role="status">
              {replay.one ? (
                <>
                  <b>Replay</b> <span>{replay.one}</span> <span className="wc-mono">{dayMonth(replay.from)}, {hhmm(replay.from)} UTC</span>
                </>
              ) : (
                <>
                  <b>Replay</b> <span>the last 24 h at {replay.speed.toLocaleString("en-GB")}x</span> <span className="wc-mono">{rt ? `${dayMonth(rt)}, ${hhmm(rt)} UTC` : ""}</span>
                </>
              )}
            </p>
          ) : null}

          {/* the wallet */}
          <div className="wc-vault" style={{ left: pct(layout.vault.x, layout.w), top: pct(layout.vault.y, layout.h) }}>
            <span className="wc-vault__k">{data.demo ? "Our demo account" : "Account value"}</span>
            <span className="wc-vault__v">{account?.valueUsd != null ? <Val>{moneyText(account.valueUsd)}</Val> : <span className="wc-dim">{data.check.state === "loading" || account?.reading ? "Reading" : "Not read"}</span>}</span>
            {account && account.wallets.length > 1 ? (
              <span className="wc-vault__s">across {account.wallets.length} wallets</span>
            ) : account?.block ? (
              <span className="wc-vault__s">block {Number(account.block).toLocaleString("en-GB")}</span>
            ) : null}
          </div>

          {/* the places */}
          {layout.nodes.venus ? (
            <div className="wc-dial" style={{ left: pct(layout.nodes.venus.x, layout.w), top: pct(layout.nodes.venus.y, layout.h) }}>
              {/* A loan shows its health; with none, what is supplied (Yield-1 supplies without borrowing); unread says so. */}
              <span className="wc-dial__k">{g.venus?.hf != null ? "health" : g.venus?.suppliedUsd ? "supplied" : "loan"}</span>
              <span className="wc-dial__v">
                {g.venus?.hf != null ? g.venus.hf.toFixed(2) : g.venus?.suppliedUsd ? <Val>{moneyText(g.venus.suppliedUsd)}</Val> : g.venus ? "none" : data.check.state === "loading" ? "reading" : "not read"}
              </span>
            </div>
          ) : null}
          {layout.nodes.pool ? (
            <div className="wc-dial" style={{ left: pct(layout.nodes.pool.x, layout.w), top: pct(layout.nodes.pool.y, layout.h) }}>
              <span className="wc-dial__k">bnb</span>
              <span className="wc-dial__v">{g.pool?.price != null ? g.pool.price.toFixed(1) : data.check.state === "loading" ? "reading" : "not read"}</span>
            </div>
          ) : null}
          {layout.nodes.venus ? (
            <div className="wc-node" style={{ left: pct(layout.nodes.venus.x, layout.w), top: pct(layout.nodes.venus.y + layout.nodes.venus.r + (layout.phone ? 22 : 30), layout.h) }}>
              <b>Venus</b>
              {!layout.phone && g.venus?.collateralUsd != null ? (
                g.venus.borrowUsd ? (
                  <span className="wc-dim">
                    in <Val>{money(g.venus.collateralUsd + (g.venus.suppliedUsd ?? 0))}</Val> owed <Val>{money(g.venus.borrowUsd)}</Val>
                  </span>
                ) : g.venus.suppliedUsd ? (
                  <span className="wc-dim">earning, no loan</span>
                ) : null
              ) : null}
              {!layout.phone && g.venus?.trigger != null ? <span className="wc-amber">Guard acts under {g.venus.trigger.toFixed(2)}</span> : null}
            </div>
          ) : null}
          {layout.nodes.pool ? (
            <div className="wc-node" style={{ left: pct(layout.nodes.pool.x, layout.w), top: pct(layout.nodes.pool.y + layout.nodes.pool.r + (layout.phone ? 22 : 30), layout.h) }}>
              <b>PancakeSwap</b>
              {managed && !layout.phone ? (
                <span className="wc-dim">
                  range {managed.lo.toFixed(1)} to {managed.hi.toFixed(1)}
                </span>
              ) : null}
              {out !== null ? <span className={out ? "wc-red" : "wc-seal"}>{out ? "out of range" : "in range"}</span> : null}
            </div>
          ) : null}
          {layout.nodes.market ? (
            <div className="wc-node wc-node--market" style={{ left: pct(layout.nodes.market.x, layout.w), top: pct(layout.nodes.market.y + layout.nodes.market.r + 14, layout.h) }}>
              <b>Market</b>
              <span className="wc-dim">
                {hiredCount} hired{hiredCount > MARKET_SHOWN ? `, ${MARKET_SHOWN} shown` : ""}
              </span>
            </div>
          ) : null}

          {/* the agents */}
          {core.map((a) => {
            const b = layout.byRef.get(a.ref);
            if (!b) return null;
            const color = a.job ? COLOR[a.job] : "#c9d4d6";
            const playing = active.find((x) => x.p.e.ref === a.ref);
            return (
              <Link
                key={a.ref}
                href={`/app/agents/${encodeURIComponent(a.ref)}`}
                className={`wc-agent${hover === a.ref ? " is-hover" : ""}`}
                style={{ left: pct(b.x, layout.w), top: pct(b.y + b.size * 0.6, layout.h) }}
                onMouseEnter={() => setHover(a.ref)}
                onMouseLeave={() => setHover(null)}
              >
                <b style={{ color }}>{a.name}</b>
                {/* Present tense only for a turn landing now or one the replay plays at its own clock; the opening replay of the newest turn says its age, so a stopped agent never reads as at work. */}
                <span className={`wc-word wc-word--${playing ? (playing.p.how === "intro" ? STATE_TONE[a.state] : "ok") : STATE_TONE[a.state]}`}>
                  {playing
                    ? playing.p.how === "intro"
                      ? `${playing.p.e.kind === "act" ? "acted" : playing.p.e.kind === "hire" ? "did a job" : "looked"} ${sinceText(playing.p.e.at, now)}`
                      : playing.p.e.kind === "act"
                        ? "acting"
                        : playing.p.e.kind === "hire"
                          ? "on a job"
                          : "looking"
                    : a.word}
                </span>
                {a.figure && !layout.phone && rt === null ? <span className="wc-mono">{hidden && /idle/.test(a.figure) ? MASK : a.figure}</span> : null}
                {a.nextDue && !layout.phone && rt === null ? <span className="wc-dim">{Date.parse(a.nextDue) <= now ? "due now" : `next ${countdown(a.nextDue, now)}`}</span> : null}
              </Link>
            );
          })}

          {/* the events playing: beside their agent on a wide stage */}
          {!layout.phone
            ? active.map((x) => {
                const b = layout.byRef.get(x.p.e.ref);
                if (!b) return null;
                return (
                  <div key={`${x.p.e.id}.${x.p.start}`} className={`wc-evpos${b.y > layout.vault.y ? " wc-evpos--under" : ""}`} style={{ left: pct(b.x, layout.w), top: pct(b.y > layout.vault.y ? b.y + b.size * 0.6 + 70 : b.y - b.size * 0.72, layout.h) }}>
                    {chip(x, false)}
                  </div>
                );
              })
            : null}
          {/* money in flight, labelled at the middle of its path */}
          {active
            .filter((x) => x.p.e.amount && (x.p.e.kind === "act" || x.p.e.kind === "hire") && x.q > 0.2 && x.q < 0.8)
            .map((x) => {
              const m = midOf(layout, x.p.e.node);
              if (!m) return null;
              return (
                <span key={`amt${x.p.e.id}`} className="wc-amt" style={{ left: pct(m[0], layout.w), top: pct(m[1], layout.h) }}>
                  <Val>{x.p.e.amount!.value}</Val> {x.p.e.amount!.token}
                </span>
              );
            })}
          {layout.phone && active.length ? <div className={`wc-evstrip${replay ? " wc-evstrip--low" : ""}`}>{active.slice(-1).map((x) => <div key={`${x.p.e.id}.${x.p.start}`}>{chip(x, true)}</div>)}</div> : null}
        </div>

        <aside className="wc-log" aria-label="What they did, in their own words" style={layout.phone || size.w < 560 ? undefined : { height: layout.h }}>
          <p className="wc-log__h">
            {replay && !replay.one ? "Replaying, in their own words" : "In their own words"}
          </p>
          <ol role="list" aria-live={live ? "polite" : "off"}>
            {logRows.length ? (
              logRows.map((r) => {
                const a = core.find((c) => c.ref === r.e.ref);
                return (
                  <li key={r.e.id} data-kind={r.e.blocked && r.e.kind === "look" ? "blocked" : r.e.kind}>
                    <span className="wc-log__t wc-mono" title={whenUtc(r.e.at)}>
                      {dayMonth(r.e.t) === dayMonth(now) ? hhmm(r.e.t) : `${dayMonth(r.e.t)}`}
                    </span>
                    <details className="wc-log__body">
                      <summary>
                        <b style={{ color: a?.job ? COLOR[a.job] : undefined }}>{r.e.name}</b>
                        {/* A real space before the count: "Guard-14 alike" was the name and the count run together for anything that reads the text. */}
                        {r.n > 1 ? (
                          <>
                            {" "}
                            <span className="wc-log__n">{r.n} times</span>
                          </>
                        ) : null}
                        <span className="wc-log__text">{mask(r.e.text)}</span>
                      </summary>
                      {r.e.read.length ? (
                        <dl className="wc-log__read">
                          {r.e.read.map(([k, v]) => (
                            <div key={k}>
                              <dt>{k}</dt>
                              <dd className="wc-mono">{mask(v)}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : null}
                      {r.e.txs.length || !still ? (
                        <p className="wc-log__txs">
                          {!still && layout.byRef.has(r.e.ref) ? (
                            <button type="button" className="wc-btn wc-btn--sm" onClick={() => startEvent(r.e, `${r.e.name}, this turn`)}>
                              <PlayIcon size={12} aria-hidden="true" /> Play it on the stage
                            </button>
                          ) : null}
                          {r.e.txs.map((x) => (
                            <a key={x.tx} href={txUrl(x.tx)} target="_blank" rel="noreferrer" className="wc-log__tx">
                              {x.step} <ExternalLink size={11} aria-hidden="true" />
                            </a>
                          ))}
                        </p>
                      ) : null}
                    </details>
                  </li>
                );
              })
            ) : (
              <li className="wc-dim wc-log__empty">Nothing on record yet. What they do lands here as it happens.</li>
            )}
          </ol>
        </aside>
      </div>
      <p className="wc-legend">
        A line from an agent to a place is that agent checking it; money that moved is a transaction, linked in the log. The turning wallet and the moving leashes are only decoration. Figures are read from BNB Smart Chain{account?.block ? ` at block ${Number(account.block).toLocaleString("en-GB")}` : ""}.
      </p>

      <div className="wc-under">
        <div className="wc-under__side">
          <AccountCard data={data} />
          <TurnGrid events={events} core={core} upTo={cut} />
        </div>
        <div className="wc-agents" data-n={core.length}>
          {core.map((a) => (
            <AgentCard key={a.ref} a={a} now={now} head={rt} onReplay={!still && a.lastAction ? () => startOne(a) : undefined} />
          ))}
        </div>
      </div>
    </section>
  );
}

/** Newest first, with an agent's identical turns in a row folded into one line. */
function fold(rows: CoreEvent[]): { e: CoreEvent; n: number }[] {
  const out: { e: CoreEvent; n: number }[] = [];
  for (const e of rows) {
    const last = out[out.length - 1];
    if (last && last.e.ref === e.ref && last.e.kind === e.kind && last.e.text === e.text && e.kind !== "act") last.n++;
    else out.push({ e, n: 1 });
  }
  return out;
}

// ---------------------------------------------------------------- the money

function AccountCard({ data }: { data: ReturnType<typeof useAppData> }) {
  const check = data.check.state === "ok" ? data.check.data : null;
  const a = accountOf(check);
  const now = Date.now();
  if (!a) {
    return (
      <section className="wc-card wc-acct" aria-label="The money">
        <p className="wc-card__k">Account value</p>
        <p className="wc-big wc-dim">{data.check.state === "loading" ? "Reading" : "Not read"}</p>
        {data.check.state === "unread" ? <p className="wc-src">{data.check.why}</p> : null}
      </section>
    );
  }
  const onVenus = a.collateralUsd === null || a.suppliedUsd === null ? null : a.collateralUsd + a.suppliedUsd;
  const parts = [
    { k: a.wallets.length > 1 ? "In the wallets" : "In the wallet", v: a.idleUsd, c: SEAL },
    { k: "On Venus", v: onVenus, c: "#d7e2e4" },
    { k: "In PancakeSwap positions", v: a.poolUsd, c: COLOR.range },
  ];
  const gross = parts.reduce((s, p) => s + (p.v ?? 0), 0);
  return (
    <section className="wc-card wc-acct" aria-label="The money">
      <p className="wc-card__k">{data.demo ? "Our demo account" : "Account value"}</p>
      <p className="wc-big">{a.valueUsd != null ? <Val>{moneyText(a.valueUsd)}</Val> : <span className="wc-dim">{a.reading ? "Reading" : "Part not read"}</span>}</p>
      {gross > 0 ? (
        <div className="wc-bar2" role="img" aria-label={parts.map((p) => `${p.k}: ${p.v === null ? "not read" : moneyText(p.v)}`).join(", ")}>
          {parts.map((p) => (p.v ? <i key={p.k} style={{ flexGrow: p.v, background: p.c }} /> : null))}
        </div>
      ) : null}
      <dl className="wc-rows">
        {parts.map((p) => (
          <div key={p.k}>
            <dt>
              <i style={{ background: p.c }} aria-hidden="true" />
              {p.k}
            </dt>
            {/* "Reading" while it is read, "Not read" only once a read has failed (R1b rank 56). */}
            <dd className="wc-num">{p.v === null ? <span className="wc-dim">{a.reading ? "Reading" : "Not read"}</span> : <Val>{moneyText(p.v)}</Val>}</dd>
          </div>
        ))}
        <div>
          <dt>
            <i style={{ background: RED }} aria-hidden="true" />
            Owed to Venus
          </dt>
          <dd className="wc-num">{a.borrowUsd === null ? <span className="wc-dim">Not read</span> : <Val>{a.borrowUsd ? `minus ${moneyText(a.borrowUsd)}` : "$0.00"}</Val>}</dd>
        </div>
      </dl>
      {a.wallets.length > 1 ? (
        <ul className="wc-wallets" role="list" aria-label="The wallets in this total">
          {a.wallets.map((w) => (
            <li key={w.address}>
              <b>{w.label}</b> <span className="wc-mono">{`${w.address.slice(0, 6)}…${w.address.slice(-4)}`}</span>
              {w.state !== "ok" || w.who.length ? <span className="wc-dim">{w.state === "loading" ? "reading" : w.state === "unread" ? "not read" : `${w.who.join(" and ")} works here`}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {a.holdings.length ? (
        <ul className="wc-hold" role="list" aria-label="In the wallet">
          {a.holdings.map((h) => (
            <li key={h.symbol}>
              <b>{h.symbol}</b> <Val>{Number(h.amount.toPrecision(4)).toString()}</Val>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="wc-src">
        Read from BNB Smart Chain{a.block ? ` at block ${Number(a.block).toLocaleString("en-GB")}` : ""}
        {data.check.state === "ok" ? `, ${sinceText(data.check.at, now)}` : ""}. Positions at the pool&apos;s price, fees not counted.
      </p>
      <Link href="/app/funds" className="wc-more">
        Funds <ArrowRight size={13} aria-hidden="true" />
      </Link>
    </section>
  );
}

// ---------------------------------------------------------------- one agent

function AgentCard({ a, now, head, onReplay }: { a: CoreAgent; now: number; head: number | null; onReplay?: () => void }) {
  const color = a.job ? COLOR[a.job] : "#c9d4d6";
  const mask = useMask();
  return (
    <article className="wc-card wc-acard" data-state={a.state} style={{ ["--wc-c" as string]: color }}>
      <header className="wc-acard__h">
        <Link href={`/app/agents/${encodeURIComponent(a.ref)}`} className="wc-acard__name">
          {a.name}
        </Link>
        <span className={`wc-word wc-word--${STATE_TONE[a.state]}`}>{a.word}</span>
      </header>
      {a.kind === "hire" ? (
        <>
          <p className="wc-big wc-big--c">
            {a.hires?.count ?? 0}
            <small>{a.hires?.count === 1 ? "hire" : "hires"}</small>
          </p>
          <p className="wc-acard__line">{a.hires?.latest.completed ? "Its last job: delivered." : "Its last job: not delivered."}</p>
          {a.hires?.latest.tx ? (
            <a className="wc-more" href={txUrl(a.hires.latest.tx)} target="_blank" rel="noreferrer">
              Its last payment <ExternalLink size={12} aria-hidden="true" />
            </a>
          ) : null}
        </>
      ) : (
        <>
          <p className="wc-big wc-big--c">
            {a.big ? (
              <>
                {a.big.unit === "USDT" && /Idle/.test(a.big.label) ? <Val>{a.big.value}</Val> : a.big.value}
                {a.big.unit ? <small>{a.big.unit}</small> : null}
              </>
            ) : (
              <span className="wc-dim">{a.state === "paused" ? "Paused" : "Not read"}</span>
            )}
          </p>
          <p className="wc-card__k">{a.big?.label ?? a.seriesLabel ?? "Its reading"}</p>
          <Spark a={a} head={head} />
          <dl className="wc-facts">
            <div>
              <dt>Next look</dt>
              <dd className="wc-num">{a.nextDue ? countdown(a.nextDue, now) : <span className="wc-dim">{a.state === "paused" ? "Paused" : "None due"}</span>}</dd>
            </div>
            <div>
              <dt>Last 24 h</dt>
              <dd className="wc-num">
                {a.day.turns} looks{a.day.acted ? `, ${a.day.acted} acted` : ""}
                {a.day.failed ? `, ${a.day.failed} failed` : ""}
              </dd>
            </div>
            {a.cap ? (
              <div>
                <dt>{a.cap.label}</dt>
                <dd className={`wc-num${a.cap.left === 0 ? " wc-amber" : ""}`}>
                  {/* What is left today when its turns report it; otherwise the limit itself, which is known (never "not read"). */}
                  <Val>{a.cap.left !== null ? `${a.cap.left} ${a.cap.unit}` : a.cap.of !== null ? `${a.cap.of} ${a.cap.unit} a day` : "not read"}</Val>
                  {a.cap.of !== null && a.cap.left !== null ? <small> of {a.cap.of}</small> : null}
                </dd>
              </div>
            ) : null}
          </dl>
          {a.need ? <p className="wc-need">Needs you: {mask(a.need)}.</p> : null}
          {a.lastAction ? (
            <div className="wc-acard__last">
              <p>
                <span className="wc-dim">Last action, {sinceText(a.lastAction.at, now)}:</span> {mask(a.lastAction.reason)}
              </p>
              <div className="wc-acard__tools">
                {onReplay ? (
                  <button type="button" className="wc-btn wc-btn--sm" onClick={onReplay}>
                    <History size={13} aria-hidden="true" /> Replay it
                  </button>
                ) : null}
                {a.lastAction.txs[0] ? (
                  <a className="wc-more" href={txUrl(a.lastAction.txs[0].tx)} target="_blank" rel="noreferrer">
                    {a.lastAction.txs.length > 1 ? `${a.lastAction.txs.length} transactions` : "Its transaction"} <ExternalLink size={12} aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="wc-acard__line wc-dim">{a.state === "paused" ? "Paused by us: it takes no turns." : "No action on record yet: every look so far found nothing to do."}</p>
          )}
        </>
      )}
    </article>
  );
}

// ---------------------------------------------------------------- the turns

/** A turn's cell: a plain look, a look that found its owner must act, an action, a failure. */
const cellOf = (e: CoreEvent): string => (e.kind === "act" || e.kind === "hire" ? "act" : e.kind === "fail" ? "fail" : e.kind === "skip" ? "skip" : e.kind === "would" || e.blocked ? "warn" : "look");
const ROW = 32;

/**
 * Each agent's last turns as a row of cells, oldest left: at a glance, who
 * looks and finds nothing, who acted, who is blocked and since when.
 */
function TurnGrid({ events, core, upTo }: { events: CoreEvent[]; core: CoreAgent[]; upTo: number | null }) {
  const mask = useMask();
  // A tapped cell says its turn under the grid: a phone has no hover (R1b rank 57).
  const [picked, setPicked] = useState<{ name: string; e: CoreEvent } | null>(null);
  const rows = core
    .filter((a) => a.kind !== "hire")
    .map((a) => ({ a, list: events.filter((e) => e.ref === a.ref && (upTo === null || e.t <= upTo)).slice(-ROW) }));
  const counts = { look: 0, act: 0, fail: 0, warn: 0 };
  for (const r of rows) for (const e of r.list) {
    const c = cellOf(e);
    if (c in counts) counts[c as keyof typeof counts]++;
  }
  return (
    <section className="wc-card wc-grid" aria-labelledby="wc-grid-h">
      <header className="wc-grid__head">
        <h3 id="wc-grid-h" className="wc-card__k">
          Their last {ROW} turns each
        </h3>
      </header>
      <ul className="wc-grid__key" role="list">
        <li>
          <i data-c="look" aria-hidden="true" /> nothing to do <b className="wc-num">{counts.look}</b>
        </li>
        <li>
          <i data-c="warn" aria-hidden="true" /> blocked <b className="wc-num">{counts.warn}</b>
        </li>
        <li>
          <i data-c="act" aria-hidden="true" /> acted <b className="wc-num">{counts.act}</b>
        </li>
        <li>
          <i data-c="fail" aria-hidden="true" /> failed <b className="wc-num">{counts.fail}</b>
        </li>
      </ul>
      <div className="wc-rowsets">
        {rows.map(({ a, list }) => (
          <div key={a.ref} className="wc-rowset">
            <span className="wc-rowset__n" style={{ color: a.job ? COLOR[a.job] : undefined }}>
              {a.name}
            </span>
            {list.length ? (
              <ol
                className="wc-cells"
                role="list"
                style={{ ["--wc-n" as string]: ROW }}
                onClick={(ev) => {
                  const id = (ev.target as HTMLElement).closest<HTMLElement>("li[data-id]")?.dataset.id;
                  const e = id ? list.find((x) => x.id === id) : undefined;
                  if (e) setPicked({ name: a.name, e });
                }}
              >
                {Array.from({ length: ROW - list.length }, (_, i) => (
                  <li key={`pad${i}`} data-c="none" aria-hidden="true" />
                ))}
                {list.map((e) => (
                  <li key={e.id} data-id={e.id} data-c={cellOf(e)} data-on={picked?.e.id === e.id ? "1" : undefined} title={`${whenUtc(e.at)}: ${mask(e.text)}`}>
                    <span className="wc-sr">
                      {whenUtc(e.at)}: {mask(e.text)}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <span className="wc-dim wc-rowset__none">{a.state === "paused" ? "paused, no turns" : "no turns yet"}</span>
            )}
          </div>
        ))}
      </div>
      {picked ? (
        <p className="wc-grid__pick" aria-live="polite">
          <b>{picked.name}</b>, {whenUtc(picked.e.at)}: {mask(picked.e.text)}
        </p>
      ) : null}
      <p className="wc-src">Oldest left, newest right. Tap or hover a cell for the turn in its own words.</p>
    </section>
  );
}
