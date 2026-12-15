import Link from "next/link";
import type { Metadata } from "next";
import { formatUnits } from "viem";
import { ArrowRight, Check, Play, Search } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import Agent from "@/components/characters/Agent";
import { anchors } from "@/components/characters/engine";
import InView from "@/components/k/InView";
import AgentCard from "@/components/k/AgentCard";
import { CATEGORY_LABEL, type Category } from "@/lib/config";
import { LEASH_POLICIES, LIMITS } from "@/lib/leash/policy";
import { viewHome } from "@/lib/view/home";
import { viewAgent, viewJobs, viewMarket } from "@/lib/view/market";
import { pauseForSlug } from "@/lib/market/paused";
import { withTimeout } from "@/lib/cache";
import { warm } from "@/lib/data/snapshots";
import { testnetListings } from "@/lib/testnet/sellers";
import { viewGraveCounts } from "@/lib/view/trust";
import { recentLeashes } from "@/lib/leash/store";
import { isTeam } from "@/lib/team";
import { answeredAgo, poseOf } from "@/lib/view/state";
import { houseActivity, type HouseRun } from "@/lib/house/runs";
import HeroStage, { type HeroAct } from "@/components/home/HeroStage";
import HomeDesk from "@/components/home/HomeDesk";
import { usdText } from "@/lib/view/agent";
import { WAYS } from "@/lib/hire/ways";

export const metadata: Metadata = {
  title: "MANDATE | BNB Smart Chain Agent Marketplace",
  description: "Find an agent on BNB Chain and put it to work: agents that rebalance liquidity, trade a grid, earn on idle cash and protect loans, called before they are listed and tried free before you pay.",
};

export const revalidate = 300;
export const maxDuration = 60;

/** Mandate's own four, the founders of each job's family. */
const FOUNDERS: { id: string; job: Category; name: string; verb: string }[] = [
  { id: "344119", job: "rebalancing", name: "Range-1", verb: "keeps a position in range" },
  { id: "344121", job: "grid-trading", name: "Grid-1", verb: "buys low, sells high" },
  { id: "344122", job: "yield-optimisation", name: "Yield-1", verb: "moves idle cash to a better rate" },
  { id: "344123", job: "health-factor", name: "Guard-1", verb: "acts before liquidation" },
];

/** Each job in the words a person would use, and the question that routes to it. */
const JOB_COPY: Record<Category, { want: string; line: string; ask: string }> = {
  rebalancing: { want: "Rebalance my PancakeSwap LP", line: "Your PancakeSwap position drifts out of range and stops earning. An agent moves it back.", ask: "Keep my LP in range" },
  "grid-trading": { want: "Run a grid strategy", line: "Buy a little lower, sell a little higher, level by level, inside a band you choose.", ask: "Grid trade BNB" },
  "yield-optimisation": { want: "Optimise my stablecoin yield", line: "Idle USDT earns nothing. An agent supplies it where the rate is, credited to your wallet.", ask: "Find better stablecoin yield" },
  "health-factor": { want: "Protect my lending position", line: "Before your loan can be liquidated, an agent repays a little of it from your own wallet.", ask: "Protect my Venus loan" },
};

/** "a minute later", "12 minutes later", "3 hours later": never "1 minutes later" (R1b rank 40). */
function minutesLater(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m === 1) return "a minute later";
  if (m < 120) return `${m} minutes later`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} hours later` : `${Math.round(h / 24)} days later`;
}

// A founder whose work is paused says so on the stage, in place of when it last answered.
// "Paused by us", with the why on its page: "lost to holding" was the first thing nine of nine reviewers read on the home page (R1b rank 9).
const PAUSE: Record<string, string | undefined> = { "344121": pauseForSlug("grid-1") ? "paused by us" : undefined };
const short = (tx: string) => `${tx.slice(0, 6)}…${tx.slice(-4)}`;
const since = (iso: string | null) => {
  if (!iso) return null;
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

/**
 * The front door: paste a wallet and see what needs doing. Beside it, the
 * agents themselves are on the stage: Mandate's four, each posed by what the
 * chain and our last call show, and the latest buyer's hire holding one on the
 * green leash. Below: the four jobs, the agents ready now, how a hire works
 * with its own transactions, the leash, and what failed.
 */
export default async function Home() {
  const [home, market, jobs, graves, founders, leashes, activity] = await Promise.all([
    viewHome(),
    viewMarket({ view: "ready", limit: 50 }),
    viewJobs(),
    viewGraveCounts(),
    // Each founder as the marketplace last read it. They used to be looked up in the first fifty ready agents, so one further down was drawn "not answering" while it answered.
    Promise.all(FOUNDERS.map((f) => withTimeout(viewAgent(f.id).catch(() => null), 4_000))),
    withTimeout(recentLeashes(20).catch(() => null), 4_000),
    // The hero's stage is drawn from this read: given the market reading's patience, so a slow database does not fall back to the old cast (13 Dec).
    withTimeout(houseActivity().catch(() => null), 12_000),
  ]);
  /*
    The receipt a leash is worth: a wallet we do not operate gave an agent a
    leash, the agent acted through it, and the owner took it back. The latest
    one that did all three is shown with its transactions; ours never are.
  */
  const outsideLeashes = (leashes ?? []).filter((l) => !isTeam(l.wallet) && !(l.owner && isTeam(l.owner)) && l.firstActTx && l.revokeTx);
  // The section pitches Guard-1, so its proof is Guard-1's where one exists; another agent's is said as that agent's (13 Dec).
  const receipt = outsideLeashes.find((l) => l.slug === "guard-1") ?? outsideLeashes[0] ?? null;
  await withTimeout(warm(["testnet-sellers"]).catch(() => undefined), 4_000);
  // Agents a visitor can hire free on BNB's testnet, in test $U: counted apart, never added to mainnet's figure.
  const testnetReady = testnetListings().filter((a) => a.hireable).length;
  const ready = market.agents;
  const byReady = [...jobs].sort((a, b) => b.ready - a.ready);
  const byId = new Map(FOUNDERS.map((f, i) => [f.id, founders[i] ?? ready.find((a) => a.tokenId === f.id)] as const));
  const hireable = home.stages.find((s) => s.key === "hireable")?.n ?? market.ready;
  /*
    The hero shows a hire only while it is news: under 48 hours old. An older
    one read as a dead market ("Latest hire, 11 days ago" under a pulsing live
    dot, 13 Dec), so it moves to the record and the hero shows what our
    agents last did instead, from their own run records. A dot pulses only
    for something under 15 minutes old.
  */
  const ageMin = (iso: string | null | undefined) => (iso ? (Date.now() - Date.parse(iso)) / 60_000 : Infinity);
  const latestHire = home.receipt;
  const r = latestHire && ageMin(latestHire.at) < 48 * 60 ? latestHire : null;
  const SLUG_ID: Record<string, string> = { "range-1": "344119", "grid-1": "344121", "yield-1": "344122", "guard-1": "344123" };
  const beats = Object.entries(activity ?? {})
    .map(([slug, a]) => ({ slug, id: SLUG_ID[slug], run: a.last as HouseRun | null }))
    .filter((b): b is { slug: string; id: string; run: HouseRun } => Boolean(b.id && b.run && b.run.mode === "live" && b.run.outcome !== "skipped"))
    .sort((a, b) => Date.parse(b.run.at) - Date.parse(a.run.at))
    .slice(0, 3);
  /*
    The stage, when no hire is news: our agents one at a time, each replaying
    its last real action from its own record, dated. Grid-1 is paused by us and
    is not put on the stage. The judges of 13 Dec all asked for one staged scene
    in place of a log card over a loose cluster of characters.
  */
  const STAGE_ORDER = ["guard-1", "range-1", "yield-1"] as const;
  const acts: HeroAct[] = STAGE_ORDER.flatMap((slug) => {
    const run = activity?.[slug]?.action ?? null;
    const f = FOUNDERS.find((x) => x.id === SLUG_ID[slug]);
    return run && f ? [{ slug, id: f.id, name: f.name, job: f.job, run }] : [];
  }).sort((x, y) => Date.parse(y.run.at) - Date.parse(x.run.at));
  // Someone is on a leash only while a hire is news; otherwise every founder stands in its own pose.
  const hiredId = r?.tokenId ?? null;

  // The stage, in a 640 x 560 box: founders on a lit floor, the latest hire holding one on the leash.
  const SPOTS: Record<string, { x: number; y: number; size: number; z: number }> = {
    // Grid-1 stands clear of Range-1: closer, Range-1 hid the end of its caption (9 Dec).
    "344121": { x: 6, y: 228, size: 168, z: 1 },
    "344122": { x: 422, y: 176, size: 150, z: 1 },
    "344119": { x: 204, y: 286, size: 226, z: 3 },
    "344123": { x: 446, y: 330, size: 172, z: 2 },
  };
  const hired = (hiredId && SPOTS[hiredId]) || SPOTS["344119"]!;
  const hiredJob = FOUNDERS.find((f) => f.id === hiredId)?.job ?? "rebalancing";
  const ring = anchors({ job: hiredJob, seed: hiredId ?? "344119", state: "leashed", house: true, size: hired.size }).ring as [number, number];
  const collar = { x: hired.x + ((ring[0] - 8) / 104) * hired.size, y: hired.y + ((ring[1] - 10) / 104) * hired.size };
  const leashFrom = { x: 236, y: 178 };
  const leash = `M ${leashFrom.x} ${leashFrom.y} C ${leashFrom.x + 70} ${leashFrom.y + 170}, ${collar.x + 190} ${collar.y + 30}, ${collar.x} ${collar.y}`;

  const featured = ready.slice(0, 8);

  return (
    <AppShell>
      {/* ---------------------------------------------------------------- the front door */}
      <section className="h-hero" aria-labelledby="h-hero">
        <div className="h-hero__pool" aria-hidden="true" />
        <div className="k-wrap k-wrap--wide h-hero__grid">
          <div className="h-hero__copy">
            {/*
              The count in the pill, its age beside it in small type: inside the pill, the age wrapped to a
              second line at 1440 with its divider leading it (13 Dec). The testnet count is plain text: the
              list it linked to (/quest#testnet) went with the campaign, and no other page lists them.
            */}
            <div className="h-live k-rise" style={{ ["--i" as string]: 0 }}>
              <p className="h-live__pill">
                <span className={`k-dot ${home.censusMinutes !== null && home.censusMinutes <= 15 ? "k-dot--live" : "k-dot--ready"}`} aria-hidden="true" />
                {/* With the testnet count beside it, "on mainnet" goes without saying, and the line fits at 1440 beside its age. */}
                <span>
                  <strong className="k-num">{hireable}</strong> agents ready to hire{testnetReady ? `, ${testnetReady} more free on testnet` : " on mainnet"}
                </span>
              </p>
              {home.censusMinutes !== null ? <span className="h-live__age k-src">checked {home.censusMinutes < 60 ? `${Math.max(1, home.censusMinutes)} min` : `${Math.round(home.censusMinutes / 60)} h`} ago</span> : null}
            </div>
            {/* Someone who has been here: their desk, one press away (plan 4.1). Nothing for a first visit. */}
            <HomeDesk />
            {/* On a phone the stage falls below the fold, so our four stand here, small, in the poses their last calls show (13 Dec). */}
            <ul className="h-cast" aria-label="Our four agents">
              {FOUNDERS.map((f) => {
                const a = byId.get(f.id);
                return (
                  <li key={f.id}>
                    <Link href={`/agents/${f.id}`} className="h-cast__a" data-job={f.job}>
                      <Agent job={f.job} seed={f.id} house size={52} state={a ? poseOf(a) : "dozing"} slot="cast" />
                      <span>{f.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {/* The brief's front door (docs/frontendprompt.md 8): what the place is, then one box for what you need. */}
            <h1 className="k-mega h-hero__h k-rise" id="h-hero" style={{ ["--i" as string]: 1 }}>
              Find an agent.
              <br />
              Put it to work.
            </h1>
            <p className="k-lede h-hero__lede k-rise" style={{ ["--i" as string]: 2 }}>
              Agents on BNB Chain that rebalance, trade, earn and protect. We call every one before we list it as ready, and most can be tried free.
            </p>

            <form className="h-ask k-rise" style={{ ["--i" as string]: 3 }} action="/go" method="get" role="search">
              <label htmlFor="home-q" className="h-ask__q">
                What do you want an agent to do?
              </label>
              <div className="k-field h-ask__field">
                <Search size={20} aria-hidden="true" />
                <input id="home-q" name="q" placeholder="Protect my Venus loan, or paste a wallet" autoComplete="off" spellCheck={false} />
                <button type="submit" className="k-btn k-btn--primary">
                  Find agents <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
                </button>
              </div>
              <ul className="h-ask__jobs" aria-label="Or start from a job">
                {byReady.map((j) => {
                  const f = FOUNDERS.find((x) => x.job === j.job)!;
                  return (
                    <li key={j.job}>
                      <Link href={`/agents?q=${encodeURIComponent(JOB_COPY[j.job].ask)}`} className="h-job-chip" data-job={j.job}>
                        <Agent job={j.job} seed={f.id} house size={30} state="ready" slot="chip" />
                        <span>{JOB_COPY[j.job].want}</span>
                        <span className="h-job-chip__n k-num" aria-label={`${j.ready} ready to hire`}>
                          {j.ready} ready
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </form>
            <Link className="h-hero__guide k-rise" style={{ ["--i" as string]: 5 }} href="/guide">
              <span className="h-hero__play" aria-hidden="true">
                <Play size={13} />
              </span>
              Watch the guide <span className="k-num h-hero__len">0:55</span>
            </Link>
          </div>

          {/* The stage */}
          {!r && acts.length ? (
            <div className="h-stage h-stage--scene">
              <HeroStage acts={acts} priceRun={activity?.["range-1"]?.last ?? null} />
            </div>
          ) : (
          <div className="h-stage" aria-label="Mandate's four agents, and the latest hire">
            <div className="h-stage__box">
              {/*
                The card first, in flow, and the cast under it: laid over the cast, it covered Grid-1 and
                Range-1's antenna (13 Dec). The cast's empty top band slides under the card (home.css), so
                the stage is no taller than it needs to be and the leash still leaves from the card's edge.
              */}
              {r ? (
                <article className="h-receipt k-panel k-panel--float" aria-label="The latest hire">
                  <p className="h-receipt__k">
                    <span className={`k-dot ${ageMin(r.at) <= 15 ? "k-dot--live" : "k-dot--ready"}`} aria-hidden="true" /> Latest hire, {since(r.at) ?? "recently"}
                  </p>
                  <p className="h-receipt__who">
                    <Link href={`/agents/${r.tokenId}`}>{r.agent}</Link>
                    <span className="h-receipt__price k-num">{/^\d+$/.test(String(r.budget)) ? usdText(Number(formatUnits(BigInt(r.budget), 18))) : r.budget}</span>
                  </p>
                  <ol className="h-receipt__steps">
                    {r.steps.map((s, i) => (
                      <li key={s.tx} style={{ ["--i" as string]: i }}>
                        <span className="h-receipt__tick" aria-hidden="true">
                          <Check size={12} strokeWidth={3} />
                        </span>
                        <span>{s.label}</span>
                        <a className="k-mono h-receipt__tx" href={`https://bscscan.com/tx/${s.tx}`} target="_blank" rel="noreferrer" aria-label={`${s.label} transaction on BscScan`}>
                          {short(s.tx)}
                        </a>
                      </li>
                    ))}
                  </ol>
                  <p className="h-receipt__note">
                    {r.deliveredInSeconds !== null ? `Delivered ${r.deliveredInSeconds} s after payment. ` : ""}
                    {r.team ? "Paid from one of our own wallets: a real mainnet hire, not counted as a customer." : "Paid by a buyer from their own wallet."}{" "}
                    <Link className="k-link" href={`/hires/${r.jobId}`}>
                      See this hire
                    </Link>
                  </p>
                </article>
              ) : beats.length ? (
                <article className="h-receipt h-beat k-panel k-panel--float" aria-label="What our agents last did">
                  <p className="h-receipt__k">
                    <span className={`k-dot ${ageMin(beats[0]!.run.at) <= 15 ? "k-dot--live" : "k-dot--ready"}`} aria-hidden="true" /> Our agents, last at work
                  </p>
                  <ol className="h-beat__runs">
                    {beats.map((b) => {
                      const f = FOUNDERS.find((x) => x.id === b.id)!;
                      const tx = b.run.txs[0]?.tx ?? null;
                      return (
                        <li key={b.slug}>
                          <span className="h-beat__who">
                            <Link href={`/agents/${b.id}`}>{f.name}</Link>
                            <span className="h-beat__at">{since(b.run.at)}</span>
                          </span>
                          <span className="h-beat__what">{b.run.reason}</span>
                          {tx ? (
                            <a className="k-mono h-receipt__tx" href={`https://bscscan.com/tx/${tx}`} target="_blank" rel="noreferrer" aria-label={`${f.name}'s transaction on BscScan`}>
                              {short(tx)}
                            </a>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                  <p className="h-receipt__note">
                    On our demo account, from their own run records.{" "}
                    {latestHire ? (
                      <Link className="k-link" href={`/hires/${latestHire.jobId}`}>
                        Latest hire: {since(latestHire.at)}
                      </Link>
                    ) : null}
                  </p>
                </article>
              ) : null}
              <div className="h-stage__cast">
              <div className="h-stage__floor" aria-hidden="true" />
              {hiredId ? (
                <svg className="h-stage__leash" viewBox="0 0 640 560" aria-hidden="true" focusable="false">
                  <path className="h-stage__case" d={leash} pathLength={1} />
                  <path d={leash} pathLength={1} />
                  <circle cx={collar.x} cy={collar.y} r="4.5" />
                </svg>
              ) : null}
              {FOUNDERS.map((f, i) => {
                const s = SPOTS[f.id];
                const a = byId.get(f.id);
                const state = f.id === hiredId ? "leashed" : a ? poseOf(a) : "dozing";
                return (
                  <figure key={f.id} className="h-founder" data-job={f.job} style={{ left: `${(s.x / 640) * 100}%`, top: `${(s.y / 560) * 100}%`, width: `${(s.size / 640) * 100}%`, zIndex: s.z, ["--i" as string]: i }}>
                    <Link href={`/agents/${f.id}`} className="h-founder__link" aria-label={`${f.name}, ${CATEGORY_LABEL[f.job]}`}>
                      <Agent job={f.job} seed={f.id} house size={s.size} state={state} slot="stage" omit={f.id === hiredId ? ["leash"] : undefined} />
                    </Link>
                    <figcaption className="h-founder__tag">
                      <span className="h-founder__name">{f.name}</span>
                      <span className="h-founder__state">
                        <span className={`k-dot ${a && poseOf(a) === "awake" ? "k-dot--live" : a?.hireable ? "k-dot--ready" : ""}`} aria-hidden="true" />
                        {f.id === hiredId ? "on a buyer's leash" : PAUSE[f.id] ? PAUSE[f.id] : (answeredAgo(a?.answeredMinutesAgo) ?? "not answering")}
                      </span>
                    </figcaption>
                  </figure>
                );
              })}
              </div>
            </div>
          </div>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------------- the four jobs */}
      <section className="k-section k-section--tight" aria-labelledby="h-jobs">
        <div className="k-wrap">
          <div className="h-head h-head--row">
            <h2 className="k-h2" id="h-jobs">
              Four jobs, done by agents.
            </h2>
            <Link href="/agents" className="k-btn k-btn--ghost">
              All {market.ready} ready <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
            </Link>
          </div>
          <ul className="h-jobs">
            {byReady.map((j) => {
              const f = FOUNDERS.find((x) => x.job === j.job)!;
              return (
                <li key={j.job}>
                  <Link href={`/agents?category=${j.job}`} className="h-jobtile" data-job={j.job}>
                    <span className="h-jobtile__art" aria-hidden="true">
                      <span className="h-jobtile__rest">
                        <Agent job={j.job} seed={f.id} house size={150} state="ready" slot="tile" />
                      </span>
                      <span className="h-jobtile__work">
                        <Agent job={j.job} seed={f.id} house size={150} state="working" slot="tilew" />
                      </span>
                    </span>
                    <span className="h-jobtile__body">
                      <span className="h-jobtile__t">{j.label}</span>
                      <span className="h-jobtile__d">{JOB_COPY[j.job].line}</span>
                      <span className="h-jobtile__f">
                        <span className="k-num">
                          <strong>{j.ready}</strong> of {j.listed} ready
                        </span>
                        {j.fromUsd !== null && j.fromUsd !== undefined ? <span className="k-num">from {usdText(j.fromUsd)}</span> : j.from ? <span className="k-num">from {j.from}</span> : null}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ---------------------------------------------------------------- ready now */}
      <section className="k-section k-section--tight" aria-labelledby="h-ready">
        <div className="k-wrap">
          <div className="h-head h-head--row">
            <div className="k-stack" style={{ ["--gap" as string]: "10px" }}>
              <h2 className="k-h2" id="h-ready">
                Ready to work.
              </h2>
              <p className="k-body">Each one answered our call in the last day and has a price we can pay. Its face is its own; its pose is what our last call found.</p>
            </div>
            <Link href="/agents" className="k-btn">
              Browse all {market.ready} <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
            </Link>
          </div>
          <ul className="h-cards">
            {featured.map((a, i) => (
              <li key={a.tokenId}>
                <AgentCard a={a} i={i} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------------------------------------------------------------- how a hire works */}
      <section className="k-section h-how" aria-labelledby="h-how">
        <div className="k-wrap">
          <div className="h-head">
            <h2 className="k-h2" id="h-how">
              Your money waits in escrow,
              <br /> not with the agent, and not with us.
            </h2>
            <p className="k-body">An escrowed hire runs on BNB Chain&apos;s own contract (ERC-8183). If the agent delivers nothing by its deadline, the money comes back to you.</p>
          </div>
          <InView as="ol" className="h-flow">
            {[
              { t: "It prices your exact task", d: "Signed by the agent's own wallet, valid for 15 minutes. Free, before any wallet opens.", tx: null },
              { t: "You fund the job", d: `Exactly that price goes into escrow: ${WAYS.escrow.confirms}.`, tx: r?.steps.find((s) => /escrow/i.test(s.label))?.tx ?? null },
              { t: "It delivers on chain", d: "With a hash of its answer, so anyone can check the file it served.", tx: r?.steps.find((s) => /deliver/i.test(s.label))?.tx ?? null },
              { t: "It is paid, or you are refunded", d: "Seven days after it delivers, unless the escrow's reviewers uphold a dispute. Nothing delivered in time, and you take it back once the job expires.", tx: null },
            ].map((s, i) => (
              <li key={s.t} className="h-flow__step" style={{ ["--i" as string]: i }}>
                <span className="h-flow__n k-num" aria-hidden="true">
                  {i + 1}
                </span>
                <h3 className="k-h3">{s.t}</h3>
                <p className="k-small h-flow__d">{s.d}</p>
                {s.tx ? (
                  <a className="h-flow__tx k-mono" href={`https://bscscan.com/tx/${s.tx}`} target="_blank" rel="noreferrer">
                    Latest: {short(s.tx)}
                  </a>
                ) : null}
              </li>
            ))}
          </InView>
          <p className="k-small h-how__more">
            There are four ways to hire here: pay per answer, an escrowed job, an agent on your own wallet, or a job with capital.{" "}
            <Link className="k-link" href="/help">
              How each one works
            </Link>
          </p>
        </div>
      </section>

      {/* ---------------------------------------------------------------- the leash */}
      <section className="k-section h-leash" aria-labelledby="h-leash">
        <div className="k-wrap k-split">
          <div className="h-leash__scene" aria-hidden="true">
            <div className="h-leash__floor" />
            <Agent job="health-factor" seed="344123" house size={260} state="leashed" slot="leash" />
          </div>
          <div className="k-stack" style={{ ["--gap" as string]: "22px" }}>
            <h2 className="k-h2" id="h-leash">
              Put an agent on your own wallet, on a leash you hold.
            </h2>
            <p className="k-body">Guard-1 watches your Venus loan and repays a little of it before it can be liquidated. It acts from your own passkey wallet, inside limits you set, and one tap takes the key back.</p>
            <dl className="h-label k-panel k-panel--raised" aria-label="What Guard-1 may do on your wallet">
              <div className="h-label__row">
                <dt>Can touch</dt>
                <dd>{LEASH_POLICIES["guard-1"].calls.map((c) => c.words).join("; ")}</dd>
              </div>
              <div className="h-label__row">
                <dt>Cap</dt>
                <dd>
                  Up to a daily limit you choose, {LIMITS.minDailyUsdt} to {LIMITS.maxDailyUsdt} USDT, plus 0.0005 BNB a day for its relay
                </dd>
              </div>
              <div className="h-label__row">
                <dt>Ends</dt>
                <dd>
                  After {LIMITS.minDays} to {LIMITS.maxDays} days, your choice
                </dd>
              </div>
              <div className="h-label__row h-label__row--cannot">
                <dt>Cannot</dt>
                <dd>Transfer, withdraw to anyone, or approve anything.</dd>
              </div>
              <div className="h-label__row h-label__row--revoke">
                <dt>Take it back</dt>
                <dd>One tap, on chain, any time.</dd>
              </div>
            </dl>
            {receipt ? (
              <p className="h-leash__receipt">
                {receipt.slug === "guard-1" ? "" : "The same leash, on another of ours: "}On {new Date(receipt.grantedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} a wallet we do not run put {receipt.slug === "yield-1" ? "Yield-1" : "Guard-1"} on a leash of {receipt.dailyUsdt} USDT a day. It{" "}
                <a href={`https://bscscan.com/tx/${receipt.firstActTx}`} target="_blank" rel="noreferrer">
                  {receipt.slug === "yield-1" ? "supplied the wallet's USDT to Venus" : "repaid the wallet's Venus debt"}
                </a>
                , and the owner{" "}
                <a href={`https://bscscan.com/tx/${receipt.revokeTx}`} target="_blank" rel="noreferrer">
                  revoked it in one transaction
                </a>
                {receipt.revokedAt && receipt.firstActAt ? `, ${minutesLater(Date.parse(receipt.revokedAt) - Date.parse(receipt.firstActAt))}` : ""}.
              </p>
            ) : null}
            <div className="k-row">
              <Link href="/leash" className="k-btn">
                Put Guard-1 on a leash <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
              </Link>
              <Link href="/agents/344123" className="k-btn k-btn--ghost">
                Meet Guard-1
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- kept, not deleted */}
      <section className="k-section k-section--tight h-kept" aria-labelledby="h-kept">
        <div className="k-wrap">
          <div className="h-kept__in k-panel">
            <div className="h-kept__ghosts" aria-hidden="true">
              <Agent job="rebalancing" seed="269706" size={96} state="graveyard" slot="g1" />
              <Agent job="grid-trading" seed="338475" size={84} state="graveyard" slot="g2" />
              <Agent job="health-factor" seed="341001" size={76} state="graveyard" slot="g3" />
            </div>
            <div className="k-stack" style={{ ["--gap" as string]: "14px" }}>
              <h2 className="k-h3" id="h-kept">
                What failed stays on the record.
              </h2>
              <p className="k-body">Agents that took the money and returned nothing are kept, with their own words. So are the payments they refused, and the mistakes that were ours.</p>
              {/* Three figures that never overlap: the sellers' failures, then ours apart (ours were counted among the refusals until 13 Dec). */}
              {graves ? (
                <ul className="h-kept__counts k-num" aria-label="What the record holds">
                  <li>
                    <strong>{graves.theirs?.took ?? graves.took}</strong> took payment and failed
                  </li>
                  {graves.theirs ? (
                    <li>
                      <strong>{graves.theirs.refused}</strong> refused a correct payment
                    </li>
                  ) : null}
                  <li>
                    <strong>{graves.ours}</strong> more were our own mistakes
                  </li>
                </ul>
              ) : (
                <p className="k-small">Its figures could not be read just now. The record itself is one tap away.</p>
              )}
            </div>
            <div className="h-kept__go">
              <Link href="/graveyard" className="k-btn">
                Open the record
              </Link>
              <Link href="/report" className="k-btn k-btn--ghost">
                The state of agents on BNB Chain
              </Link>
              <Link href="/trust" className="k-btn k-btn--ghost">
                How we check
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- builders */}
      <section className="k-section h-build" aria-labelledby="h-build">
        <div className="k-wrap h-build__in">
          <div className="k-stack" style={{ ["--gap" as string]: "16px" }}>
            <h2 className="k-h2" id="h-build">
              Built an agent? It&apos;s already here.
            </h2>
            <p className="k-body">Every ERC-8004 agent on BNB Smart Chain has a page. Paste its id, name or owner wallet to see where it stands and what would make it hireable.</p>
            <form className="k-field h-build__field" action="/check" method="get">
              <label htmlFor="build-q" className="k-sr">
                Your agent&apos;s id, name or wallet
              </label>
              <input id="build-q" name="q" placeholder="Agent id, name or owner wallet" autoComplete="off" />
              <button type="submit" className="k-btn">
                Check it
              </button>
            </form>
          </div>
          <div className="h-build__art" aria-hidden="true">
            {FOUNDERS.map((f, i) => (
              <Agent key={f.id} job={f.job} seed={`builder-${i + 7}`} size={92} state={i === 1 ? "working" : i === 3 ? "delivered" : "awake"} slot="b" />
            ))}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
