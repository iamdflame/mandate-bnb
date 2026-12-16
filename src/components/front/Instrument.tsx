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
import { ago, until } from "./time";

/** What each agent's leash lets it do, from the policies its leash is granted with (lib/leash/policy). */
const MAY: Record<FrontLook["slug"], string> = {
  "guard-1": "May only repay the account's own Venus loan.",
  "range-1": "May only move the position back to the account, within a cap.",
  "yield-1": "May only supply USDT to Venus and take it back, to the account.",
};
const JOB_WORDS: Record<FrontLook["slug"], string> = {
  "guard-1": "Keeps a Venus loan clear of liquidation",
  "range-1": "Keeps a PancakeSwap position in range",
  "yield-1": "Puts idle USDT where it earns",
};
const TONE_WORDS: Record<FrontLook["tone"], string> = {
  calm: "Watching",
  alarm: "Needs to act",
  held: "Held by its leash",
  acted: "Acted",
  failed: "Did not land",
  asleep: "Not looking",
};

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
  return (
    <svg className="fi__trail" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <path d={d} />
      <circle cx={lx} cy={ly} r="2.4" />
    </svg>
  );
}

function HfGauge({ hf, trigger }: { hf: number; trigger: number }) {
  const W = 300;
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

function RangeGauge({ price, low, high }: { price: number; low: number; high: number }) {
  const W = 300;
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
      <text className="fi__lbl" x={anchor(bandMid) === "end" ? W - 8 : anchor(bandMid) === "start" ? 8 : bandMid} y={9} textAnchor={anchor(bandMid)}>earns {f(low)} to {f(high)}</text>
      {out ? <line className="fi__gap" x1={x(price)} x2={price < low ? x(low) : x(high)} y1={22} y2={22} /> : null}
      <circle className={`fi__glow${out ? " fi__glow--warn" : ""}`} cx={x(price)} cy={22} r={9} />
      <circle className={`fi__dot${out ? " fi__dot--warn" : ""}`} cx={x(price)} cy={22} r={4.5} />
      <text className="fi__lbl" x={x(price)} y={43} textAnchor={anchor(x(price))}>BNB {f(price)}{out ? ", out of range" : ""}</text>
    </svg>
  );
}

function RatesGauge({ venus, aave }: { venus: number; aave: number | null }) {
  const W = 300;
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
}

export default function Instrument({ look, nowS, trail = [], compact = false }: InstrumentProps) {
  const a = FRONT_AGENTS[look.slug];
  const g = look.gauge;
  const atS = look.at ? Date.parse(look.at) / 1000 : null;
  const dueS = look.nextDue ? Date.parse(look.nextDue) / 1000 : null;
  const fresh = atS !== null && nowS - atS < 15 * 60;
  const big =
    g?.kind === "hf"
      ? { v: g.hf.toFixed(2), u: "health factor" }
      : g?.kind === "range"
        ? { v: g.price >= 100 ? g.price.toFixed(1) : g.price.toFixed(2), u: "BNB in USDT" }
        : g?.kind === "rates"
          ? { v: `${(g.venus * 100).toFixed(2)}%`, u: "Venus pays a year" }
          : null;
  const act = look.lastAction;
  return (
    <article className={`fi${compact ? " fi--compact" : ""}`} data-tone={look.tone} data-job={a.job} aria-labelledby={`fi-${look.slug}`}>
      <span className="fi__corner fi__corner--tl" aria-hidden="true" />
      <span className="fi__corner fi__corner--br" aria-hidden="true" />
      <header className="fi__head">
        <h3 className="fi__name" id={`fi-${look.slug}`}>
          <a href={`/agents/${a.id}`}>{a.name}</a>
        </h3>
        <span className="k-tag k-tag--ours">Ours</span>
        <span className="fi__state">
          <span className={`k-dot ${look.tone === "calm" || look.tone === "acted" ? (fresh ? "k-dot--live" : "k-dot--ready") : look.tone === "asleep" ? "" : look.tone === "failed" ? "k-dot--err" : "k-dot--warn"}`} aria-hidden="true" />
          {TONE_WORDS[look.tone]}
        </span>
      </header>
      <p className="fi__job">{JOB_WORDS[look.slug]}</p>

      {big ? (
        <div className="fi__fig">
          <span className="fi__big k-num">{big.v}</span>
          <span className="fi__unit">{big.u}</span>
          <Trail pts={trail} log={g?.kind === "hf"} />
        </div>
      ) : null}
      {g?.kind === "hf" ? <HfGauge hf={g.hf} trigger={g.trigger} /> : g?.kind === "range" ? <RangeGauge {...g} /> : g?.kind === "rates" ? <RatesGauge venus={g.venus} aave={g.aave} /> : null}

      <p className="fi__said">{look.decision}</p>

      {!compact && look.read.length ? (
        <dl className="fi__read">
          {look.read.slice(0, 3).map((r) => (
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
      </footer>
    </article>
  );
}
