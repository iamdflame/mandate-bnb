"use client";
/**
 * One of our agents at work, as an instrument: the figure it watches drawn
 * against the line it acts on, what it read at its last look and how old that
 * is, what its leash lets it do, and the last time it really moved money,
 * with the transactions.
 *
 * Every figure comes from the agent's own run record (lib/view/front). A
 * reading it did not record is left out, never drawn as 0. Ages tick on the
 * page clock; nothing here moves unless the figure behind it does.
 */

import { hfAt, rangeWindow, stepWords, FRONT_AGENTS, type FrontLook } from "@/lib/view/front";
import { txUrl } from "@/lib/config";
import Agent from "@/components/characters/Agent";
import { ago, until } from "./time";

/** What each agent's leash lets it do, from the policies its leash is granted with (lib/leash/policy). */
const MAY: Record<FrontLook["slug"], string> = {
  "guard-1": "May only repay the account's own Venus loan.",
  "range-1": "May only move the position back to the account, within a cap.",
  "yield-1": "May only supply USDT to Venus and take it back, to the account.",
};
/** Each agent's job, on the demo account all three of ours run on (lib/house/run: DEMO_ADDRESS). */
const JOB_WORDS: Record<FrontLook["slug"], string> = {
  "guard-1": "Keeps the demo account's Venus loan clear of liquidation",
  "range-1": "Keeps the demo account's PancakeSwap position in range",
  "yield-1": "Puts the demo account's idle USDT where it earns",
};
const TONE_WORDS: Record<FrontLook["tone"], string> = {
  calm: "Watching",
  alarm: "Needs to act",
  held: "Held by its leash",
  acted: "Acted",
  failed: "Did not land",
  asleep: "Not looking",
};
/** Where each panel leads: only Guard-1 and Yield-1 can be given limits on a visitor's own wallet (lib/leash/policy). */
const GO: Record<FrontLook["slug"], string> = {
  "guard-1": "Hire Guard-1, or let it guard your own loan",
  "range-1": "Hire Range-1 for an answer on your position",
  "yield-1": "Hire Yield-1, or let it work your idle USDT",
};
/** A look this far past its due time is late, and the panel says so rather than "Watching" (the cron ticks every five minutes, so a few minutes over is normal). */
const LATE_S = 10 * 60;
const JOB_OF: Record<FrontLook["slug"], "health-factor" | "rebalancing" | "yield-optimisation"> = { "guard-1": "health-factor", "range-1": "rebalancing", "yield-1": "yield-optimisation" };
/** The read cells that repeat the big figure or the gauge are left out (detail review B3). */
const SHOWN_ELSEWHERE = new Set(["Health factor", "BNB price", "Its range"]);
/** How long the trail covers, in words: "last 10 h", "last 6 days". */
function spanWords(pts: [number, number][]): string | null {
  if (pts.length < 2) return null;
  const s = pts[pts.length - 1]![0] - pts[0]![0];
  const h = Math.round(s / 3600);
  return h < 1 ? `last ${Math.max(1, Math.round(s / 60))} min` : h < 48 ? `last ${h} h` : `last ${Math.round(h / 24)} days`;
}

/** The range in one plain line: where BNB is against the band the position earns in. */
function rangeLine(price: number, low: number, high: number): string {
  const f = (n: number) => (n >= 100 ? n.toFixed(0) : n.toFixed(2));
  const band = `the ${f(low)} to ${f(high)} band where the position earns`;
  if (price < low) return `BNB is ${Math.round((1 - price / low) * 100)}% below ${band}.`;
  if (price > high) return `BNB is ${Math.round((price / high - 1) * 100)}% above ${band}.`;
  return `BNB is inside ${band}.`;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The trail of the figure over its recent looks, oldest first. */
function Trail({ pts, w = 132, h = 30, log = false }: { pts: [number, number][]; w?: number; h?: number; log?: boolean }) {
  if (pts.length < 2) return null;
  const ys = pts.map(([, v]) => (log ? Math.log10(Math.max(1e-6, v)) : v));
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const t0 = pts[0]![0];
  const t1 = pts[pts.length - 1]![0];
  const x = (t: number) => (t1 === t0 ? w : ((t - t0) / (t1 - t0)) * (w - 4) + 2);
  const y = (v: number) => (hi === lo ? h / 2 : h - 3 - ((v - lo) / (hi - lo)) * (h - 6));
  const d = pts.map(([t], i) => `${i ? "L" : "M"}${x(t).toFixed(1)},${y(ys[i]!).toFixed(1)}`).join("");
  const [lx, ly] = [x(t1), y(ys[ys.length - 1]!)];
  const span = spanWords(pts);
  return (
    <span className="fi__trail">
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
        <path d={d} />
        <circle cx={lx} cy={ly} r="2.4" />
      </svg>
      {span ? <small>{span}</small> : null}
    </span>
  );
}

function HfGauge({ hf, trigger, W = 300 }: { hf: number; trigger: number; W?: number }) {
  const x = (v: number) => 8 + hfAt(v) * (W - 16);
  const xs = { liq: x(1), warn: x(1.1), trig: x(trigger), now: x(hf) };
  const safe = hf >= trigger;
  return (
    <svg className={`fi__gauge${safe ? " fi__gauge--safe" : " fi__gauge--warn"}`} viewBox={`0 0 ${W} 50`} role="img" aria-label={`Health factor ${hf.toFixed(2)}, against a repay trigger of ${trigger.toFixed(2)}. Liquidation is at 1.`}>
      <rect className="fi__track" x={8} y={19} width={W - 16} height={6} rx={3} />
      <rect className="fi__zone fi__zone--err" x={xs.liq} y={19} width={Math.max(2, xs.warn - xs.liq)} height={6} rx={2} />
      <rect className="fi__zone fi__zone--warn" x={xs.warn} y={19} width={Math.max(2, xs.trig - xs.warn)} height={6} />
      <rect className="fi__zone fi__zone--ok" x={xs.trig} y={19} width={Math.max(0, xs.now - xs.trig)} height={6} />
      <line className="fi__mark-line" x1={xs.trig} x2={xs.trig} y1={13} y2={31} />
      <text className="fi__lbl" x={xs.liq} y={43}>1 liquidation</text>
      <text className="fi__lbl" x={Math.max(8, xs.trig - 4)} y={9}>repays below {trigger.toFixed(2)}</text>
      <text className="fi__lbl" x={W - 8} y={43} textAnchor="end">100</text>
      <circle className="fi__glow" cx={xs.now} cy={22} r={9} />
      <circle className="fi__dot" cx={xs.now} cy={22} r={4.5} />
    </svg>
  );
}

function RangeGauge({ price, low, high, W = 300 }: { price: number; low: number; high: number; W?: number }) {
  const { from, to } = rangeWindow({ price, low, high });
  const x = (v: number) => 8 + ((v - from) / (to - from)) * (W - 16);
  const out = price < low || price > high;
  const f = (n: number) => (n >= 100 ? n.toFixed(0) : n.toFixed(2));
  // A label near an edge is anchored to that edge, so it never runs out of the panel.
  const anchor = (px: number) => (px < 70 ? "start" : px > W - 70 ? "end" : "middle");
  const bandMid = (x(low) + x(high)) / 2;
  return (
    <svg className="fi__gauge" viewBox={`0 0 ${W} 50`} role="img" aria-label={`BNB at ${f(price)} USDT; the position earns between ${f(low)} and ${f(high)}. ${out ? "Out of range." : "In range."}`}>
      <rect className="fi__track" x={8} y={19} width={W - 16} height={6} rx={3} />
      <rect className="fi__zone fi__zone--band" x={x(low)} y={15} width={Math.max(3, x(high) - x(low))} height={14} rx={2} />
      <text className="fi__lbl" x={anchor(bandMid) === "end" ? W - 8 : anchor(bandMid) === "start" ? 8 : bandMid} y={9} textAnchor={anchor(bandMid)}>earns fees between {f(low)} and {f(high)}</text>
      {out ? <line className="fi__gap" x1={x(price)} x2={price < low ? x(low) : x(high)} y1={22} y2={22} /> : null}
      <circle className={`fi__glow${out ? " fi__glow--warn" : ""}`} cx={x(price)} cy={22} r={9} />
      <circle className={`fi__dot${out ? " fi__dot--warn" : ""}`} cx={x(price)} cy={22} r={4.5} />
      <text className="fi__lbl" x={x(price)} y={43} textAnchor={anchor(x(price))}>BNB at {f(price)}{out ? ", out of range" : ""}</text>
    </svg>
  );
}

function RatesGauge({ venus, aave, W = 300 }: { venus: number; aave: number | null; W?: number }) {
  const max = Math.max(venus, aave ?? 0) * 1.3 || 0.01;
  const w = (r: number) => Math.max(3, (r / max) * (W - 120));
  const p = (r: number) => `${(r * 100).toFixed(2)}%`;
  return (
    <svg className="fi__gauge" viewBox={`0 0 ${W} 50`} role="img" aria-label={`Venus pays ${p(venus)} a year${aave !== null ? `, Aave ${p(aave)}` : ""}. It lends on Venus.`}>
      <text className="fi__lbl fi__lbl--row" x={8} y={18}>Venus</text>
      <rect className="fi__bar fi__bar--on" x={58} y={9} width={w(venus)} height={11} rx={2} />
      <text className="fi__val" x={64 + w(venus)} y={18}>{p(venus)}</text>
      {aave !== null ? (
        <>
          <text className="fi__lbl fi__lbl--row" x={8} y={42}>Aave</text>
          <rect className="fi__bar" x={58} y={33} width={w(aave)} height={11} rx={2} />
          <text className="fi__val fi__val--dim" x={64 + w(aave)} y={42}>{p(aave)}</text>
        </>
      ) : null}
    </svg>
  );
}

export interface InstrumentProps {
  look: FrontLook;
  nowS: number;
  /** The watched figure over its recent looks: [unix seconds, value], oldest first. */
  trail?: [number, number][];
  compact?: boolean;
  /** Drawn larger: the one agent given the stage. */
  lead?: boolean;
}

export default function Instrument({ look, nowS, trail = [], compact = false, lead = false }: InstrumentProps) {
  const a = FRONT_AGENTS[look.slug];
  const g = look.gauge;
  const atS = look.at ? Date.parse(look.at) / 1000 : null;
  const dueS = look.nextDue ? Date.parse(look.nextDue) / 1000 : null;
  const fresh = atS !== null && nowS - atS < 15 * 60;
  const late = (look.tone === "calm" || look.tone === "held") && dueS !== null && nowS - dueS > LATE_S;
  const big =
    g?.kind === "hf"
      ? { v: g.hf.toFixed(2), u: "health factor" }
      : g?.kind === "range"
        ? { v: `$${g.price >= 100 ? g.price.toFixed(0) : g.price.toFixed(2)}`, u: "BNB price" }
        : g?.kind === "rates"
          ? { v: `${(g.venus * 100).toFixed(2)}%`, u: "Venus pays a year" }
          : null;
  const act = look.lastAction;
  return (
    <article className={`fi${compact ? " fi--compact" : ""}${lead ? " fi--lead" : ""}`} data-tone={late ? "late" : look.tone} data-fresh={fresh ? "1" : undefined} data-job={a.job} aria-labelledby={`fi-${look.slug}`}>
      <header className="fi__head">
        <Agent job={JOB_OF[look.slug]} seed={a.id} house size={lead ? 44 : 34} state={late || look.tone === "asleep" ? "dozing" : look.tone === "failed" ? "failed" : "awake"} slot={`fi-${look.slug}`} />
        <h3 className="fi__name" id={`fi-${look.slug}`}>
          <a href={`/agents/${a.id}`}>{a.name}</a>
        </h3>
        <span className="fi__ours">ours</span>
        <span className="fi__state">
          <span className={`k-dot ${late ? "k-dot--warn" : look.tone === "calm" || look.tone === "acted" ? (fresh ? "k-dot--live" : "k-dot--ready") : look.tone === "asleep" ? "" : look.tone === "failed" ? "k-dot--err" : "k-dot--warn"}`} aria-hidden="true" />
          {late ? "Late" : TONE_WORDS[look.tone]}
        </span>
      </header>
      <p className="fi__job">{JOB_WORDS[look.slug]}</p>

      {big ? (
        <div className="fi__fig">
          <span className="fi__big k-num">{big.v}</span>
          <span className="fi__unit">{big.u}</span>
          <Trail pts={trail} log={g?.kind === "hf"} w={lead ? 220 : 132} h={lead ? 44 : 30} />
        </div>
      ) : null}
      {g?.kind === "hf" ? <HfGauge hf={g.hf} trigger={g.trigger} W={lead ? 520 : 300} /> : g?.kind === "range" ? <RangeGauge {...g} W={lead ? 520 : 300} /> : g?.kind === "rates" ? <RatesGauge venus={g.venus} aave={g.aave} W={lead ? 520 : 300} /> : null}
      {g?.kind === "range" ? <p className="fi__plain">{rangeLine(g.price, g.low, g.high)}</p> : null}

      <p className="fi__said">{look.decision}</p>

      {!compact && look.read.some((r) => !SHOWN_ELSEWHERE.has(r.k)) ? (
        <dl className="fi__read">
          {look.read.filter((r) => !SHOWN_ELSEWHERE.has(r.k)).slice(0, 3).map((r) => (
            <div key={r.k}>
              <dt>{r.k}</dt>
              <dd className="k-num">{r.v}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <footer className="fi__foot">
        <p className="fi__clock k-num">
          {atS !== null ? <span>Looked {ago(atS, nowS)}</span> : <span>No look on record</span>}
          {dueS !== null ? <span>Next look {until(dueS, nowS)}</span> : null}
        </p>
        <p className="fi__leash">{MAY[look.slug]}</p>
        {act ? (
          <p className="fi__act">
            <span>Last moved money {day(act.at)}:</span>{" "}
            {act.txs.slice(0, 3).map((t, i) => (
              <span key={t.tx}>
                {i ? ", " : ""}
                <a href={txUrl(t.tx)} target="_blank" rel="noreferrer" className="fi__tx">
                  {((w) => w.charAt(0).toLowerCase() + w.slice(1))(stepWords(t.step, look.slug))}
                </a>
              </span>
            ))}
          </p>
        ) : (
          <p className="fi__act">Has not had to move money yet.</p>
        )}
        <a className="fi__go" href={`/agents/${a.id}`}>
          {GO[look.slug]}
        </a>
      </footer>
    </article>
  );
}
