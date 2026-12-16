"use client";
/**
 * The front door's live parts, in two arrangements:
 *
 *   HeroField  the census field in the middle, our three agents' instruments
 *              beside it, the page's words on the left (direction A)
 *   HeroDeck   the three instruments in a row under the page's words, the
 *              board straight after (direction B)
 *
 * Both start from the server's read of the pulse, so the first paint is real,
 * then poll it every 30 s while the tab is visible (lib/lab/useFeed). A read
 * that fails keeps the last good one and says so.
 */

import { useMemo, type ReactNode } from "react";
import type { Pulse } from "@/lib/view/pulse";
import { useFeed, useNow, useReducedMotion } from "@/lib/lab/useFeed";
import { FRONT_ORDER, censusOf, lookOf, type FrontSlug } from "@/lib/view/front";
import Instrument from "./Instrument";
import Field from "./Field";
import { ago } from "./time";

export type Trails = Partial<Record<FrontSlug, [number, number][]>>;

function useFront(seed: Pulse) {
  const feed = useFeed(seed);
  // The first render on both sides is the read's own moment, so the server and the browser draw the same ages; the clock runs from there.
  const nowS = useNow(1000, seed.readAt);
  const reduce = useReducedMotion();
  const p = feed.pulse;
  const looks = useMemo(() => FRONT_ORDER.map((slug) => lookOf(slug, p.crew?.find((c) => c.slug === slug) ?? null)), [p.crew]);
  const census = useMemo(() => censusOf(p.agents), [p.agents]);
  return { feed, p, nowS, reduce, looks, census };
}

const clock = (s: number) => new Date(s * 1000).toISOString().slice(11, 19);

/** The strip across the top: the clock, the market's size, how many answered, and how old the read is. */
function Bar({ p, nowS, stale, census }: { p: Pulse; nowS: number; stale: boolean; census: { answered: number; lastCallAt: string | null } }) {
  const readS = Date.parse(p.readAt) / 1000;
  const lastS = census.lastCallAt ? Date.parse(census.lastCallAt) / 1000 : null;
  return (
    <div className="fl-bar k-num" role="group" aria-label="The market, read live">
      <span className="fl-bar__live">
        <span className={`k-dot ${stale ? "k-dot--warn" : "k-dot--live"}`} aria-hidden="true" />
        {stale ? "Last read failed" : "Live"}
      </span>
      <span className="fl-bar__clock" suppressHydrationWarning>
        {clock(nowS)} UTC
      </span>
      <span>
        <b>{p.listed}</b> agents listed on BNB Chain
      </span>
      <span>
        <b>{p.hireable}</b> ready to hire
      </span>
      <span>
        <b>{census.answered}</b> answered our last call
      </span>
      {lastS !== null ? <span className="fl-bar__last" suppressHydrationWarning>last call {ago(lastS, nowS)}</span> : null}
      <span className="fl-bar__src" suppressHydrationWarning>
        read {ago(readS, nowS)}
      </span>
    </div>
  );
}

export function HeroField({ seed, trails, names, children }: { seed: Pulse; trails: Trails; names?: Record<string, string>; children: ReactNode }) {
  const { feed, p, nowS, reduce, looks, census } = useFront(seed);
  return (
    <section className="fa" aria-labelledby="fa-h">
      <Bar p={p} nowS={nowS} stale={feed.stale} census={census} />
      <div className="fa__grid">
        <div className="fa__copy">{children}</div>
        <div className="fa__field">
          <Field pulse={p} nowS={nowS} reduce={reduce} names={names} />
          <p className="fa__legend">
            <span><i className="fa__key fa__key--on" aria-hidden="true" /> answered lately</span>
            <span><i className="fa__key" aria-hidden="true" /> quiet</span>
            <span><i className="fa__key fa__key--off" aria-hidden="true" /> never answered</span>
            <span><i className="fa__key fa__key--miss" aria-hidden="true" /> missed our last call</span>
          </p>
        </div>
        <div className="fa__deck" aria-label="Our agents at work on our own account">
          <p className="fa__deck-h">Ours, at work on our own account</p>
          {looks.map((l) => (
            <Instrument key={l.slug} look={l} nowS={nowS} trail={trails[l.slug]} compact />
          ))}
        </div>
      </div>
    </section>
  );
}

export function HeroDeck({ seed, trails, children }: { seed: Pulse; trails: Trails; children: ReactNode }) {
  const { feed, p, nowS, looks, census } = useFront(seed);
  return (
    <section className="fb" aria-labelledby="fb-h">
      <Bar p={p} nowS={nowS} stale={feed.stale} census={census} />
      <div className="fb__head">{children}</div>
      <div className="fb__deck-wrap">
        <p className="fb__deck-h">
          Three of ours, at work on our own account now. <span>Every figure is read from the chain, with its age.</span>
        </p>
        <div className="fb__deck">
          {looks.map((l) => (
            <Instrument key={l.slug} look={l} nowS={nowS} trail={trails[l.slug]} />
          ))}
        </div>
      </div>
    </section>
  );
}
