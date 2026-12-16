import Link from "next/link";
import type { Metadata } from "next";
import { ArrowDownUp, ArrowRight, Check, HelpCircle, Layers, Search, SlidersHorizontal, X } from "lucide-react";
import { testnetListings } from "@/lib/testnet/sellers";
import { warm } from "@/lib/data/snapshots";
import AppShell from "@/components/v2/shell/AppShell";
import AgentCard from "@/components/k/AgentCard";
import Agent from "@/components/characters/Agent";
import Empty from "@/components/x/Empty";
import Ago from "@/components/x/Ago";
import Sheet from "@/components/k/Sheet";
import { CATEGORIES, CATEGORY_LABEL, type Category } from "@/lib/config";
import { listings, censusAge } from "@/lib/market/listing";
import { HOT_EVERY_MINUTES } from "@/lib/census/hot";
import { hireCounts } from "@/lib/market/hires";
import { card, type MarketCard } from "@/lib/market/market-api";
import {
  applyQuery,
  hrefFor,
  parseQuery,
  PRED,
  RECOMMENDED_RULE,
  SORTS,
  topProtocols,
  underPrice,
  withoutFilters,
  EMPTY,
  VIEWS,
  type Query,
  type View,
} from "@/lib/market/catalogue";
import { live } from "@/lib/data/live";
import { fixtureDir } from "@/lib/view/fixtures";
import { viewJobs, viewMarket } from "@/lib/view/market";
import { viewHome } from "@/lib/view/home";

export const revalidate = 300;
// Room for the census slice that runs after the response (see lib/census/refresh).
export const maxDuration = 60;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const q = parseQuery(sp);
  const cat = q.category ? `${CATEGORY_LABEL[q.category]} Agents` : "Agents";
  /*
    Every filter here is a link, so the combinations are endless, and crawlers
    walked them: on 19 Oct 475 of 500 sampled requests were /agents with a
    different mix of a dozen filters, each a full render, most of the site's
    Vercel bill. Only the marketplace and its four job pages are indexed; every
    other view says noindex and points at the job page it narrows.
  */
  const plain = Object.keys(sp).every((k) => k === "category");
  return {
    title: `${cat} | MANDATE`,
    description: "Find an autonomous agent on BNB Smart Chain that can do the job, with live checks, prices and response times.",
    alternates: { canonical: q.category ? `/agents?category=${q.category}` : "/agents" },
    ...(plain ? {} : { robots: { index: false, follow: false } }),
  };
}

/** Each job's founder, and the job in the words a person would use. */
const JOB: Record<Category, { seed: string; line: string }> = {
  rebalancing: { seed: "344119", line: "Keeps a PancakeSwap position in range, so it keeps earning." },
  "grid-trading": { seed: "344121", line: "Buys a little lower and sells a little higher, level by level." },
  "yield-optimisation": { seed: "344122", line: "Moves idle stablecoins to where the rate is, credited to you." },
  "health-factor": { seed: "344123", line: "Repays a little of your Venus loan before it can be liquidated." },
};

const VIEW_LINE: Record<View, string> = {
  ready: "Every one answered our call in the last day and has a price we can pay.",
  free: "Each one shows you a real answer before you pay anything.",
  checked: "Each one's answer matched our own reading of the chain, field by field.",
  all: "Every agent listed, under the four jobs and More jobs, including the ones that cannot be hired right now, with the reason.",
};

/**
 * The marketplace.
 *
 * Server-rendered on purpose. It was once a client component, and reading the
 * query string in the browser shipped HTML with no agents in it at all, so
 * anyone who looked before the JavaScript landed saw an empty shop. Every
 * control here is a link or a GET form: the filters live in the URL, the
 * server filters, and the list is in the first byte of HTML. Each agent is
 * shown with its face, its words, its price and when it last answered.
 */
export default async function AgentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // It shows the market's counts: never from the crawl committed with the build (lib/data/live).
  await Promise.all([live([], { market: true }), warm(["testnet-sellers"]).catch(() => undefined)]);
  // Other networks' agents are their own tokens, hired where they sell: this tab goes to the quest's list of them.
  // The same agents /testnet offers: other builders' only.
  const testnetReady = testnetListings().filter((a) => a.hireable && !a.ours && a.quote).length;
  const sp = await searchParams;
  const q = parseQuery(sp);
  const hc = await hireCounts();
  const all = listings(hc.byTokenId, hc.settled, hc.delivery);
  let census = censusAge();
  const { shown, intent, intentUsed } = applyQuery(all, q);

  // The cards: the public card shape, from the same listings the filters run on.
  // With design fixtures on (dev only) and no local market, a captured market stands in.
  let cards: MarketCard[] = shown.slice(0, q.n).map((l) => card(l));
  let total = shown.length;
  let listed = all.length;
  let byCat = (c: Category) => all.filter((l) => l.category === c).length;
  let readyIn = (c: Category) => all.filter((l) => l.category === c && PRED.hireable(l)).length;
  // Every door says "N ready of M", All jobs too: "838 listed" beside a list of 26 read as a contradiction (R1b rank 23).
  let readyAll = all.filter(PRED.hireable).length;
  // Work outside the four jobs, listed while it answers with a price (lib/market/listing).
  const byOther = all.filter((l) => !l.category).length;
  const readyOther = all.filter((l) => !l.category && PRED.hireable(l)).length;
  if (fixtureDir()) {
    const [m, jobs] = await Promise.all([viewMarket({ view: q.view, job: q.category ?? undefined, q: q.q || undefined, limit: q.n }), viewJobs()]);
    const h = await viewHome();
    census = { at: h.censusMinutes === null ? null : new Date(Date.now() - h.censusMinutes * 60000).toISOString(), minutes: h.censusMinutes, stale: false, hot: 0 };
    cards = m.agents;
    total = m.matched;
    listed = m.listed;
    byCat = (c: Category) => jobs.find((j) => j.job === c)?.listed ?? 0;
    readyIn = (c: Category) => jobs.find((j) => j.job === c)?.ready ?? 0;
    readyAll = jobs.reduce((n, j) => n + j.ready, 0);
  }

  // Every active filter as a pill that removes itself, like a shop's.
  const pills: { label: string; href: string }[] = [
    ...(q.q ? [{ label: `“${q.q}”`, href: hrefFor(q, { q: "", n: EMPTY.n }) }] : []),
    ...(q.live ? [{ label: "Answers as an agent", href: hrefFor(q, { live: false }) }] : []),
    ...(q.fresh ? [{ label: "Checked in the last day", href: hrefFor(q, { fresh: false }) }] : []),
    ...(q.unique ? [{ label: "One per product", href: hrefFor(q, { unique: false }) }] : []),
    ...(q.checked ? [{ label: "Passed MANDATE checks", href: hrefFor(q, { checked: false }) }] : []),
    ...(q.capable ? [{ label: "Capability checked", href: hrefFor(q, { capable: false }) }] : []),
    ...(q.assayed ? [{ label: "Passes most checks", href: hrefFor(q, { assayed: false }) }] : []),
    ...(q.reviewed ? [{ label: "Has reputation", href: hrefFor(q, { reviewed: false }) }] : []),
    ...(q.settled ? [{ label: "Delivered for outside buyers", href: hrefFor(q, { settled: false }) }] : []),
    ...(q.priced ? [{ label: "Has a price we can pay", href: hrefFor(q, { priced: false }) }] : []),
    ...(q.max !== null ? [{ label: `Under $${q.max.toFixed(2)}`, href: hrefFor(q, { max: null }) }] : []),
    ...(q.rail ? [{ label: q.rail === "x402" ? "Pay per answer" : q.rail === "escrow" ? "Escrowed job" : "A job with your capital", href: hrefFor(q, { rail: null }) }] : []),
    ...(q.proto ? [{ label: q.proto, href: hrefFor(q, { proto: null }) }] : []),
  ];

  // Counts come from the same predicates the list uses, so a filter can never
  // advertise results it does not have.
  const scope = q.category ? all.filter((l) => l.category === q.category) : all;
  const count = (pred: (l: (typeof all)[number]) => boolean) => scope.filter(pred).length;
  const tabCount: Record<View, number> = { ready: count(PRED.hireable), free: count(PRED.tryFree), checked: count(PRED.checked), all: scope.length };
  /*
    The Filters panel counts the cards in view (this tab, job and search), by
    the predicates its filters apply, so each number is the cards that filter
    keeps. It counted every listed agent whatever the tab, and three of its
    counts measured something other than what the cards say (13 Dec).
  */
  const inView = applyQuery(all, withoutFilters(q)).shown;
  const facet = (pred: (l: (typeof all)[number]) => boolean) => inView.filter(pred).length;
  const protocols = topProtocols(inView);
  // One question to every agent that answers this job free (/ask asks eight at most).
  const askN = (c: Category) => Math.min(8, all.filter((l) => l.category === c && PRED.askable(l)).length);

  const Toggle = ({ k, label, n }: { k: keyof Query; label: string; n: number }) => {
    const on = Boolean(q[k]);
    return (
      <Link rel="nofollow" prefetch={false} href={hrefFor(q, { [k]: !on, n: EMPTY.n })} className="mk-opt" aria-pressed={on} scroll={false}>
        <span className="mk-opt__box" aria-hidden="true">
          {on ? <Check size={12} strokeWidth={3} /> : null}
        </span>
        <span className="mk-opt__t">{label}</span>
        <span className="mk-opt__n k-num">{n}</span>
      </Link>
    );
  };

  const Radio = ({ on, href, label, n }: { on: boolean; href: string; label: string; n: number }) => (
    <Link rel="nofollow" prefetch={false} href={href} className="mk-opt mk-opt--radio" aria-pressed={on} scroll={false}>
      <span className="mk-opt__box" aria-hidden="true">
        {on ? <Check size={12} strokeWidth={3} /> : null}
      </span>
      <span className="mk-opt__t">{label}</span>
      <span className="mk-opt__n k-num">{n}</span>
    </Link>
  );

  const Filters = () => (
    <div className="mk-groups">
      <fieldset className="mk-group">
        <legend>Availability</legend>
        <Toggle k="live" label="Answers as an agent" n={facet(PRED.live)} />
        <Toggle k="fresh" label="Checked in the last day" n={facet(PRED.fresh)} />
        <Toggle k="unique" label="One per product" n={facet(PRED.unique)} />
      </fieldset>
      <fieldset className="mk-group">
        <legend>Trust</legend>
        <Toggle k="checked" label="Passed MANDATE checks" n={facet(PRED.checked)} />
        <Toggle k="capable" label="Capability checked" n={facet(PRED.capable)} />
        <Toggle k="assayed" label="Passes most checks" n={facet(PRED.assayed)} />
        <Toggle k="reviewed" label="Has reputation" n={facet(PRED.reviewed)} />
        <Toggle k="settled" label="Delivered for outside buyers" n={facet(PRED.settled)} />
      </fieldset>
      <fieldset className="mk-group">
        <legend>Price</legend>
        <Toggle k="priced" label="Has a price we can pay" n={facet(PRED.payable)} />
        {[0.05, 0.1].map((m) => (
          <Radio key={m} on={q.max === m} href={hrefFor(q, { max: q.max === m ? null : m, n: EMPTY.n })} label={`Under $${m.toFixed(2)}`} n={facet((l) => underPrice(l, m))} />
        ))}
      </fieldset>
      <fieldset className="mk-group">
        <legend>How you pay</legend>
        <Radio on={q.rail === "x402"} href={hrefFor(q, { rail: q.rail === "x402" ? null : "x402", n: EMPTY.n })} label="Per answer (x402)" n={facet(PRED.x402)} />
        <Radio on={q.rail === "escrow"} href={hrefFor(q, { rail: q.rail === "escrow" ? null : "escrow", n: EMPTY.n })} label="Escrowed job (ERC-8183)" n={facet(PRED.escrowed)} />
        {/* A job with capital here (/jobs): offered only while the market settles them, so shown only when one is. */}
        {facet(PRED.job) || q.rail === "job" ? (
          <Radio on={q.rail === "job"} href={hrefFor(q, { rail: q.rail === "job" ? null : "job", n: EMPTY.n })} label="A job with your capital" n={facet(PRED.job)} />
        ) : null}
      </fieldset>
      {protocols.length ? (
        <fieldset className="mk-group">
          <legend>Protocol</legend>
          {protocols.map((p) => {
            const on = q.proto?.toLowerCase() === p.name.toLowerCase();
            return <Radio key={p.name} on={on} href={hrefFor(q, { proto: on ? null : p.name, n: EMPTY.n })} label={p.name} n={p.count} />;
          })}
          <p className="k-small">Protocols an agent declares. Whether it actually touched them is the Capability check.</p>
        </fieldset>
      ) : null}
    </div>
  );

  const sortLabel = SORTS.find((s) => s.id === q.sort)?.label ?? "Recommended";
  const cat = q.category;
  const asked = typeof sp.asked === "string" ? sp.asked.trim().slice(0, 120) : "";

  return (
    <AppShell>
      <header className={`mk-head${cat ? " mk-head--job" : ""}`} data-job={cat ?? undefined}>
        <div className="k-wrap mk-head__in">
          <div className="mk-head__copy">
            {cat ? (
              <nav className="k-crumbs" aria-label="Breadcrumb">
                <Link href="/agents">Agents</Link>
                <span aria-current="page">{CATEGORY_LABEL[cat]}</span>
              </nav>
            ) : null}
            {/* The words the home box was given, shown back: the page answers them (app/go). */}
            {cat && asked ? <p className="mk-asked k-rise">Agents for “{asked}”</p> : null}
            <h1 className="k-display k-rise" style={{ ["--i" as string]: 0 }}>
              {cat ? CATEGORY_LABEL[cat] : q.other ? "More jobs" : "Hire an agent"}
            </h1>
            <p className="k-lede k-rise" style={{ ["--i" as string]: 1 }}>
              {cat ? JOB[cat].line : q.other ? "Agents doing work outside the four jobs: security checks, research, evidence. Listed while they answer our call with a price." : "Four jobs on BNB Chain, and more. Pick one, or tell us what you need done."}
            </p>
          </div>
          {/*
            The first card sat at y=684 under a head of five rows and a 190 px
            drawing (13 Dec). The head is now the title and one line, with the
            search beside them; the free question and the census line sit with
            the count, right above the cards.
          */}
          <form className="k-field mk-search k-rise" style={{ ["--i" as string]: 2 }} action="/agents" method="get" role="search">
            <Search size={18} aria-hidden="true" />
            <label htmlFor="agents-q" className="k-sr">
              Search agents
            </label>
            <input id="agents-q" name="q" defaultValue={q.q} placeholder="A job, a protocol or a name" autoComplete="off" />
            {cat ? <input type="hidden" name="category" value={cat} /> : null}
            {q.sort !== "recommended" ? <input type="hidden" name="sort" value={q.sort} /> : null}
            <button type="submit" className="k-btn">
              Search
            </button>
          </form>
        </div>

        {/* The four jobs as doors; the one you are in stays lit. */}
        <nav className="k-wrap mk-doors" aria-label="Jobs">
          <Link href={hrefFor(q, { category: null, other: false, n: EMPTY.n })} className="mk-door mk-door--all" aria-current={!cat && !q.other ? "page" : undefined} scroll={false}>
            <span className="mk-door__faces" aria-hidden="true">
              {CATEGORIES.map((c) => (
                <Agent key={c} job={c} seed={JOB[c].seed} house size={26} state="ready" slot={`all${c}`} />
              ))}
            </span>
            <span className="mk-door__t">All jobs</span>
            <span className="mk-door__n k-num">
              {readyAll} ready of {listed.toLocaleString("en-US")}
            </span>
          </Link>
          {CATEGORIES.map((c) => (
            <Link key={c} href={hrefFor(q, { category: cat === c ? null : c, other: false, n: EMPTY.n })} className="mk-door" data-job={c} aria-current={cat === c ? "page" : undefined} scroll={false}>
              <Agent job={c} seed={JOB[c].seed} house size={44} state={cat === c ? "awake" : "ready"} slot={`door${c}`} />
              <span className="mk-door__t">{CATEGORY_LABEL[c]}</span>
              <span className="mk-door__n k-num">
                {readyIn(c)} ready of {byCat(c)}
              </span>
            </Link>
          ))}
          {byOther ? (
            <Link href={hrefFor(q, { category: null, other: !q.other, n: EMPTY.n })} className="mk-door mk-door--other" aria-current={q.other ? "page" : undefined} scroll={false}>
              <span className="mk-door__icon" aria-hidden="true">
                <Layers size={22} />
              </span>
              <span className="mk-door__t">More jobs</span>
              <span className="mk-door__n k-num">
                {readyOther} ready of {byOther}
              </span>
            </Link>
          ) : null}
        </nav>
      </header>

      <div className="k-wrap mk-body">
        <div className="mk-controls">
          <div className="mk-bar">
            <nav className="k-tabs" aria-label="Which agents">
              {VIEWS.map((v) => (
                <Link key={v.id} rel="nofollow" prefetch={false} href={hrefFor(q, { view: v.id, n: EMPTY.n })} className="k-tab" aria-current={q.view === v.id ? "page" : undefined} scroll={false}>
                  {v.id === "ready" ? (
                    <>
                      Ready<span className="k-tab__long"> to hire</span>
                    </>
                  ) : (
                    v.short
                  )}
                  <span className="k-tab__n">{(fixtureDir() ? (v.id === q.view ? total : "") : tabCount[v.id]).toLocaleString("en-US")}</span>
                </Link>
              ))}
            </nav>
            <div className="mk-bar__ctl">
              <Sheet
                label="Filters"
                className="mk-pop mk-pop--sheet"
                panelClassName="mk-pop__panel mk-filters"
                summaryClassName="k-btn k-btn--sm"
                summary={
                  <>
                    <SlidersHorizontal size={16} aria-hidden="true" /> Filters{pills.length ? ` (${pills.length})` : ""}
                  </>
                }
              >
                <Filters />
              </Sheet>
              <details className="mk-pop">
                <summary className="k-btn k-btn--sm">
                  <ArrowDownUp size={16} aria-hidden="true" /> {sortLabel}
                </summary>
                <div className="mk-pop__panel mk-sorts">
                  {SORTS.map((s) => (
                    <Link rel="nofollow" prefetch={false} key={s.id} href={hrefFor(q, { sort: s.id })} aria-current={q.sort === s.id ? "page" : undefined} scroll={false} className="mk-sort">
                      <span className="mk-sort__t">{s.label}</span>
                      <span className="mk-sort__d">{s.how}</span>
                      {q.sort === s.id ? <Check size={14} aria-hidden="true" className="mk-sort__on" /> : null}
                    </Link>
                  ))}
                </div>
              </details>
              <details className="mk-pop mk-why">
                <summary className="k-btn k-btn--sm k-btn--ghost" aria-label="Why this order?">
                  <HelpCircle size={16} aria-hidden="true" />
                  <span className="mk-why__t">Why this order?</span>
                </summary>
                <p className="mk-pop__panel mk-why__p">{q.sort === "recommended" ? RECOMMENDED_RULE : SORTS.find((x) => x.id === q.sort)?.how}</p>
              </details>
            </div>
          </div>
        </div>

        <div className="mk-summary">
          <p className="mk-summary__n">
            <strong className="k-num">{total.toLocaleString("en-US")}</strong> {total === 1 ? "agent" : "agents"}
            {q.view === "ready" ? " you can hire now" : q.view === "free" ? " you can try before paying" : q.view === "checked" ? " whose answers matched the chain" : ""}
          </p>
          <p className="k-small">{VIEW_LINE[q.view]}</p>
          {!cat || askN(cat) > 1 ? (
            <Link href={cat ? `/ask/${cat}` : "/ask"} className="k-btn k-btn--sm mk-summary__ask" title="One question, every answer side by side">
              {cat ? `Ask all ${askN(cat)} at once, free` : "Ask every agent at once, free"}
              <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
            </Link>
          ) : null}
          <p className="k-src mk-summary__src">
            <span className={`k-dot ${census.stale ? "" : census.minutes !== null && census.minutes <= 15 ? "k-dot--live" : "k-dot--ready"}`} aria-hidden="true" />
            {census.at ? (
              <Ago iso={census.at} prefix={census.hot ? `The ${census.hot} agents that answered in the last day are called about every ${HOT_EVERY_MINUTES} min, the rest in turn. Last call` : "Last call to an agent"} />
            ) : (
              "Our census has not run on this server yet"
            )}
            {testnetReady ? (
              <Link className="mk-summary__test" href="/testnet">{testnetReady} more to try with test money</Link>
            ) : null}
          </p>
        </div>

        {pills.length ? (
          <ul className="mk-pills" aria-label="Active filters">
            {pills.map((p) => (
              <li key={p.label}>
                <Link rel="nofollow" prefetch={false} href={p.href} className="k-chip k-chip--on" scroll={false} aria-label={`Remove ${p.label}`}>
                  {p.label}
                  <X size={13} aria-hidden="true" />
                </Link>
              </li>
            ))}
            <li>
              <Link rel="nofollow" prefetch={false} href={hrefFor(EMPTY, { category: q.category, sort: q.sort, view: q.view })} className="k-btn k-btn--sm k-btn--ghost" scroll={false}>
                Clear all
              </Link>
            </li>
          </ul>
        ) : null}

        {intent && q.q ? (
          <p className="k-note mk-intent">
            <span>
              {intentUsed ? (
                <>
                  Showing <strong>{CATEGORY_LABEL[intent.category]}</strong> agents for “{q.q}”, because it mentions {intent.because.slice(0, 2).join(" and ")}.{" "}
                </>
              ) : null}
              <Link className="k-link" href={hrefFor(q, { category: intent.category, q: "" })}>
                Browse all {CATEGORY_LABEL[intent.category]} agents
              </Link>
            </span>
          </p>
        ) : null}

        {cat === "rebalancing" ? (
          <p className="k-small mk-aside">
            Where PancakeSwap V3 liquidity is thinnest against the demand crossing it, measured from the chain:{" "}
            <Link className="k-link" href="/pool-gaps">
              Pool gaps
            </Link>
            .
          </p>
        ) : null}

        {cards.length ? (
          <>
            <ul className="mk-grid">
              {cards.map((a, i) => (
                <li key={a.tokenId} className="k-rise" style={{ ["--i" as string]: Math.min(i, 12) }}>
                  <AgentCard a={a} />
                </li>
              ))}
            </ul>
            {total > cards.length ? (
              <div className="mk-more">
                <Link rel="nofollow" prefetch={false} href={hrefFor(q, { n: q.n + 24 })} className="k-btn" scroll={false}>
                  Show {Math.min(24, total - cards.length)} more
                </Link>
                <span className="k-small">
                  Showing {cards.length} of {total}
                </span>
              </div>
            ) : null}
          </>
        ) : (
          <Empty
            title={q.q && !pills.some((p) => p.label !== `“${q.q}”`) ? `No agent's name or words match “${q.q}”.` : "No agents match these filters."}
            job={cat ?? "rebalancing"}
            action={
              <Link href={hrefFor({ ...EMPTY, view: "ready" }, {})} className="k-btn k-btn--primary">
                Clear filters
              </Link>
            }
          >
            <ul className="mk-tries">
              {q.view !== "all" ? (
                <li>
                  <Link rel="nofollow" prefetch={false} className="k-link" href={hrefFor(q, { view: "all", n: EMPTY.n })} scroll={false}>
                    Look at all agents
                  </Link>
                  , including those that cannot be hired right now.
                </li>
              ) : null}
              {q.checked || q.capable || q.assayed || q.settled ? <li>Remove a Trust filter: most agents have not been fully checked yet.</li> : null}
              {q.max !== null ? <li>Raise or remove the price limit.</li> : null}
              {q.category ? <li>Show all jobs.</li> : null}
              {q.q ? <li>Search for a job rather than a name, such as “protect a loan”, or start from a job:</li> : null}
            </ul>
            {q.q ? (
              <ul className="mk-tries mk-tries--jobs" aria-label="The four jobs">
                {CATEGORIES.map((c) => (
                  <li key={c}>
                    <Link className="k-chip" href={hrefFor({ ...EMPTY, view: "ready" }, { category: c })}>
                      <Agent job={c} seed={JOB[c].seed} house size={26} state="ready" slot={`empty${c}`} />
                      {CATEGORY_LABEL[c]}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </Empty>
        )}
      </div>
    </AppShell>
  );
}
