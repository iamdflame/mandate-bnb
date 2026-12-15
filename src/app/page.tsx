import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Wallet } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import Agent from "@/components/characters/Agent";
import InView from "@/components/k/InView";
import AgentCard from "@/components/k/AgentCard";
import type { Category } from "@/lib/config";
import { LEASH_POLICIES, LIMITS } from "@/lib/leash/policy";
import { viewHome } from "@/lib/view/home";
import { viewJobs, viewMarket } from "@/lib/view/market";
import { withTimeout } from "@/lib/cache";
import { viewGraveCounts } from "@/lib/view/trust";
import { recentLeashes } from "@/lib/leash/store";
import { isTeam } from "@/lib/team";
import HomeDesk from "@/components/home/HomeDesk";
import LiveFront, { type FrontSeed, type TickItem } from "@/components/home/LiveFront";
import { BotCanvas } from "@/components/lab/core/BotCanvas";
import { COLOR as BOT_COLOR, JOB_OF } from "@/components/lab/core/bot";
import { pulseNow } from "@/lib/live/pulse-now";
import { FRONT_AGENTS, FRONT_ORDER, censusOf, lookOf, tickerLine } from "@/lib/view/front";
import { usdText } from "@/lib/view/agent";
import { shortHex } from "@/lib/view/format";
import { WAYS } from "@/lib/hire/ways";

export const metadata: Metadata = {
  title: "MANDATE | BNB Smart Chain Agent Marketplace",
  description: "Find an agent on BNB Chain and put it to work: agents that rebalance liquidity, trade a grid, earn on idle cash and protect loans, called before they are listed and tried free before you pay.",
};

export const revalidate = 300;
export const maxDuration = 60;

/** Our demo account: a real wallet our own agents work on, offered as a first read (the same one /diagnose offers). */
const DEMO = "0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90";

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

/**
 * The front door: paste a wallet and see what needs doing. Beside it, the
 * agents themselves are on the stage: Mandate's four, each posed by what the
 * chain and our last call show, and the latest buyer's hire holding one on the
 * green leash. Below: the four jobs, the agents ready now, how a hire works
 * with its own transactions, the leash, and what failed.
 */
export default async function Home() {
  const [home, market, jobs, graves, leashes, pulse] = await Promise.all([
    viewHome(),
    viewMarket({ view: "ready", limit: 50 }),
    viewJobs(),
    viewGraveCounts(),
    withTimeout(recentLeashes(20).catch(() => null), 4_000),
    // The live panel's first paint: the same reading its 30 s poll makes (lib/live/pulse-now).
    withTimeout(pulseNow().catch(() => null), 12_000),
  ]);
  /*
    The receipt a leash is worth: a wallet we do not operate gave an agent a
    leash, the agent acted through it, and the owner took it back. The latest
    one that did all three is shown with its transactions; ours never are.
  */
  const outsideLeashes = (leashes ?? []).filter((l) => !isTeam(l.wallet) && !(l.owner && isTeam(l.owner)) && l.firstActTx && l.revokeTx);
  // The section pitches Guard-1, so its proof is Guard-1's where one exists; another agent's is said as that agent's (13 Dec).
  const receipt = outsideLeashes.find((l) => l.slug === "guard-1") ?? outsideLeashes[0] ?? null;
  const ready = market.agents;
  const byReady = [...jobs].sort((a, b) => b.ready - a.ready);
  const hireable = home.stages.find((s) => s.key === "hireable")?.n ?? market.ready;
  // The latest hire, for the ticker, said with its own age however old it is.
  const latestHire = home.receipt;
  // How a hire works shows the latest hire's own transactions while it is news, under 48 hours old.
  const r = latestHire && Date.now() - Date.parse(latestHire.at) < 48 * 3_600_000 ? latestHire : null;

  const featured = ready.slice(0, 8);

  /*
    The front door's live parts, from one reading. The ticker: our agents'
    newest looks, the agents that answered our call most recently, and the
    latest hire, newest first, each with its own time. Never padded: with
    nothing read, there is no ticker.
  */
  const nowMs = pulse ? Date.parse(pulse.readAt) : Date.now();
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
  const BOT_JOB = (c: Category | null) => (c ? JOB_OF[c] : null);
  const tickLooks: TickItem[] = FRONT_ORDER.flatMap((slug) => {
    const l = lookOf(slug, pulse?.crew?.find((c) => c.slug === slug));
    const line = tickerLine(l);
    const m = FRONT_AGENTS[slug];
    return line && l.at ? [{ key: `look-${slug}`, kind: "look" as const, job: m.job, who: m.name, href: `/agents/${m.id}`, what: line.what, fig: line.fig, at: l.at }] : [];
  });
  const tickAnswers: TickItem[] = ready
    .filter((a) => !a.ours && a.answeredMinutesAgo !== null && a.answeredMinutesAgo !== undefined)
    .sort((a, b) => (a.answeredMinutesAgo ?? 0) - (b.answeredMinutesAgo ?? 0))
    .slice(0, 14)
    .map((a) => ({
      key: `answer-${a.tokenId}`,
      kind: "answer" as const,
      id: a.tokenId,
      job: BOT_JOB(a.job),
      who: clip(a.name, 34),
      href: `/agents/${a.tokenId}`,
      what: "answered our call",
      fig: a.priceUsd !== null && a.priceUsd !== undefined ? `${usdText(a.priceUsd)} a call` : undefined,
      at: new Date(nowMs - (a.answeredMinutesAgo ?? 0) * 60_000).toISOString(),
    }));
  const tickHire: TickItem[] = latestHire
    ? [{
        key: `hire-${latestHire.jobId}`,
        kind: "hire" as const,
        job: BOT_JOB((ready.find((a) => a.tokenId === latestHire.tokenId)?.job as Category | null | undefined) ?? null),
        who: latestHire.agent,
        href: `/hires/${latestHire.jobId}`,
        what: latestHire.team ? "was hired from one of our wallets and delivered" : "was hired by a buyer and delivered",
        fig: latestHire.deliveredInSeconds !== null ? `in ${latestHire.deliveredInSeconds} s` : undefined,
        at: latestHire.at,
      }]
    : [];
  const frontSeed: FrontSeed = {
    readAt: new Date(nowMs).toISOString(),
    crew: pulse?.crew ?? null,
    answered: pulse ? censusOf(pulse.agents).answered : null,
    lastCallAt: pulse ? censusOf(pulse.agents).lastCallAt : null,
    hireable: pulse?.hireable ?? hireable ?? null,
    listed: pulse?.listed ?? null,
    ticker: [...tickLooks, ...tickAnswers, ...tickHire].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
  };

  return (
    <AppShell>
      {/* ---------------------------------------------------------------- the front door */}
      <section className="h-hero h-hero--live" aria-labelledby="h-hero">
        <div className="h-hero__pool" aria-hidden="true" />
        <LiveFront seed={frontSeed}>
          {/* Someone who has been here: their desk, one press away (plan 4.1). Nothing for a first visit. */}
          <HomeDesk />
          <h1 className="h-front__h" id="h-hero">
            Hire an agent for your wallet.
            <span>Watch every move it makes.</span>
          </h1>
          <p className="k-lede h-front__lede">
            Paste any BNB Chain wallet and we read it free: what needs doing, and which agents can do it. Each works on a leash you set, and every step lands on chain.
          </p>
          <form className="h-front__ask" action="/go" method="get" role="search">
            <label htmlFor="home-q" className="h-front__label">
              Your wallet
            </label>
            <div className="k-field h-front__field">
              <Wallet size={20} aria-hidden="true" />
              <input id="home-q" name="q" placeholder="Paste a wallet address, 0x…" autoComplete="off" spellCheck={false} />
              <button type="submit" className="k-btn k-btn--primary">
                Read it free <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
              </button>
            </div>
            <p className="k-src h-front__try">
              No wallet to hand? <Link href={`/diagnose?q=${DEMO}`}>Read our demo account</Link>, where our own agents work.
            </p>
          </form>
          <ul className="h-front__jobs" aria-label="Or start from a job">
            {byReady.map((j) => {
              const f = FOUNDERS.find((x) => x.job === j.job)!;
              return (
                <li key={j.job}>
                  <Link href={`/agents?q=${encodeURIComponent(JOB_COPY[j.job].ask)}`} className="h-front__job" data-job={j.job} style={{ ["--a" as string]: BOT_COLOR[JOB_OF[j.job]] }}>
                    <BotCanvas job={JOB_OF[j.job]} seed={f.id} state="awake" size={26} ours />
                    <span>{JOB_COPY[j.job].want}</span>
                    <span className="h-front__n k-num" aria-label={`${j.ready} ready to hire`}>
                      {j.ready}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </LiveFront>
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
                    Latest: {shortHex(s.tx)}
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
