"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Pulse } from "@/lib/view/pulse";
import type { CrewSlug, LabTurn } from "@/lib/lab/fixture";
import { agentsOf, ago, nextRoundIn, roundSchedule, type Agent } from "@/lib/lab/kit";
import { useFeed, useNow, useReducedMotion, labElapsed, snapMode } from "@/lib/lab/useFeed";
import { useLive } from "@/lib/live/useLive";
import { drawBot, COLOR, JOB_OF, type BotJob, type BotState } from "./bot";
import { drawHalo, drawScene, layoutScene, seatAt, type Layout } from "./scene";
import { subscribe, setPaused, onPause, redrawAll } from "./ticker";
import { BotCanvas } from "./BotCanvas";

export interface TurnCell {
  at: string;
  outcome: string;
  needs: boolean;
  reason: string;
}
export interface CoreSeed {
  pulse: Pulse;
  names: Record<string, string>;
  series: Record<CrewSlug, [number, number][]>;
  turns: Record<CrewSlug, TurnCell[]>;
  actions: { "range-1": LabTurn | null; "yield-1": LabTurn | null };
}

const CREW: { slug: CrewSlug; id: string; job: BotJob; name: string }[] = [
  { slug: "guard-1", id: "344123", job: "guard", name: "Guard-1" },
  { slug: "range-1", id: "344119", job: "range", name: "Range-1" },
  { slug: "yield-1", id: "344122", job: "yield", name: "Yield-1" },
  { slug: "grid-1", id: "344121", job: "grid", name: "Grid-1" },
];
const JOB_LABEL: Record<BotJob, string> = { guard: "health factor", range: "rebalancing", yield: "yield", grid: "grid trading" };
const PLAY_AT = 1200;

const utc = (iso: string | number) => {
  const d = typeof iso === "number" ? new Date(iso * 1000) : new Date(iso);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};
const utcSec = (s: number) => {
  const d = new Date(s * 1000);
  return `${utc(s)}:${String(d.getUTCSeconds()).padStart(2, "0")}`;
};
const mmss = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);
const dayMonth = (iso: string) => {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]}`;
};
const ms = (v: number | null) => (v === null ? "not read" : v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`);
const clip = (s: string, n: number) => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:'"]+$/, "")}…`;
};

function poseToState(pose: string | undefined, why: string | undefined): BotState {
  if (pose === "alarmed") return "needs";
  if (pose === "failed") return "failed";
  if (pose === "asleep") return /paused/i.test(why ?? "") ? "paused" : "dozing";
  return "awake";
}

interface Beat {
  slug: CrewSlug;
  from: number;
  until: number;
  label: string;
  reason: string;
  live: boolean;
}

export function Core({ seed }: { seed: CoreSeed }) {
  const feed = useFeed(seed.pulse);
  const pulse = feed.pulse;
  const nowLive = useNow(1000, seed.pulse.readAt);
  const reduce = useReducedMotion();
  const live = useLive();
  const [paused, setPausedState] = useState(false);
  const [frozenNow, setFrozenNow] = useState<number | null>(null);
  const now = frozenNow ?? nowLive;
  const nowRef = useRef(now);
  nowRef.current = now;

  // the round being played, and when the page started playing it
  const [play, setPlay] = useState<{ start: string | null; at: number | null; live: boolean }>({ start: seed.pulse.round?.start ?? null, at: PLAY_AT, live: false });
  useEffect(() => {
    if (!pulse.round) return;
    if (pulse.round.start !== play.start) setPlay({ start: pulse.round.start, at: labElapsed() + 300, live: true });
  }, [pulse.round, play.start]);

  // our four's turns: replay the newest look once on load (labelled), then live turns as they land
  const crewBySlug = useMemo(() => Object.fromEntries((pulse.crew ?? []).map((c) => [c.slug, c])), [pulse.crew]);
  const [beats, setBeats] = useState<Beat[]>([]);
  const t0Runs = useRef<number | null>(null);
  useEffect(() => {
    const g = seed.pulse.crew?.find((c) => c.slug === "guard-1")?.latest;
    const r = seed.pulse.crew?.find((c) => c.slug === "range-1")?.latest;
    const out: Beat[] = [];
    if (g) out.push({ slug: "guard-1", from: 8600, until: 12_400, label: `Replay, its ${utc(g.at)} look`, reason: g.reason, live: false });
    if (r) out.push({ slug: "range-1", from: 12_800, until: 16_800, label: `Replay, its ${utc(r.at)} look`, reason: r.reason, live: false });
    setBeats(out);
  }, [seed.pulse.crew]);
  useEffect(() => {
    // Only turns that land after the stream connected are live; the backlog it sends on connect is not.
    if (snapMode()) return;
    if (t0Runs.current === null) {
      if (live.status !== "live") return;
      t0Runs.current = Math.max(0, ...live.runs.map((x) => x.id));
      return;
    }
    const fresh = live.runs.filter((x) => x.id > (t0Runs.current ?? 0));
    if (!fresh.length) return;
    t0Runs.current = Math.max(...fresh.map((x) => x.id));
    const t = labElapsed();
    setBeats((b) => [
      ...b,
      ...fresh
        .filter((x) => CREW.some((c) => c.slug === x.slug))
        .map((x) => ({ slug: x.slug as CrewSlug, from: t, until: t + 4200, label: `Live, ${utc(x.run.at)}`, reason: x.run.reason, live: true })),
    ]);
  }, [live.runs, live.status]);

  // pause
  useEffect(() => onPause((p) => setPausedState(p)), []);
  const togglePause = () => {
    const p = !paused;
    setPaused(p);
    setFrozenNow(p ? nowRef.current : null);
    redrawAll();
  };

  // ---------- the stage ----------
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState<{ w: number; h: number; phone: boolean }>({ w: 1392, h: 660, phone: false });
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      const phone = w < 720;
      setBox({ w, h: phone ? Math.round(Math.min(460, w * 1.12)) : 660, phone });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const layout: Layout = useMemo(() => layoutScene(box.w, box.h, pulse, Date.parse(pulse.readAt) / 1000, box.phone), [box, pulse]);
  const heroes = useMemo(() => {
    const k = box.phone ? 0.55 : 0.58;
    const pos: Record<CrewSlug, [number, number]> = {
      "guard-1": [-k, -0.36],
      "range-1": [k, -0.36],
      "yield-1": [-k, 0.27],
      "grid-1": [k, 0.27],
    };
    const size = Math.round(layout.rIn * (box.phone ? 0.42 : 0.44));
    return CREW.map((c) => ({ ...c, x: layout.cx + pos[c.slug][0] * layout.rIn, y: layout.cy + pos[c.slug][1] * layout.rIn, size }));
  }, [layout, box.phone]);

  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const hoverRef = useRef<string | null>(null);
  hoverRef.current = hover?.id ?? null;
  const beatsRef = useRef(beats);
  beatsRef.current = beats;
  const playRef = useRef(play);
  playRef.current = play;
  const crewRef = useRef(crewBySlug);
  crewRef.current = crewBySlug;

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, box.phone ? 1.5 : 2);
    cv.width = Math.round(box.w * dpr);
    cv.height = Math.round(box.h * dpr);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(cv);
    const roundStartS = pulse.round ? Date.parse(pulse.round.start) / 1000 : null;
    const draw = (t: number) => {
      if (!visible) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pl = playRef.current;
      // where the sweep is, so our four can watch it
      const playing = pl.at !== null ? t - pl.at : null;
      let leadAng: number | null = null;
      if (playing !== null && playing >= 0 && playing <= layout.roundSpan + 800) {
        let best = -1;
        for (const s of layout.seats) if (s.land !== null && s.land <= playing && s.land > best) ((best = s.land), (leadAng = s.ang));
      }
      const now4 = heroes.map((h) => {
        const c = crewRef.current[h.slug];
        let state = poseToState(c?.pose, c?.why);
        const beat = beatsRef.current.find((b) => b.slug === h.slug && t >= b.from && t <= b.until);
        let reading: string | undefined;
        if (beat && state !== "paused") {
          if (h.slug === "guard-1") ((state = "working"), (reading = `HF ${num(c?.latest?.readings?.healthFactor, 2) ?? ""}`));
          else if (h.slug === "yield-1") ((state = "working"), (reading = "0 IDLE"));
        }
        let lookX = 0;
        if (leadAng !== null && state === "awake") {
          const tx = layout.cx + layout.R * Math.cos(leadAng);
          lookX = Math.max(-1, Math.min(1, (tx - h.x) / 160));
        }
        return { hero: { id: h.id, x: h.x, y: h.y, job: h.job, size: h.size, state }, reading, lookX };
      });
      drawScene(ctx, layout, {
        t,
        playAt: reduce ? null : pl.at,
        nowS: nowRef.current,
        roundStartS,
        reduce,
        heroes: now4.map((n) => n.hero),
        hover: hoverRef.current,
      });
      for (const { hero: h, reading, lookX } of now4) {
        drawBot(ctx, h.x - h.size / 2, h.y - h.size / 2, h.size, { job: h.job, seed: h.id, state: h.state, ours: true, t, reading, lookX, still: reduce });
        drawHalo(ctx, h, t, true, reduce);
      }
    };
    const off = subscribe(draw);
    return () => {
      off();
      io.disconnect();
    };
  }, [layout, heroes, box, reduce, pulse.round]);

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const s = seatAt(layout, x, y);
    setHover(s ? { id: s.id, x: s.x, y: s.y } : null);
    if (paused) redrawAll();
  };

  // ---------- derived facts ----------
  const agents = useMemo(() => agentsOf(pulse), [pulse]);
  const byId = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents]);
  const sched = useMemo(() => roundSchedule(pulse), [pulse]);
  const nextIn = nextRoundIn(pulse, now);
  const round = pulse.round;
  const graveTotal = pulse.graves ? pulse.graves.took + pulse.graves.refused + pulse.graves.ours : null;
  const lat = sched.map((c) => c.latencyMs).filter((v): v is number => v !== null).sort((a, b) => a - b);
  const q = (p: number) => (lat.length ? lat[Math.min(lat.length - 1, Math.floor(p * lat.length))] : null);
  const answeredToday = agents.filter((a) => a.lastAnsweredAt !== null && now - a.lastAnsweredAt < 86_400).length;
  const neverAnswered = agents.filter((a) => a.lastAnsweredAt === null).length;
  const byJob = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of sched) if (c.answered) {
      const a = byId.get(c.id);
      const j = a?.job ? JOB_OF[a.job] : "none";
      m[j] = (m[j] ?? 0) + 1;
    }
    return m;
  }, [sched, byId]);

  // the playback clock, read a few times a second for the HTML overlays
  const [tNow, setTNow] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTNow(labElapsed()), 120);
    setTNow(labElapsed());
    return () => window.clearInterval(id);
  }, []);
  const playing = !reduce && play.at !== null ? tNow - play.at : null;
  const landed = playing === null ? sched : sched.filter((c) => c.showMs <= playing);
  const inPlayback = playing !== null && playing >= 0 && playing <= layout.playEnd + 1500;
  const log = landed.slice(-9).reverse();
  // event chips: real calls worth naming. Each shows when its answer came back (a miss, when the
  // round closed without one). Our agents' answers share one chip that grows as each lands, and
  // misses share one chip, so a burst never stacks chips on top of each other.
  const events = useMemo(() => {
    type Part = { at: number; text: string };
    const out: { key: string; anchor: string; kind: "ok" | "slow" | "miss"; lead: string; parts: Part[] }[] = [];
    const ansOf = (id: string) => layout.byId.get(id)?.ans ?? null;
    const ours: Part[] = [];
    let oursAnchor = "";
    const missed: { id: string; name: string }[] = [];
    for (const c of sched) {
      const m = CREW.find((x) => x.id === c.id);
      const at = ansOf(c.id);
      if (c.answered && at !== null && m) {
        if (!oursAnchor) oursAnchor = c.id;
        ours.push({ at, text: `${m.name.toLowerCase()} ${ms(c.latencyMs)}` });
      } else if (!c.answered) missed.push({ id: c.id, name: m ? m.name.toLowerCase() : `#${c.id}` });
    }
    if (ours.length) out.push({ key: "ours", anchor: oursAnchor, kind: "ok", lead: "ours answered", parts: ours.sort((a, b) => a.at - b.at) });
    if (missed.length)
      out.push({
        key: "miss",
        anchor: missed[0].id,
        kind: "miss",
        lead: "",
        parts: [{ at: layout.closeAt, text: missed.length === 1 ? `${missed[0].name} missed its call` : `${missed.length} missed their call` }],
      });
    const others = sched.filter((c) => c.answered && c.latencyMs !== null && !CREW.some((x) => x.id === c.id) && ansOf(c.id) !== null);
    const slow = [...others].sort((a, b) => b.latencyMs! - a.latencyMs!)[0];
    if (slow) out.push({ key: "slow", anchor: slow.id, kind: "slow", lead: "", parts: [{ at: ansOf(slow.id)!, text: `#${slow.id} slowest, ${ms(slow.latencyMs)}` }] });
    const fast = [...others].sort((a, b) => a.latencyMs! - b.latencyMs!)[0];
    if (fast) out.push({ key: "fast", anchor: fast.id, kind: "ok", lead: "", parts: [{ at: ansOf(fast.id)!, text: `#${fast.id} fastest, ${ms(fast.latencyMs)}` }] });
    return out;
  }, [sched, layout]);
  const activeEvents =
    reduce || playing === null
      ? []
      : events
          .filter((e) => playing >= e.parts[0].at && playing <= e.parts[e.parts.length - 1].at + 2600)
          .map((e) => ({ ...e, shown: e.parts.filter((p) => p.at <= playing) }));

  // announce each round once
  const [announce, setAnnounce] = useState("");
  useEffect(() => {
    if (round) setAnnounce(`Census round at ${utc(round.start)} UTC: ${round.answered} of ${round.calls} answered.`);
  }, [round]);

  const hoverAgent: Agent | undefined = hover ? byId.get(hover.id) : undefined;
  const hireable = useMemo(() => agents.filter((a) => a.hireable && !a.ours).sort((a, b) => (b.lastAnsweredAt ?? 0) - (a.lastAnsweredAt ?? 0)), [agents]);

  const sourceLine = feed.source === "live" ? (feed.stale ? "Live feed, last read failed; showing the previous read" : `Live, read ${utcSec(Date.parse(pulse.readAt) / 1000)} UTC`) : `Snapshot read ${utc(pulse.readAt)} UTC, 13 Dec`;

  return (
    <main className={`lab-core${paused ? " is-paused" : ""}`}>
      <p className="lab-core__sr" aria-live="polite">{announce}</p>

      {/* header strip */}
      <header className="lab-core__bar">
        <div className="lab-core__title">
          <h1>The core</h1>
          <span className={`lab-core__live${feed.source === "live" && !feed.stale ? " is-on" : ""}`}>
            <i aria-hidden />
            {feed.source === "live" ? "Live" : "Snapshot"}
          </span>
          <span className="lab-core__mono">{utcSec(now)} UTC</span>
          <span className="lab-core__muted">BNB Chain</span>
          <span className="lab-core__muted">{pulse.listed} agents</span>
        </div>
        <dl className="lab-core__stats">
          <div><dt>Answered last round</dt><dd>{round ? <>{round.answered}<small>/{round.calls}</small></> : "not read"}</dd></div>
          <div><dt>Next round</dt><dd className="is-seal">{nextIn === null ? "not read" : nextIn > 0 ? mmss(nextIn) : "due"}</dd></div>
          <div><dt>Hireable now</dt><dd>{pulse.hireable}</dd></div>
          <div><dt>Graveyard</dt><dd className="is-red">{graveTotal ?? "not read"}</dd></div>
        </dl>
      </header>

      {/* ticker: the hireable agents, by their own names */}
      <div className="lab-core__ticker" aria-label="Agents you can hire now">
        <div className="lab-core__track">
          {[0, 1].map((k) => (
            <ul key={k} aria-hidden={k === 1}>
              {hireable.map((a) => (
                <li key={a.id}>
                  <i style={{ background: a.job ? COLOR[JOB_OF[a.job]] : "#9aa6ad" }} />
                  <b>{clip(seed.names[a.id] ?? `#${a.id}`, 30)}</b>
                  <span>{a.priceUsd !== null ? `$${a.priceUsd}` : "price not read"}</span>
                  <em>{ago(a.lastAnsweredAt, now)}</em>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>

      {/* the stage */}
      <section id="hero" className="lab-core__stage" aria-label="Every listed agent, live">
        <div className="lab-core__stagehead">
          <h2>Every listed agent, seated round our seal</h2>
          <div className="lab-core__stagetools">
            <span className="lab-core__muted">{sourceLine}</span>
            <button type="button" className="lab-core__btn" onClick={togglePause} aria-pressed={paused}>{paused ? "Play" : "Pause"}</button>
          </div>
        </div>
        <div className="lab-core__canvaswrap" ref={stageRef} style={{ height: box.h }}>
          <canvas ref={canvasRef} style={{ width: box.w, height: box.h }} onPointerMove={onMove} onPointerLeave={() => setHover(null)} aria-hidden />

          {/* playback label */}
          {round && (
            <div className={`lab-core__chip lab-core__chip--play${inPlayback ? " is-on" : ""}`}>
              {inPlayback ? (
                <>
                  <b>{play.live ? "Just recorded" : "Replay"}</b> the {utc(round.start)} UTC round, {round.calls} calls in {Math.round((Date.parse(round.end) - Date.parse(round.start)) / 1000)} s, at real speed
                </>
              ) : (
                <>
                  Last round {utc(round.start)} UTC <b>{round.answered} of {round.calls}</b> answered
                </>
              )}
            </div>
          )}

          {/* centre: the next round */}
          <div className="lab-core__centre" style={{ left: layout.cx, top: layout.cy }}>
            <span className="lab-core__count">{nextIn === null ? "not read" : nextIn > 0 ? mmss(nextIn) : "due"}</span>
            <span className="lab-core__muted">next round</span>
          </div>

          {/* our four, labelled */}
          {heroes.map((h) => {
            const c = crewBySlug[h.slug];
            const st = poseToState(c?.pose, c?.why);
            return (
              <div key={h.slug} className={`lab-core__hud lab-core__hud--${h.job}${st === "needs" ? " is-needs" : ""}`} style={{ left: h.x, top: h.y + h.size * 0.5 }}>
                <span className="lab-core__hudname" style={{ color: COLOR[h.job] }}>{h.name.toLowerCase()}</span>
                <HudLine slug={h.slug} crew={c} phone={box.phone} />
              </div>
            );
          })}

          {/* event chips: at their seats on a wide stage; in a strip along the stage's foot on a phone */}
          {!box.phone &&
            activeEvents.map((ev) => {
              const seat = layout.byId.get(ev.anchor);
              if (!seat) return null;
              // beside the seat, outward. A seat at the ring's left or right edge gets its chip above or
              // below it, and one at the top gets it inside the ring, so a chip never covers the side
              // panels or the replay label, and never leaves the stage.
              const cos = Math.cos(seat.ang), sin = Math.sin(seat.ang);
              const len = (ev.lead ? ev.lead.length + 2 : 0) + ev.shown.reduce((n, p) => n + p.text.length + 3, 0);
              const est = len * 6.8 + 34;
              let style: React.CSSProperties;
              if (Math.abs(cos) > 0.72 || sin < -0.82) {
                const x = Math.max(est / 2 + 6, Math.min(box.w - est / 2 - 6, seat.x));
                const up = sin < 0 && sin >= -0.82;
                style = { left: x, top: seat.y + (up ? -14 : 14), transform: `translate(-50%, ${up ? "-100%" : "0"})` };
              } else {
                const out = seat.rad + 34;
                const right = cos >= 0;
                const x0 = layout.cx + out * cos;
                const x = right ? Math.min(x0, box.w - est - 6) : Math.max(x0, est + 6);
                style = { left: x, top: layout.cy + out * sin, transform: `translate(${right ? "0" : "-100%"}, -50%)` };
              }
              return <EventChip key={ev.key} ev={ev} style={style} />;
            })}
          {box.phone && activeEvents.length > 0 && (
            <div className="lab-core__evstrip">
              {activeEvents.slice(-2).map((ev) => (
                <EventChip key={ev.key} ev={ev} />
              ))}
            </div>
          )}

          {/* hover card */}
          {hover && hoverAgent && (
            <div className="lab-core__tip" style={{ left: Math.min(hover.x + 14, box.w - 250), top: Math.max(8, hover.y - 70) }}>
              <b>{clip(seed.names[hoverAgent.id] ?? `Agent #${hoverAgent.id}`, 42)}</b>
              <span className="lab-core__mono">#{hoverAgent.id} {hoverAgent.job ? JOB_LABEL[JOB_OF[hoverAgent.job]] : "unclassified"}</span>
              <span>{hoverAgent.lastAnsweredAt === null ? "Never answered us" : `Last answered ${ago(hoverAgent.lastAnsweredAt, now)}`}</span>
              {hoverAgent.latencyMs !== null && <span>Answer time {ms(hoverAgent.latencyMs)}</span>}
              {hoverAgent.hireable && <span className="is-seal">Hireable{hoverAgent.priceUsd !== null ? ` at $${hoverAgent.priceUsd} a call` : ""}</span>}
              {hoverAgent.ours && <span className="is-seal">Ours</span>}
            </div>
          )}

          {/* side: the census log */}
          {!box.phone && (
            <aside className="lab-core__side lab-core__side--left" aria-label="Census calls as they landed">
              <h3>Census calls</h3>
              <ol>
                {log.map((c) => {
                  const a = byId.get(c.id);
                  const seat = layout.byId.get(c.id);
                  const back = playing === null || !seat ? true : playing >= (seat.ans ?? layout.closeAt);
                  return (
                    <li key={c.id} className={!back ? "is-wait" : c.answered ? "" : "is-miss"}>
                      <span className="lab-core__mono lab-core__dim">+{Math.floor(c.offsetMs / 1000)} s</span>
                      <i style={{ background: a?.job ? COLOR[JOB_OF[a.job]] : "#9aa6ad" }} />
                      <span className="lab-core__mono">#{c.id}</span>
                      <span className="lab-core__mono lab-core__dim">{!back ? "calling" : c.answered ? ms(c.latencyMs) : "missed"}</span>
                      <span aria-hidden>{!back ? "" : c.answered ? "✓" : "✕"}</span>
                    </li>
                  );
                })}
              </ol>
              <p className="lab-core__dim">Every five minutes we call each agent that answered us lately. A seat lights when its agent answers; it fades as the answer ages.</p>
            </aside>
          )}
          {!box.phone && (
            <aside className="lab-core__side lab-core__side--right" aria-label="Our agents, latest look">
              <h3>Our four, latest look</h3>
              <ul>
                {CREW.map((m) => {
                  const c = crewBySlug[m.slug];
                  const beat = beats.find((b) => b.slug === m.slug && tNow >= b.from && tNow <= b.until);
                  const due = c?.nextDue ? Math.max(0, Date.parse(c.nextDue) / 1000 - now) : null;
                  return (
                    <li key={m.slug} className={beat ? "is-beat" : ""}>
                      <span className="lab-core__sidename" style={{ color: COLOR[m.job] }}>{m.name}</span>
                      <span className="lab-core__dim lab-core__mono">{beat ? <b className="is-seal">{beat.label}</b> : c?.latest ? `${utc(c.latest.at)} UTC` : "no looks"}</span>
                      <p>{clip(beat?.reason ?? c?.latest?.reason ?? c?.why ?? "not read", 128)}</p>
                      {due !== null && <span className="lab-core__dim lab-core__mono lab-core__next">next look in {due > 0 ? mmss(due) : "a moment"}</span>}
                    </li>
                  );
                })}
              </ul>
            </aside>
          )}
        </div>
        <p className="lab-core__legend lab-core__dim">Each light is one listed agent and fades as its last answer ages. In a replay each call leaves at its recorded second (calls in the same second are spread across it) and lights its seat after that agent's recorded answer time. The halos and blinking on our four are decoration.</p>
      </section>

      {/* phone: the two lists under the stage */}
      {box.phone && (
        <section className="lab-core__phonelists">
          <h3>Our four, latest look</h3>
          <ul>
            {CREW.map((m) => {
              const c = crewBySlug[m.slug];
              return (
                <li key={m.slug}>
                  <BotCanvas job={m.job} seed={m.id} state={poseToState(c?.pose, c?.why)} ours size={40} />
                  <div>
                    <span className="lab-core__sidename" style={{ color: COLOR[m.job] }}>{m.name}</span>
                    <p>{clip(c?.latest?.reason ?? c?.why ?? "not read", 120)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* cards */}
      <section className="lab-core__cards" aria-label="Our agents">
        {CREW.map((m) => (
          <AgentCard key={m.slug} m={m} crew={crewBySlug[m.slug]} series={seed.series[m.slug]} now={now} />
        ))}
      </section>

      <section id="sheet" className="lab-core__panels">
        <LooksPanel turns={seed.turns} />
        <div className="lab-core__panel lab-core__census">
          <header><h3>Census</h3><span className="lab-core__dim">{round ? `${utc(round.start)} UTC round` : "not read"}</span></header>
          <ul className="lab-core__bars">
            {(["range", "yield", "grid", "guard"] as BotJob[]).map((j) => (
              <li key={j}>
                <span>{JOB_LABEL[j]}</span>
                <b style={{ width: `${((byJob[j] ?? 0) / Math.max(1, ...Object.values(byJob))) * 100}%`, background: COLOR[j] }} />
                <em className="lab-core__mono">{byJob[j] ?? 0}</em>
              </li>
            ))}
            {byJob.none ? (
              <li>
                <span>unclassified</span>
                <b style={{ width: `${(byJob.none / Math.max(1, ...Object.values(byJob))) * 100}%`, background: "#9aa6ad" }} />
                <em className="lab-core__mono">{byJob.none}</em>
              </li>
            ) : null}
          </ul>
          <dl className="lab-core__facts">
            <div><dt>Fastest tenth</dt><dd className="lab-core__mono">{ms(q(0.1))}</dd></div>
            <div><dt>Median answer</dt><dd className="lab-core__mono">{ms(q(0.5))}</dd></div>
            <div><dt>Slowest</dt><dd className="lab-core__mono">{ms(lat.length ? lat[lat.length - 1] : null)}</dd></div>
            <div><dt>Answered today</dt><dd className="lab-core__mono">{answeredToday}</dd></div>
            <div><dt>Never answered</dt><dd className="lab-core__mono">{neverAnswered}</dd></div>
          </dl>
        </div>
        <div className="lab-core__panel lab-core__graves">
          <header><h3>Graveyard</h3><span className="lab-core__dim">all time</span></header>
          <div className="lab-core__gravegrid">
            {[
              { n: pulse.graves?.took, label: "took payment, delivered nothing", job: "guard" as BotJob, cls: "is-red" },
              { n: pulse.graves?.refused, label: "refused a correct payment", job: "grid" as BotJob, cls: "is-amber" },
              { n: pulse.graves?.ours, label: "our own mistakes", job: "range" as BotJob, cls: "" },
            ].map((g) => (
              <div key={g.label}>
                <BotCanvas job={g.job} seed={g.label} state="graveyard" size={44} />
                <b className={g.cls}>{g.n ?? "not read"}</b>
                <span>{g.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function num(v: unknown, d: number): string | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n.toFixed(d) : null;
}

type CrewRow = NonNullable<Pulse["crew"]>[number];

function EventChip({ ev, style }: { ev: { kind: "ok" | "slow" | "miss"; lead: string; shown: { at: number; text: string }[] }; style?: React.CSSProperties }) {
  return (
    <span className={`lab-core__ev${ev.kind === "miss" ? " is-miss" : ev.kind === "slow" ? " is-slow" : ""}`} style={style}>
      <i aria-hidden>{ev.kind === "miss" ? "\u2715" : "\u2713"}</i>
      {ev.lead && <b>{ev.lead}</b>}
      {ev.shown.map((p) => (
        <span key={p.text}>{p.text}</span>
      ))}
    </span>
  );
}

function HudLine({ slug, crew, phone }: { slug: CrewSlug; crew: CrewRow | undefined; phone: boolean }) {
  const r = (crew?.latest?.readings ?? {}) as Record<string, unknown>;
  if (slug === "guard-1") {
    const hf = num(r.healthFactor, 2);
    return <span className="lab-core__hudline"><b>hf {hf ?? "not read"}</b>{!phone && <em>safe above {num(r.trigger, 2) ?? "?"}</em>}</span>;
  }
  if (slug === "range-1") {
    const out = /out of range/i.test(crew?.why ?? "");
    return <span className="lab-core__hudline"><b className={out ? "is-amber" : ""}>{out ? "out of range" : "in range"}</b>{!phone && <em className="is-amber">cap spent</em>}</span>;
  }
  if (slug === "yield-1") {
    const apr = num(typeof r.venusApr === "number" ? r.venusApr * 100 : null, 2);
    return <span className="lab-core__hudline"><b>0 idle</b>{!phone && <em>venus {apr ?? "?"}%</em>}</span>;
  }
  return <span className="lab-core__hudline"><b className="lab-core__dim">paused by us</b>{!phone && <em>since 23 sep</em>}</span>;
}

function Spark({ pts, color, minSpanFrac = 0.02 }: { pts: [number, number][]; color: string; minSpanFrac?: number }) {
  if (pts.length < 2) return <svg className="lab-core__spark" viewBox="0 0 200 56" preserveAspectRatio="none" aria-hidden><line x1="0" y1="40" x2="200" y2="40" stroke="rgba(255,255,255,0.15)" strokeDasharray="3 5" /></svg>;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const mid = (y0 + y1) / 2;
  const span = Math.max(y1 - y0, Math.abs(mid) * minSpanFrac);
  y0 = mid - span / 2;
  y1 = mid + span / 2;
  const X = (x: number) => ((x - x0) / Math.max(1, x1 - x0)) * 200;
  const Y = (y: number) => 50 - ((y - y0) / Math.max(1e-9, y1 - y0)) * 42;
  const d = pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" ");
  const gid = `g${color.slice(1)}`;
  return (
    <svg className="lab-core__spark" viewBox="0 0 200 56" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L200,56 L0,56 Z`} fill={`url(#${gid})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
    </svg>
  );
}

function AgentCard({ m, crew, series, now }: { m: (typeof CREW)[number]; crew: CrewRow | undefined; series: [number, number][]; now: number }) {
  const st = poseToState(crew?.pose, crew?.why);
  const r = (crew?.latest?.readings ?? {}) as Record<string, unknown>;
  const color = COLOR[m.job];
  const tag = st === "needs" ? { t: "Needs its owner", c: "is-amber" } : st === "paused" ? { t: "Paused", c: "is-dim" } : { t: "On duty", c: "is-seal" };
  let fig = "not read", label = "", sub = "", foot = "";
  if (m.slug === "guard-1") {
    fig = num(r.healthFactor, 2) ?? "not read";
    label = "health factor";
    sub = `It repays below ${num(r.trigger, 2) ?? "?"}. Collateral $${num(r.collateralUsd, 2) ?? "?"}, borrowed $${num(r.borrowUsd, 2) ?? "?"}.`;
    foot = `${series.length} looks since ${series[0] ? `${dayMonth(new Date(series[0][0] * 1000).toISOString())} ${utc(series[0][0])}` : "?"} UTC`;
  } else if (m.slug === "range-1") {
    const tick = typeof r.tick === "number" ? r.tick : null;
    fig = tick !== null ? Math.pow(1.0001, -tick).toFixed(1) : "not read";
    label = "BNB in USDT";
    const range = Array.isArray(r.range) ? (r.range as number[]) : null;
    sub = range ? `Its position covers ${Math.pow(1.0001, -range[1]).toFixed(1)} to ${Math.pow(1.0001, -range[0]).toFixed(1)}. Its USDT cap is spent, 0.05 of 0.05.` : "";
    foot = `${series.length} looks, price at each`;
  } else if (m.slug === "yield-1") {
    fig = typeof r.venusApr === "number" ? `${(r.venusApr * 100).toFixed(2)}%` : "not read";
    label = "Venus supply rate";
    sub = `0 USDT idle above the ${String(r.reserve ?? "0.1")} it keeps for Guard-1. Aave pays ${typeof r.aaveApr === "number" ? (r.aaveApr * 100).toFixed(2) : "?"}%.`;
    foot = "Last move 9 Nov: supplied 0.0648 USDT to Venus";
  } else {
    fig = "Paused";
    label = "by us on 23 Sep";
    sub = "Its trading window lost to simply holding, almost all of it to gas. The losing record stays public.";
    foot = "Last answered us 9 Dec, 21:16 UTC";
  }
  const due = crew?.nextDue ? Math.max(0, Date.parse(crew.nextDue) / 1000 - now) : null;
  return (
    <article className={`lab-core__card${st === "needs" ? " is-needs" : ""}`} style={{ ["--job" as string]: color }}>
      <header>
        <BotCanvas job={m.job} seed={m.id} state={st} ours size={40} label={m.name} />
        <div>
          <h3>{m.name}</h3>
          <span className="lab-core__dim">{JOB_LABEL[m.job]}</span>
        </div>
        <span className={`lab-core__tag ${tag.c}`}>{tag.t}</span>
      </header>
      <div className="lab-core__fig">
        <b style={st === "paused" ? { color: "#8b979c" } : { color, textShadow: `0 0 18px ${color}66` }}>{fig}</b>
        <span>{label}</span>
      </div>
      <Spark pts={series} color={color} minSpanFrac={m.slug === "guard-1" ? 0.04 : 0.02} />
      <p>{sub}</p>
      <footer className="lab-core__dim">
        <span>{foot}</span>
        {due !== null && st !== "paused" && <span className="lab-core__mono">next look {due > 0 ? mmss(due) : "due"}</span>}
      </footer>
    </article>
  );
}

function LooksPanel({ turns }: { turns: Record<CrewSlug, TurnCell[]> }) {
  const all = CREW.flatMap((c) => turns[c.slug]);
  const acted = all.filter((c) => c.outcome === "acted").length;
  return (
    <div className="lab-core__panel lab-core__looks">
      <header>
        <h3>Looks</h3>
        <span className="lab-core__dim">the last 96 per agent, oldest first</span>
        <span className="lab-core__mono lab-core__right">{acted} acted of {all.length}</span>
      </header>
      {CREW.map((c) => (
        <div key={c.slug} className="lab-core__looksrow">
          <span style={{ color: COLOR[c.job] }}>{c.name}</span>
          {turns[c.slug].length ? (
            <ol>
              {turns[c.slug].map((t, i) => (
                <li key={i} title={`${utc(t.at)} UTC, ${dayMonth(t.at)}: ${t.reason}`} className={t.outcome === "acted" ? "is-acted" : t.needs ? "is-needs" : ""} style={{ ["--job" as string]: COLOR[c.job] }} />
              ))}
            </ol>
          ) : (
            <em className="lab-core__dim">no looks: paused by us on 23 Sep</em>
          )}
        </div>
      ))}
      <p className="lab-core__legend lab-core__dim">
        <i className="k1" /> nothing to do <i className="k2" /> waiting on its owner <i className="k3" /> acted, with transactions
      </p>
    </div>
  );
}
