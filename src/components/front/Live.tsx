"use client";
/**
 * The front door's live parts. Two first screens share one body:
 *
 *   HeroDeck   (C) the page's words and the two ways in, then our three
 *              agents at work in a row
 *   HeroRing   (A2) the page's words beside the ring of every listed agent,
 *              which says how many of them answered and how many are for
 *              hire; our three agents at work in a row under it
 *   FunnelRing (C, lower down) the same ring as a section: how the listed
 *              agents narrow to the ones a person can hire
 *   HeroField  (D, round 3) the ring at full size with the page's words in
 *              its middle, and labels on the lights whose agents just did
 *              something: what, and when
 *
 * Each starts from the server's read of the pulse, so the first paint is
 * real, then polls it every 30 s while the tab is visible (lib/lab/useFeed).
 * A read that fails keeps the last good one and says so.
 */

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import type { Pulse } from "@/lib/view/pulse";
import type { Receipt } from "@/lib/market/receipt";
import { Mark } from "@/components/x/Brand";
import { useFeed, useNow, useReducedMotion } from "@/lib/lab/useFeed";
import { FRONT_ORDER, censusOf, funnelOf, lookOf, type FrontSlug } from "@/lib/view/front";
import { DEMO_ADDRESS } from "@/lib/demo-address";
import Instrument from "./Instrument";
import { WorkCards, WorkLanes, type Offers } from "./AtWork";
import { workLook, type Beats } from "./plain";
import Field from "./Field";
import LiveBoundary from "./LiveBoundary";
import { actsOf, type Act, type FieldTag } from "./tags";
import { ago } from "./time";

export type Trails = Partial<Record<FrontSlug, [number, number][]>>;

function useFront(seed: Pulse) {
  const feed = useFeed(seed);
  // The first render on both sides is the read's own moment, so the server and the browser draw the same ages; the clock runs from there.
  const nowS = useNow(1000, seed.readAt);
  const reduce = useReducedMotion();
  const p = feed.pulse;
  const looks = useMemo(() => FRONT_ORDER.map((slug) => lookOf(slug, p.crew?.find((c) => c.slug === slug) ?? null)), [p.crew]);
  const funnel = useMemo(() => funnelOf(p), [p]);
  const census = useMemo(() => censusOf(p.agents), [p.agents]);
  return { feed, p, nowS, reduce, looks, funnel, census };
}

const utc = (iso: string) => new Date(iso).toISOString().slice(11, 16);

/** One line across the top: the market's size, how many answered us lately, how many are for hire, and how old the read is. */
function Bar({ p, nowS, stale, funnel }: { p: Pulse; nowS: number; stale: boolean; funnel: { listed: number; inDay: number; hireable: number } }) {
  const readS = Date.parse(p.readAt) / 1000;
  // "Live" only while the read is under two minutes old; past that the bar says how old it is, and nothing pulses (detail review S7).
  const live = !stale && nowS - readS < 120;
  return (
    <div className="fl-bar k-num" role="group" aria-label="The market, as last read">
      <span className={`fl-bar__live${live ? "" : " fl-bar__live--old"}`} suppressHydrationWarning>
        <span className={`k-dot ${stale ? "k-dot--warn" : live ? "k-dot--live" : "k-dot--ready"}`} aria-hidden="true" />
        {stale ? `Last read failed, showing the read of ${ago(readS, nowS)}` : live ? "Live" : `Read ${ago(readS, nowS)}`}
      </span>
      <span>
        <b>{funnel.listed}</b> listed
      </span>
      <span>
        <b>{funnel.inDay}</b> <span className="fl-bar__long">answered us in the last day</span>
        <span className="fl-bar__short">answered in 24 h</span>
      </span>
      <span>
        <b>{funnel.hireable}</b> ready to hire
      </span>
    </div>
  );
}

const DEMO_LINK = (
  <a href={`/diagnose?q=${DEMO_ADDRESS}`}>Open the demo account</a>
);

/** Our agents at work, in a row. */
function Deck({ looks, nowS, trails, id, title, sub }: { looks: ReturnType<typeof useFront>["looks"]; nowS: number; trails: Trails; id: string; title: string; sub: string }) {
  return (
    <div className={`fd fd--${looks.length}`} aria-labelledby={id}>
      <div className="fd__head">
        <h2 className="fd__h" id={id}>
          {title}
        </h2>
        <p className="fd__sub">
          {sub} {DEMO_LINK}
        </p>
      </div>
      <div className="fd__row">
        {looks.map((l) => (
          <Instrument key={l.slug} look={l} nowS={nowS} trail={trails[l.slug]} />
        ))}
      </div>
    </div>
  );
}

/** The ring's middle: how many are for hire, out of how many listed. */
function Core({ funnel }: { funnel: { listed: number; inDay: number; hireable: number } }) {
  return (
    <>
      <span className="ff__n k-num">{funnel.hireable}</span>
      <span className="ff__cap">ready to hire</span>
      <span className="ff__when k-num">of {funnel.listed} listed</span>
    </>
  );
}

/** What the lights mean, and how 840 become 28, in words beside the ring. */
function Key({ p, funnel }: { p: Pulse; funnel: { listed: number; inDay: number; hireable: number } }) {
  return (
    <div className="fk">
      <ol className="fk__steps k-num">
        <li>
          <b>{funnel.listed}</b>
          <span>agents registered on BNB Chain for one of our four jobs, or selling other work we could call. Each is a light.</span>
        </li>
        <li>
          <b>{funnel.inDay}</b>
          <span>
            answered our call in the last day. We call those about every ten minutes and the rest in turn.{p.round ? ` The sweep replays our ${utc(p.round.start)} UTC round.` : ""}
          </span>
        </li>
        <li>
          <b>{funnel.hireable}</b>
          <span>also have a price this market can settle, per answer or in escrow. Those are for hire.</span>
        </li>
      </ol>
      <p className="fk__legend">
        <span>
          <i className="fk__key fk__key--on" aria-hidden="true" /> answered lately
        </span>
        <span>
          <i className="fk__key" aria-hidden="true" /> quiet
        </span>
        <span>
          <i className="fk__key fk__key--off" aria-hidden="true" /> never answered
        </span>
        <span>
          <i className="fk__key fk__key--miss" aria-hidden="true" /> missed our last call
        </span>
      </p>
      <p className="fk__tip">Tap a light to open that agent&apos;s page.</p>
    </div>
  );
}

/** C: the words and the two ways in beside Guard-1 at work, then the other two of ours. */
function HeroDeckLive({ seed, trails, children }: { seed: Pulse; trails: Trails; children: ReactNode }) {
  const { feed, p, nowS, looks, funnel } = useFront(seed);
  const [first, ...rest] = looks;
  return (
    <>
      <section className="fc" aria-labelledby="fc-h">
        <Bar p={p} nowS={nowS} stale={feed.stale} funnel={funnel} />
        <div className="fc__head">
          <div className="fc__words">{children}</div>
          {first ? (
            <div className="fc__stage">
              <p className="fc__stage-h">
                One of ours at work now, on a small demo account we fund. {DEMO_LINK}
              </p>
              <Instrument look={first} nowS={nowS} trail={trails[first.slug]} lead />
            </div>
          ) : null}
        </div>
      </section>
      <section className="fd-band">
        <Deck looks={rest} nowS={nowS} trails={trails} id="fc-deck" title="Two more of ours, on the same account" sub="Each figure is what the agent read on chain at its last look." />
      </section>
    </>
  );
}

/** A2: the words beside the ring, then our agents at work. */
function HeroRingLive({ seed, trails, names, work, beats, offers, children }: { seed: Pulse; trails: Trails; names?: Record<string, string>; /** How our three agents are shown under the ring: plain cards, or the last day as lanes; the instruments when not said. */ work?: "cards" | "lanes"; beats?: Beats; offers?: Offers; children: ReactNode }) {
  const { feed, p, nowS, reduce, looks, funnel } = useFront(seed);
  return (
    <>
      <section className="fr" aria-labelledby="fr-h">
        <Bar p={p} nowS={nowS} stale={feed.stale} funnel={funnel} />
        <div className="fr__grid">
          <div className="fr__copy">{children}</div>
          <div className="fr__ring">
            <Field pulse={p} nowS={nowS} reduce={reduce} names={names} core={<Core funnel={funnel} />} note={false} />
          </div>
          <div className="fr__key">
            <Key p={p} funnel={funnel} />
          </div>
        </div>
      </section>
      <section className="fd-band">
        {work === "cards" ? (
          <WorkCards looks={FRONT_ORDER.map((slug) => workLook(slug, p.crew?.find((c) => c.slug === slug), nowS))} nowS={nowS} beats={beats ?? {}} offers={offers ?? {}} />
        ) : work === "lanes" ? (
          <WorkLanes looks={FRONT_ORDER.map((slug) => workLook(slug, p.crew?.find((c) => c.slug === slug), nowS))} nowS={nowS} beats={beats ?? {}} />
        ) : (
          <Deck looks={looks} nowS={nowS} trails={trails} id="fr-deck" title="Watch three of ours at work before you hire" sub="They run on a small demo account we fund. Each figure is what the agent read on chain at its last look." />
        )}
      </section>
    </>
  );
}

/** C, lower down: the ring as a section of its own, saying how the market narrows. */
function FunnelRingLive({ seed, names }: { seed: Pulse; names?: Record<string, string> }) {
  const { p, nowS, reduce, funnel } = useFront(seed);
  return (
    <section className="fn" aria-labelledby="fn-h">
      <div className="fn__in">
        <div className="fn__words">
          <h2 className="fn__h" id="fn-h">
            How {funnel.listed} listed agents become {funnel.hireable} you can hire
          </h2>
          <Key p={p} funnel={funnel} />
        </div>
        <div className="fn__ring">
          <Field pulse={p} nowS={nowS} reduce={reduce} names={names} core={<Core funnel={funnel} />} note={false} />
        </div>
      </div>
    </section>
  );
}

function ActBody({ a }: { a: Act }) {
  return (
    <Link className="fx-act" href={`/agents/${a.id}`}>
      <span className="fx-act__who" title={a.who}>
        <span className="fx-act__name">{a.who}</span>
        {a.ours ? <span className="fx-act__ours">ours</span> : null}
      </span>
      <span className="fx-act__what">{a.what}</span>
      <span className="fx-act__when k-num" suppressHydrationWarning>
        {a.when}
        {a.also ? <span className="fx-act__also">{a.also}</span> : null}
      </span>
    </Link>
  );
}

/** Under the ring: how old the read is, and what the lights are. Each number on the page is said once. */
function Status({ p, nowS, stale, funnel }: { p: Pulse; nowS: number; stale: boolean; funnel: { listed: number; inDay: number; hireable: number } }) {
  const readS = Date.parse(p.readAt) / 1000;
  const live = !stale && nowS - readS < 120;
  return (
    <p className="fx-status k-num" suppressHydrationWarning>
      <span className={`fx-status__live${live ? "" : " fx-status__live--old"}`}>
        <span className={`k-dot ${stale ? "k-dot--warn" : live ? "k-dot--live" : "k-dot--ready"}`} aria-hidden="true" />
        {stale ? `Last read failed, showing the read of ${ago(readS, nowS)}` : live ? "Live" : `Read ${ago(readS, nowS)}`}
      </span>
      <span>
        Each light is one of the {funnel.listed} agents listed on BNB Chain for these jobs; the {funnel.inDay} bright ones answered our call in the last day.
        {/* The sweep is a replay of the last recorded round, not calls happening now: said here, as the other rings say it (detail review F2, 16 Dec). */}
        {p.round ? ` The sweep replays our ${utc(p.round.start)} UTC round of calls at its recorded pace.` : ""}
      </span>
    </p>
  );
}

/** D: the ring at full size, the page's words in its middle, and labels on what agents just did. */
function HeroFieldLive({ seed, names, receipt, children }: { seed: Pulse; names: Record<string, string>; receipt: Receipt | null; children: ReactNode }) {
  const { feed, p, nowS, reduce, looks, funnel } = useFront(seed);
  // The labels change when a look or an answer does, not every second: their ages are recomputed with the minute.
  const minute = Math.floor(nowS / 60);
  const acts = useMemo(() => actsOf(p, looks, names, receipt, minute * 60), [p, looks, names, receipt, minute]);
  const tags: FieldTag[] = useMemo(() => acts.map((a) => ({ id: a.id, fill: a.fill, node: <ActBody a={a} /> })), [acts]);
  const listed = acts.slice(0, 4);
  return (
    <section className="fx" aria-labelledby="fx-h">
      <div className="fx__stage">
        <div className="fx__words">{children}</div>
        <div className="fx__ring">
          <Field pulse={p} nowS={nowS} reduce={reduce} names={names} core={<Mark size={64} />} note={false} front tags={tags} marks={listed.map((a) => a.id)} />
        </div>
      </div>
      <Status p={p} nowS={nowS} stale={feed.stale} funnel={funnel} />
      {listed.length ? (
        <div className="fx-log">
          <h2 className="fx-log__h">What the ringed lights did lately</h2>
          <ul>
            {listed.map((a) => (
              <li key={a.id}>
                <ActBody a={a} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/** Our three at work, as a section of their own, lower on the page. */
function OursAtWorkLive({ seed, trails }: { seed: Pulse; trails: Trails }) {
  const { nowS, looks } = useFront(seed);
  return (
    <section className="fd-band fd-band--d">
      <Deck
        looks={looks}
        nowS={nowS}
        trails={trails}
        id="fx-deck"
        title="Three of ours, at work on a demo account"
        sub="We fund it with a few dollars, so you can watch them work with no one's money at risk. That is why the amounts are small."
      />
    </section>
  );
}

/*
 * What the pages import: each live part inside its own boundary, so a failure
 * in the browser sets that part aside and keeps the page's words, instead of
 * taking the whole front door to the error page.
 */
export function HeroDeck(props: Parameters<typeof HeroDeckLive>[0]) {
  const still = (
    <section className="fc" aria-labelledby="fc-h">
      <div className="fc__head">
        <div className="fc__words">{props.children}</div>
      </div>
    </section>
  );
  return (
    <LiveBoundary name="first screen" fallback={still}>
      <HeroDeckLive {...props} />
    </LiveBoundary>
  );
}

export function HeroRing(props: Parameters<typeof HeroRingLive>[0]) {
  const still = (
    <section className="fr" aria-labelledby="fr-h">
      <div className="fr__grid">
        <div className="fr__copy">{props.children}</div>
      </div>
    </section>
  );
  return (
    <LiveBoundary name="ring" fallback={still}>
      <HeroRingLive {...props} />
    </LiveBoundary>
  );
}

export function FunnelRing(props: Parameters<typeof FunnelRingLive>[0]) {
  return (
    <LiveBoundary name="funnel ring" fallback={null}>
      <FunnelRingLive {...props} />
    </LiveBoundary>
  );
}

export function HeroField(props: Parameters<typeof HeroFieldLive>[0]) {
  const still = (
    <section className="fx" aria-labelledby="fx-h">
      <div className="fx__stage">
        <div className="fx__words">{props.children}</div>
      </div>
    </section>
  );
  return (
    <LiveBoundary name="ring and its labels" fallback={still}>
      <HeroFieldLive {...props} />
    </LiveBoundary>
  );
}

export function OursAtWork(props: Parameters<typeof OursAtWorkLive>[0]) {
  return (
    <LiveBoundary name="three agents at work" fallback={null}>
      <OursAtWorkLive {...props} />
    </LiveBoundary>
  );
}
