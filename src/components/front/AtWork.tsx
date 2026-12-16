"use client";
/**
 * Our three agents at work, said plainly (round 4 of the front door, 16 Dec).
 * The instruments they replace led with a health factor of 51.18, a log-scale
 * gauge and six small lines of terms; the founder found them "very hard to
 * understand". Two ways to say the same looks:
 *
 *   WorkCards  each agent as a card: what it looks after, one word for how
 *              that is, one sentence on what it saw and did, one picture,
 *              how often it looked today, the last time it moved money; the
 *              terms of art one tap away
 *   WorkLanes  the last day on one clock: a lane per agent with a mark for
 *              every look, so "it checks every 10 minutes and has not needed
 *              to act" is something you see, not something you read
 *
 * Both read the looks from the pulse (plain.ts plainOf) and the day's looks
 * from the run record (load.ts beats). Nothing is drawn that was not read.
 */

import { Check } from "lucide-react";
import { txUrl } from "@/lib/config";
import Agent from "@/components/characters/Agent";
import type { FrontLook } from "@/lib/view/front";
import { DEMO_ADDRESS } from "@/lib/demo-address";
import { ago } from "./time";
import { actPct, countsOf, cushionAt, lastMoveOf, plainOf, wholePct, type Beat, type Beats, type Plain } from "./plain";

const JOB_OF = { guard: "health-factor", range: "rebalancing", yield: "yield-optimisation" } as const;
const dollars = (n: number): string => (n >= 100 ? `$${Math.round(n).toLocaleString("en-US")}` : `$${n.toFixed(2)}`);
const pct = (r: number): string => `${(r * 100).toFixed(2)}%`;

/* ------------------------------------------------------------ the one picture per agent */

/** Guard-1: how much the collateral could fall before liquidation, on a plain 0 to 100% bar. */
function Cushion({ hf, trigger }: { hf: number; trigger: number }) {
  const now = cushionAt(hf);
  const at = cushionAt(trigger);
  const near = Math.abs(now - at) < 0.18;
  return (
    <figure className="fw-pic" aria-label={`Cushion ${wholePct(now)}. Guard-1 repays at ${actPct(at)}. Liquidation at 0%.`}>
      <div className="fw-cush">
        <span className="fw-cush__fill" style={{ width: `${now * 100}%` }} />
        <span className="fw-cush__mark" style={{ left: `${at * 100}%` }} />
        <span className="fw-cush__dot" style={{ left: `${now * 100}%` }} />
      </div>
      <div className="fw-cush__lbls k-num" aria-hidden="true">
        <span className="fw-cush__l0">Liquidated at 0%</span>
        <span className="fw-cush__lat" style={{ left: `${at * 100}%` }}>
          Repays at {actPct(at)}
        </span>
        <span className={`fw-cush__lnow${near ? " fw-cush__lnow--up" : ""}`} style={{ left: `${now * 100}%` }}>
          Now {wholePct(now)}
        </span>
      </div>
    </figure>
  );
}

/** Range-1: where BNB is against the band the position earns in. */
function Band({ price, low, high }: { price: number; low: number; high: number }) {
  const span = Math.max(high - low, price * 0.02);
  const from = Math.min(low, price) - span * 0.6;
  const to = Math.max(high, price) + span * 0.6;
  const x = (v: number) => ((v - from) / (to - from)) * 100;
  const out = price < low || price > high;
  return (
    <figure className="fw-pic" aria-label={`BNB at ${dollars(price)}. The position earns fees between ${dollars(low)} and ${dollars(high)}.${out ? " Out of range." : ""}`}>
      <div className="fw-band">
        <span className="fw-band__zone" style={{ left: `${x(low)}%`, width: `${Math.max(1.5, x(high) - x(low))}%` }} />
        <span className={`fw-band__dot${out ? " fw-band__dot--out" : ""}`} style={{ left: `${x(price)}%` }} />
      </div>
      <div className="fw-band__lbls k-num" aria-hidden="true">
        <span className="fw-band__lz" style={{ left: `${(x(low) + x(high)) / 2}%` }} data-edge={x(high) > 62 ? "end" : x(low) < 38 ? "start" : undefined}>
          Earns fees {dollars(low)} to {dollars(high)}
        </span>
        <span className="fw-band__lp" style={{ left: `${x(price)}%` }} data-edge={x(price) > 70 ? "end" : x(price) < 30 ? "start" : undefined}>
          BNB {dollars(price)}
        </span>
      </div>
    </figure>
  );
}

/** Yield-1: what each market pays a year, as two bars. */
function Rates({ venus, aave }: { venus: number; aave: number | null }) {
  const max = Math.max(venus, aave ?? 0) || 0.01;
  return (
    <figure className="fw-pic fw-rates k-num" aria-label={`Venus pays ${pct(venus)} a year${aave !== null ? `, Aave ${pct(aave)}` : ""}.`}>
      <div className="fw-rates__row">
        <span>Venus pays</span>
        <span className="fw-rates__bar fw-rates__bar--on" style={{ width: `${(venus / max) * 100}%` }} />
        <b>{pct(venus)} a year</b>
      </div>
      {aave !== null ? (
        <div className="fw-rates__row">
          <span>Aave pays</span>
          <span className="fw-rates__bar" style={{ width: `${(aave / max) * 100}%` }} />
          <b>{pct(aave)} a year</b>
        </div>
      ) : null}
    </figure>
  );
}

function Picture({ p }: { p: Plain }) {
  const g = p.gauge;
  if (g?.kind === "hf") return <Cushion hf={g.hf} trigger={g.trigger} />;
  if (g?.kind === "range") return <Band price={g.price} low={g.low} high={g.high} />;
  if (g?.kind === "rates") return <Rates venus={g.venus} aave={g.aave} />;
  return null;
}

function LastMove({ look }: { look: FrontLook }) {
  const m = lastMoveOf(look);
  if (!m) return <span>{look.slug === "guard-1" ? "Has never needed to repay this loan." : "Has not moved money yet."}</span>;
  return (
    <span>
      Last moved money on {m.day}:{" "}
      <a href={txUrl(m.txs[m.txs.length - 1]!.tx)} target="_blank" rel="noreferrer">
        {m.words}
      </a>
    </span>
  );
}

function Details({ p, look, nowS }: { p: Plain; look: FrontLook; nowS: number }) {
  const atS = look.at ? Date.parse(look.at) / 1000 : null;
  return (
    <details className="fw-more">
      <summary>See the numbers</summary>
      <dl className="k-num">
        {p.details.map((d) => (
          <div key={d.k}>
            <dt>{d.k}</dt>
            <dd>{d.v}</dd>
          </div>
        ))}
        {atS !== null ? (
          <div>
            <dt>Last look</dt>
            <dd suppressHydrationWarning>{ago(atS, nowS)}</dd>
          </div>
        ) : null}
      </dl>
      <p>{p.may}</p>
    </details>
  );
}

/** What each of ours has delivered and costs, by token id, as the hire board says it. */
export type Offers = Record<string, { proof: string | null; price: string | null; href: string }>;

/* ------------------------------------------------------------ W1: one card each */

export function WorkCards({ looks, nowS, beats, offers }: { looks: FrontLook[]; nowS: number; beats: Beats; offers: Offers }) {
  return (
    <div className="fw" aria-labelledby="fw-h">
      <header className="fw__head">
        <h2 className="fw__h" id="fw-h">
          Watch three of ours before you hire
        </h2>
        <p className="fw__sub">
          They look after a small account we fund. <a href={`/diagnose?q=${DEMO_ADDRESS}`}>See&nbsp;the&nbsp;account</a>
        </p>
      </header>
      <div className="fw__cards">
        {looks.map((look) => {
          const p = plainOf(look, nowS);
          const c = countsOf(beats[look.slug], nowS);
          return (
            <article key={p.slug} className="fw-card" data-job={p.job} data-tone={p.tone} aria-labelledby={`fw-${p.slug}`}>
              <header className="fw-card__head">
                <Agent job={JOB_OF[p.job]} seed={p.id} house size={44} state={p.tone === "idle" ? "dozing" : p.tone === "err" ? "failed" : "awake"} slot={`fw-${p.slug}`} />
                <div>
                  <h3 className="fw-card__name" id={`fw-${p.slug}`}>
                    <a href={`/agents/${p.id}`}>{p.name}</a>
                  </h3>
                  <p className="fw-card__title">{p.title}</p>
                </div>
              </header>
              <p className="fw-card__status">
                <span className="fw-card__dot" aria-hidden="true" />
                {p.status}
              </p>
              <p className="fw-card__said">{p.sentence}</p>
              <Picture p={p} />
              <ul className="fw-card__facts k-num">
                {c ? (
                  <li suppressHydrationWarning>
                    {c.looks ? `Looked ${c.looks} ${c.looks === 1 ? "time" : "times"} in the last day${look.at ? `, last ${ago(Date.parse(look.at) / 1000, nowS)}` : ""}` : "No looks in the last day"}
                  </li>
                ) : null}
                <li>
                  <LastMove look={look} />
                </li>
              </ul>
              <Details p={p} look={look} nowS={nowS} />
              <div className="fw-card__buy">
                {offers[p.id]?.proof ? (
                  <p className="fh-proof k-num" data-tone="good">
                    <Check size={14} strokeWidth={2.6} aria-hidden="true" />
                    {offers[p.id]!.proof}
                  </p>
                ) : null}
                <a className="fw-card__go" href={offers[p.id]?.href ?? `/agents/${p.id}`}>
                  {/* Not on the ready list just now: its page says why, and nothing here says it can be hired. */}
                  {offers[p.id] ? `Hire ${p.name}${offers[p.id]!.price ? ` for ${offers[p.id]!.price}` : ""}` : `See ${p.name}`}
                  <span className="k-sr">: {p.title}</span>
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ W2: the last day on one clock */

const DAY = 86_400;
const KIND_WORDS: Record<Beat[1], string> = { n: "looked, nothing needed doing", a: "moved money", h: "would have acted, stopped by its limit", f: "tried, and it did not land" };

/** The day in one line; a look its limit stopped is not one that needed nothing. */
function dayWords(c: NonNullable<ReturnType<typeof countsOf>>): string {
  if (!c.looks) return "No looks in the last day";
  const looks = `Looked ${c.looks} ${c.looks === 1 ? "time" : "times"}`;
  if (c.held === c.looks) return `${looks}, and its limit stopped it each time`;
  const rest = [c.moved ? `moved money ${c.moved} ${c.moved === 1 ? "time" : "times"}` : null, c.held ? `stopped by its limit ${c.held} ${c.held === 1 ? "time" : "times"}` : null, c.failed ? `${c.failed} did not land` : null].filter(Boolean);
  return rest.length ? `${looks}: ${rest.join(", ")}` : `${looks}. Nothing needed doing.`;
}

function Lane({ beats, nowS }: { beats: Beat[]; nowS: number }) {
  const shown = beats.filter(([t]) => nowS - t <= DAY && t <= nowS + 60);
  const x = (t: number) => Math.min(100, Math.max(0, ((t - (nowS - DAY)) / DAY) * 100));
  return (
    <div className="fw-lane__track" role="img" aria-label={`${shown.length} looks in the last 24 hours`}>
      {[6, 12, 18].map((h) => (
        <span key={h} className="fw-lane__hour" style={{ left: `${(h / 24) * 100}%` }} aria-hidden="true" />
      ))}
      {shown.map(([t, k], i) => (
        <span key={`${t}-${i}`} className={`fw-beat fw-beat--${k}`} style={{ left: `${x(t)}%` }} title={`${new Date(t * 1000).toISOString().slice(11, 16)} UTC: ${KIND_WORDS[k]}`} />
      ))}
      <span className="fw-lane__now" aria-hidden="true" />
    </div>
  );
}

export function WorkLanes({ looks, nowS, beats }: { looks: FrontLook[]; nowS: number; beats: Beats }) {
  return (
    <div className="fw fw--lanes" aria-labelledby="fw-h">
      <header className="fw__head">
        <h2 className="fw__h" id="fw-h">
          The last 24 hours of three of ours
        </h2>
        <p className="fw__sub">
          Every mark is one time an agent looked at the small account we fund for them. <a href={`/diagnose?q=${DEMO_ADDRESS}`}>See the account</a>
        </p>
      </header>
      <div className="fw-lanes">
        <div className="fw-lanes__axis k-num" aria-hidden="true">
          <span />
          <div className="fw-lanes__ticks">
            <span>24 h ago</span>
            <span>18 h</span>
            <span>12 h</span>
            <span>6 h</span>
            <span>now</span>
          </div>
          <span />
        </div>
        {looks.map((look) => {
          const p = plainOf(look, nowS);
          const c = countsOf(beats[look.slug], nowS);
          return (
            <article key={p.slug} className="fw-lane" data-job={p.job} data-tone={p.tone} aria-labelledby={`fw-${p.slug}`}>
              <div className="fw-lane__who">
                <Agent job={JOB_OF[p.job]} seed={p.id} house size={40} state={p.tone === "idle" ? "dozing" : p.tone === "err" ? "failed" : "awake"} slot={`fwl-${p.slug}`} />
                <div>
                  <h3 className="fw-card__name" id={`fw-${p.slug}`}>
                    <a href={`/agents/${p.id}`}>{p.name}</a>
                  </h3>
                  <p className="fw-card__title">{p.title}</p>
                </div>
              </div>
              <div className="fw-lane__day">
                {beats[look.slug] ? <Lane beats={beats[look.slug]!} nowS={nowS} /> : <p className="fw-lane__none">Its record of looks could not be read just now.</p>}
                <p className="fw-lane__count k-num">
                  {c ? dayWords(c) : null}
                </p>
              </div>
              <div className="fw-lane__now-col">
                <p className="fw-card__status">
                  <span className="fw-card__dot" aria-hidden="true" />
                  {p.status}
                </p>
                <p className="fw-card__said">{p.sentence}</p>
                <p className="fw-lane__last">
                  <LastMove look={look} />
                </p>
                <a className="fw-card__go" href={`/agents/${p.id}`}>
                  Hire {p.name}
                  <span className="k-sr">: {p.title}</span>
                </a>
              </div>
            </article>
          );
        })}
        <ul className="fw-lanes__key" aria-label="What the marks mean">
          <li>
            <span className="fw-beat fw-beat--n" aria-hidden="true" /> Looked, nothing needed doing
          </li>
          <li>
            <span className="fw-beat fw-beat--a" aria-hidden="true" /> Moved money
          </li>
          <li>
            <span className="fw-beat fw-beat--h" aria-hidden="true" /> Would have acted, stopped by its limit
          </li>
          <li>
            <span className="fw-beat fw-beat--f" aria-hidden="true" /> Did not land
          </li>
        </ul>
      </div>
    </div>
  );
}
