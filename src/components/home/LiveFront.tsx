"use client";

/**
 * The front door, live: a ticker of what really happened, the market's
 * figures, and our agents at work, one at a time, each replaying its newest
 * look from its own record (what it read, what it decided, when it looks
 * next) and the last time it really moved money, with its transactions.
 *
 * The first paint is the server's reading. Then the pulse (/api/v1/pulse) is
 * read every 30 s: a figure changes only when its reading does, and a look
 * that lands while the page is open plays as it lands. Nothing else moves as
 * if it were news. One button stops all of it, remembered with the desk's.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Pause, Play } from "lucide-react";
import { BotCanvas } from "@/components/lab/core/BotCanvas";
import { COLOR, type BotState } from "@/components/lab/core/bot";
import { setPaused as pauseCanvases } from "@/components/lab/core/ticker";
import { MOTION_KEY } from "@/components/app/prepaint";
import type { Pulse, PulseCrewIn } from "@/lib/view/pulse";
import { FRONT_AGENTS, FRONT_ORDER, censusOf, hfAt, lookOf, rangeWindow, stepWords, type FrontLook, type FrontSlug } from "@/lib/view/front";
import { shortHex, sinceText, whenUtc } from "@/lib/view/format";
import { txUrl } from "@/lib/config";

export interface TickItem {
  key: string;
  kind: "look" | "answer" | "hire";
  /** The agent's token id, for an answer: its age is refreshed from the pulse. */
  id?: string;
  job: "guard" | "range" | "yield" | "grid" | null;
  who: string;
  href: string;
  what: string;
  /** A figure in mono: a price, a reading. */
  fig?: string;
  at: string;
}

export interface FrontSeed {
  readAt: string;
  crew: PulseCrewIn[] | null;
  /** Listed agents that answered the last time we called them; null when the reading failed. */
  answered: number | null;
  /** When the census last called any agent. */
  lastCallAt: string | null;
  hireable: number | null;
  listed: number | null;
  ticker: TickItem[];
}

const CYCLE_MS = 9_000;
const POLL_MS = 30_000;
const LEASHABLE: Partial<Record<FrontSlug, string>> = { "guard-1": "/leash?agent=guard-1", "yield-1": "/leash?agent=yield-1" };

const botState = (t: FrontLook["tone"], playing: boolean): BotState =>
  playing ? "working" : t === "calm" ? "awake" : t === "alarm" || t === "held" ? "needs" : t === "acted" ? "delivered" : t === "failed" ? "failed" : "dozing";

const TONE_WORD: Record<FrontLook["tone"], string> = {
  calm: "Nothing to do",
  alarm: "Needs action",
  held: "Held by its leash",
  acted: "Acted",
  failed: "Did not land",
  asleep: "Not on duty",
};

function mmss(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m}:${String(s % 60).padStart(2, "0")}`;
}

function Gauge({ look }: { look: FrontLook }) {
  const g = look.gauge;
  if (!g) return null;
  const color = COLOR[FRONT_AGENTS[look.slug].job];
  if (g.kind === "hf") {
    const at = hfAt(g.hf);
    const trig = hfAt(g.trigger);
    return (
      <div className="h-gauge" style={{ ["--g" as string]: color }} role="img" aria-label={`Health factor ${g.hf.toFixed(2)}, trigger ${g.trigger.toFixed(2)}, liquidation at 1.00`}>
        <div className="h-gauge__rail">
          <span className="h-gauge__danger" style={{ width: `${trig * 100}%` }} />
          <span className="h-gauge__fill" style={{ width: `${at * 100}%` }} />
          <span className="h-gauge__mark h-gauge__mark--trig" style={{ left: `${trig * 100}%` }} />
          <span className="h-gauge__pin" style={{ left: `${at * 100}%` }} />
        </div>
        <div className="h-gauge__scale" aria-hidden="true">
          <span style={{ left: "0%" }}>1.00</span>
          <span style={{ left: `${trig * 100}%` }}>{g.trigger.toFixed(2)} trigger</span>
          <span style={{ left: "100%" }}>100</span>
        </div>
      </div>
    );
  }
  if (g.kind === "range") {
    const w = rangeWindow(g);
    const x = (v: number) => ((v - w.from) / (w.to - w.from)) * 100;
    const out = g.price < g.low || g.price > g.high;
    return (
      <div className="h-gauge" data-out={out || undefined} style={{ ["--g" as string]: color }} role="img" aria-label={`BNB at ${g.price.toFixed(1)} USDT, the position's range ${g.low.toFixed(1)} to ${g.high.toFixed(1)}`}>
        <div className="h-gauge__rail">
          <span className="h-gauge__band" style={{ left: `${x(g.low)}%`, width: `${Math.max(1.5, x(g.high) - x(g.low))}%` }} />
          <span className="h-gauge__pin" style={{ left: `${x(g.price)}%` }} />
        </div>
        <div className="h-gauge__scale" aria-hidden="true">
          <span style={{ left: `${x(g.price)}%` }}>BNB {g.price.toFixed(1)}</span>
          <span style={{ left: `${(x(g.low) + x(g.high)) / 2}%` }}>its range</span>
        </div>
      </div>
    );
  }
  const max = Math.max(g.venus, g.aave ?? 0) * 1.25 || 1;
  return (
    <div className="h-gauge h-gauge--bars" style={{ ["--g" as string]: color }} role="img" aria-label={`Venus pays ${(g.venus * 100).toFixed(2)}%${g.aave !== null ? `, Aave pays ${(g.aave * 100).toFixed(2)}%` : ""}`}>
      <div className="h-gauge__bar">
        <span>Venus</span>
        <i style={{ width: `${(g.venus / max) * 100}%` }} data-best={g.aave === null || g.venus >= g.aave || undefined} />
        <b className="k-num">{(g.venus * 100).toFixed(2)}%</b>
      </div>
      {g.aave !== null ? (
        <div className="h-gauge__bar">
          <span>Aave</span>
          <i style={{ width: `${(g.aave / max) * 100}%` }} data-best={g.aave > g.venus || undefined} />
          <b className="k-num">{(g.aave * 100).toFixed(2)}%</b>
        </div>
      ) : null}
    </div>
  );
}

export default function LiveFront({ seed, children }: { seed: FrontSeed; children: ReactNode }) {
  const [crew, setCrew] = useState(seed.crew);
  const [figs, setFigs] = useState({ answered: seed.answered, lastCallAt: seed.lastCallAt, hireable: seed.hireable, listed: seed.listed, readAt: seed.readAt });
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  // The server's clock until the page is live, so the first paint and hydration agree.
  const [now, setNow] = useState(() => Date.parse(seed.readAt));
  const [active, setActive] = useState<FrontSlug>(() => {
    const looks = FRONT_ORDER.map((s) => lookOf(s, seed.crew?.find((c) => c.slug === s)));
    return looks.find((l) => l.tone !== "asleep" && l.at)?.slug ?? "guard-1";
  });
  const [play, setPlay] = useState(0);
  const [paused, setPausedState] = useState(false);
  const [held, setHeld] = useState(false);
  const [reduced, setReduced] = useState(false);
  const seen = useRef<Record<string, string | null>>({});

  const looks = useMemo(() => Object.fromEntries(FRONT_ORDER.map((s) => [s, lookOf(s, crew?.find((c) => c.slug === s))])) as Record<FrontSlug, FrontLook>, [crew]);
  const look = looks[active];
  const meta = FRONT_AGENTS[active];

  // Motion: the system setting, and the site's own pause (the footer's and the desk's, one attribute remembered in this browser).
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setReduced(mq.matches);
    set();
    mq.addEventListener("change", set);
    const root = document.documentElement;
    const read = () => setPausedState(root.getAttribute("data-motion") === "off");
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
    return () => {
      mq.removeEventListener("change", set);
      mo.disconnect();
    };
  }, []);
  const still = paused || reduced;
  useEffect(() => {
    pauseCanvases(paused);
  }, [paused]);
  const togglePause = useCallback(() => {
    const next = document.documentElement.getAttribute("data-motion") !== "off";
    try {
      if (next) localStorage.setItem(MOTION_KEY, "off");
      else localStorage.removeItem(MOTION_KEY);
    } catch {
      /* this visit still pauses */
    }
    if (next) document.documentElement.setAttribute("data-motion", "off");
    else document.documentElement.removeAttribute("data-motion");
  }, []);

  // The clock: every second while the page is visible, for the countdown and every age.
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  // The pulse, every 30 s. A failed read keeps what was read and says nothing new.
  useEffect(() => {
    for (const c of seed.crew ?? []) seen.current[c.slug] = c.latest?.at ?? null;
    let stop = false;
    const read = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/v1/pulse", { cache: "no-store" });
        if (!res.ok) return;
        const body = (await res.json()) as { data?: Pulse };
        const p = body.data;
        if (!p || stop) return;
        setFigs({ ...censusOf(p.agents), hireable: p.hireable, listed: p.listed, readAt: p.readAt });
        setAnswers(Object.fromEntries(p.agents.map((a) => [a[0], a[4]])));
        if (p.crew) {
          // A look that landed since the last read plays now, as it lands.
          const fresh = p.crew.find((c) => (FRONT_ORDER as string[]).includes(c.slug) && c.latest?.at && seen.current[c.slug] !== c.latest.at);
          for (const c of p.crew) seen.current[c.slug] = c.latest?.at ?? null;
          setCrew(p.crew);
          if (fresh) {
            setActive(fresh.slug as FrontSlug);
            setPlay((n) => n + 1);
          }
        }
      } catch {
        /* the next read tries again */
      }
    };
    // The page itself can be up to five minutes old (it is cached), so the first read is now.
    void read();
    const t = window.setInterval(read, POLL_MS);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [seed.crew]);

  // One agent after another, while nobody is reading the panel and motion is on.
  useEffect(() => {
    if (still || held) return;
    const t = window.setTimeout(() => {
      setActive((a) => FRONT_ORDER[(FRONT_ORDER.indexOf(a) + 1) % FRONT_ORDER.length]!);
      setPlay((n) => n + 1);
    }, CYCLE_MS);
    return () => window.clearTimeout(t);
  }, [active, play, still, held]);

  // The replay of a look: the bot works for a moment, then settles in its pose.
  const [working, setWorking] = useState(false);
  useEffect(() => {
    if (still) return setWorking(false);
    setWorking(true);
    const t = window.setTimeout(() => setWorking(false), 1700);
    return () => window.clearTimeout(t);
  }, [active, play, still]);

  const choose = (s: FrontSlug) => {
    setActive(s);
    setPlay((n) => n + 1);
  };
  const onTabKey = (e: React.KeyboardEvent) => {
    const i = FRONT_ORDER.indexOf(active);
    const to = e.key === "ArrowRight" ? (i + 1) % 3 : e.key === "ArrowLeft" ? (i + 2) % 3 : null;
    if (to === null) return;
    e.preventDefault();
    choose(FRONT_ORDER[to]!);
    document.getElementById(`h-run-tab-${FRONT_ORDER[to]}`)?.focus();
  };

  const ticker = seed.ticker.map((t) => {
    const s = t.id ? answers[t.id] : undefined;
    return s ? { ...t, at: new Date(s * 1000).toISOString() } : t;
  });
  const due = look.nextDue ? Date.parse(look.nextDue) - now : null;
  // The dot pulses only while the census is calling: its last call under 15 minutes old.
  const callFresh = figs.lastCallAt !== null && now - Date.parse(figs.lastCallAt) < 15 * 60_000;
  const color = COLOR[meta.job];

  return (
    <div className="h-front" data-still={still || undefined}>
      {/* what happened, newest first: our agents' looks, agents answering our call, a hire */}
      {ticker.length ? (
        <div className="h-tick" aria-label="What just happened">
          <div className="h-tick__track">
            {[0, 1].map((k) => (
              <ul key={k} aria-hidden={k === 1 || undefined}>
                {ticker.map((t) => (
                  <li key={t.key} data-kind={t.kind}>
                    <i style={{ background: t.job ? COLOR[t.job] : "var(--c-text-3)" }} aria-hidden="true" />
                    <Link href={t.href} tabIndex={k === 1 ? -1 : undefined}>
                      {t.who}
                    </Link>
                    <span>{t.what}</span>
                    {t.fig ? <b className="k-num">{t.fig}</b> : null}
                    <em>{sinceText(t.at, now)}</em>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      ) : null}

      <div className="k-wrap k-wrap--wide h-front__grid">
        <div className="h-front__copy">
          <dl className="h-figs" aria-label="The market, live">
            <div>
              <dt>Answered our last call</dt>
              <dd className="k-num">
                <span className={`k-dot ${callFresh ? "k-dot--live" : "k-dot--warn"}`} aria-hidden="true" />
                {figs.answered ?? "not read"}
              </dd>
            </div>
            <div>
              <dt>Ready to hire</dt>
              <dd className="k-num">{figs.hireable ?? "not read"}</dd>
            </div>
            <div>
              <dt>Listed on BNB Chain</dt>
              <dd className="k-num">{figs.listed ?? "not read"}</dd>
            </div>
          </dl>
          <p className="k-src h-figs__src">
            {figs.lastCallAt ? `Our census calls every listed agent. Its last call: ${sinceText(figs.lastCallAt, now)}.` : `Read ${whenUtc(figs.readAt, now)}; our census has no call on record.`}
          </p>
          {children}
        </div>

        <section
          className="h-run"
          aria-labelledby="h-run-h"
          style={{ ["--a" as string]: color }}
          data-tone={look.tone}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          // Reading a tab or a link holds the panel; the pause button itself does not, or Play would not play.
          onFocusCapture={(e) => setHeld(!(e.target as HTMLElement).closest(".h-run__pause"))}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
          }}
        >
          <div className="h-run__glow" aria-hidden="true" />
          <header className="h-run__head">
            <h2 id="h-run-h" className="h-run__title">
              <span className="k-dot k-dot--live" aria-hidden="true" />
              Our agents at work
            </h2>
            <button type="button" className="h-run__pause" onClick={togglePause} aria-pressed={paused}>
              {paused ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
              {paused ? "Play" : "Pause"}
              <span className="k-sr"> our agents at work</span>
            </button>
          </header>

          <div className="h-run__tabs" role="tablist" aria-label="Our agents" onKeyDown={onTabKey}>
            {FRONT_ORDER.map((s) => {
              const l = looks[s];
              const m = FRONT_AGENTS[s];
              return (
                <button
                  key={s}
                  id={`h-run-tab-${s}`}
                  type="button"
                  role="tab"
                  aria-selected={s === active}
                  aria-controls="h-run-panel"
                  tabIndex={s === active ? 0 : -1}
                  className="h-run__tab"
                  data-tone={l.tone}
                  style={{ ["--a" as string]: COLOR[m.job] }}
                  onClick={() => choose(s)}
                >
                  <BotCanvas job={m.job} seed={m.id} state={botState(l.tone, false)} size={22} ours still={still} />
                  <span>{m.name}</span>
                  {s === active && !still && !held ? <span className="h-run__timer" key={`${active}-${play}`} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>

          <div id="h-run-panel" role="tabpanel" aria-labelledby={`h-run-tab-${active}`} className="h-run__body" key={`${active}-${play}`}>
            <div className="h-run__stage">
              <div className="h-run__ring" aria-hidden="true" />
              <BotCanvas job={meta.job} seed={meta.id} state={botState(look.tone, working)} size={124} ours reading={look.visor ?? undefined} still={still} label={`${meta.name}, ${TONE_WORD[look.tone].toLowerCase()}`} className="h-run__bot" />
              <p className="h-run__state" data-tone={look.tone}>
                {working ? "Replaying its last look" : TONE_WORD[look.tone]}
              </p>
            </div>

            <div className="h-run__main">
              <p className="h-run__who">
                <Link href={`/agents/${meta.id}`}>{meta.name}</Link>
                <span>
                  watches {meta.watches}, {meta.cadence}
                </span>
              </p>
              <p className="h-run__when">
                {look.at ? <span>Looked {sinceText(look.at, now)}</span> : <span>No look on record</span>}
                {due !== null ? (
                  <span className="k-num" aria-live="off">
                    {due > 0 ? `next look in ${mmss(due)}` : "next look due now"}
                  </span>
                ) : null}
              </p>
              <Gauge look={look} />
              {look.read.length ? (
                <dl className="h-run__read">
                  {look.read.map((r, i) => (
                    <div key={r.k} style={{ ["--i" as string]: i }}>
                      <dt>{r.k}</dt>
                      <dd className="k-num">{r.v}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <p className="h-run__decision" style={{ ["--i" as string]: look.read.length }}>
                {look.decision}
              </p>
            </div>
          </div>

          <footer className="h-run__foot">
            {look.lastAction ? (
              <div className="h-run__acted">
                <p className="h-run__k">
                  Last moved money <span className="k-num">{whenUtc(look.lastAction.at, now)}</span>
                </p>
                <ol>
                  {look.lastAction.txs.map((t) => (
                    <li key={t.tx}>
                      <span>{stepWords(t.step, active)}</span>
                      <a className="k-mono" href={txUrl(t.tx)} target="_blank" rel="noreferrer" aria-label={`${stepWords(t.step, active)}: transaction on BscScan`}>
                        {shortHex(t.tx)}
                      </a>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p className="h-run__k h-run__none">{look.slug === "guard-1" ? "It has not had to repay: the loan it guards has stayed above its trigger." : "No action on record yet."}</p>
            )}
            <div className="h-run__go">
              {LEASHABLE[active] ? (
                <Link className="k-btn k-btn--sm" href={LEASHABLE[active]!}>
                  Put {meta.name} on your wallet <ArrowRight size={14} className="k-btn__go" aria-hidden="true" />
                </Link>
              ) : null}
              <Link className="k-btn k-btn--ghost k-btn--sm" href={`/agents/${meta.id}`}>
                Its record
              </Link>
            </div>
          </footer>
          <p className="k-src h-run__src">On our demo account, from each agent&apos;s own run records. Times are when it looked, not when you loaded this page.</p>
        </section>
      </div>
    </div>
  );
}
