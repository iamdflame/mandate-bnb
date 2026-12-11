import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import Agent, { type CharacterState } from "@/components/characters/Agent";
import Ago from "@/components/x/Ago";
import { altanaReport, ALTANA, type AgentSession } from "@/lib/view/altana";
import { bscscanAddress, bscscanTx } from "@/lib/demo";

export const metadata: Metadata = {
  title: "Mandate on Altana | MANDATE",
  description: "Every agent that acts on a wallet here does it through an Altana session: the calls it may make, how much a day, until when, registered on chain and ended by one revoke. Read live.",
  alternates: { canonical: "/altana" },
};

export const revalidate = 120;
export const maxDuration = 60;

const n = (x: number) => x.toLocaleString("en-GB");
const day = (unix: number) => new Date(unix * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
/** Our own run notes, with an amount read to 18 places shown to 4. */
const tidy = (text: string) => text.replace(/\d+\.\d{5,}/g, (m) => Number(m).toLocaleString("en-GB", { maximumFractionDigits: 4 }));

/** A live session is a leash on the account; one that lapsed or was paused leaves its agent unable to act. */
const poseFor = (a: AgentSession): CharacterState => (a.state === "live" ? "leashed" : "dozing");

const STATE: Record<AgentSession["state"], string> = {
  live: "Live",
  lapsed: "Lapsed",
  paused: "Paused by us",
  missing: "No session",
};

const VERDICT: Record<string, string> = {
  matches: "The KeyStore agrees, now",
  "registry says expired": "The KeyStore says it has expired",
  "registry says revoked": "The KeyStore says it was revoked",
  "not registered": "Not registered in the KeyStore",
  "expiry differs": "The KeyStore's expiry differs from ours",
  unreadable: "The KeyStore could not be read just now",
};

/**
 * Mandate on Altana: how an agent here acts on a wallet, and every one that
 * does, read live (lib/view/altana). Our four agents work on our demo account
 * through Altana sessions; users can give Guard-1 or Yield-1 the same leash on
 * their own passkey wallet (/leash). The page states what is thin as plainly
 * as what is strong.
 */
export default async function AltanaPage() {
  const r = await altanaReport();
  const live = r.agents.filter((a) => a.state === "live").length;
  const active = r.agents.filter((a) => a.state !== "paused").length;
  return (
    <AppShell>
      <header className="al-head">
        <div className="k-wrap al-head__in">
          <div className="al-head__copy">
            <p className="al-kicker">Built on Altana</p>
            <h1 className="k-display k-rise" style={{ ["--i" as string]: 0 }}>
              An agent here can only do what its leash allows
            </h1>
            <p className="k-lede k-rise" style={{ ["--i" as string]: 1 }}>
              When an agent acts on a wallet here, it acts through an Altana session: the calls it may make, how much a day, until when. The session is registered on chain, where anyone can check it, and one revoke ends it. This page reads every one of ours now.
            </p>
            <p className="al-src k-rise" style={{ ["--i" as string]: 2 }}>
              Read {new Date(r.at).toUTCString().slice(5, 22)} UTC from BNB Smart Chain and our records; the same at{" "}
              <a className="k-link k-mono" href="/api/v1/altana">
                /api/v1/altana
              </a>
            </p>
          </div>
          <div className="al-head__art" aria-hidden="true">
            {r.agents.map((a, i) => (
              <Agent key={a.slug} job={a.job} seed={a.tokenId} house size={i === 0 ? 120 : 96} state={poseFor(a)} slot={`alh${i}`} />
            ))}
          </div>
        </div>
      </header>

      <section className="k-wrap al-body">
        <dl className="al-figs">
          <div>
            <dt>
              Of our {active} working agents, with a live session now
            </dt>
            <dd className="k-num">
              {live} of {active}
            </dd>
          </div>
          <div>
            <dt>Times they checked a wallet through their sessions</dt>
            <dd className="k-num">{r.totals ? n(r.totals.looked) : "unread"}</dd>
          </div>
          <div>
            <dt>Transactions they sent through them</dt>
            <dd className="k-num">{r.totals ? n(r.totals.txs + (r.grid?.fills ?? 0)) : "unread"}</dd>
          </div>
          <div>
            <dt>What a session costs to grant</dt>
            <dd className="k-num">{r.grantCost ? (r.grantCost.usd !== null ? `$${r.grantCost.usd.toFixed(2)}` : `${r.grantCost.bnb.toFixed(5)} BNB`) : "unread"}</dd>
          </div>
        </dl>
        <p className="k-src al-figs__src">
          {r.totals?.since ? `Since ${new Date(r.totals.since).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}, from every run our agents recorded. ` : ""}
          {r.grid ? `Transactions include Grid-1's ${r.grid.fills} fills, read from the chain on ${new Date(r.grid.readAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}. ` : ""}
          {r.grantCost ? (
            <>
              A grant costs Altana&apos;s registration fee, {r.grantCost.feeBnb.toFixed(5)} BNB as its KeyStore controller quotes it now, plus gas: {n(r.grantCost.gas)} for{" "}
              <a href={bscscanTx(r.grantCost.tx)} target="_blank" rel="noreferrer">
                our latest grant
              </a>
              , {r.grantCost.gasBnb.toFixed(6)} BNB.
            </>
          ) : null}
        </p>

        <h2 className="k-h2 al-h2">Our agents&apos; sessions, as the KeyStore reads them now</h2>
        <p className="al-lead">
          Our four agents work on our demo account,{" "}
          <a className="k-mono" href={bscscanAddress(r.account.address)} target="_blank" rel="noreferrer">
            {short(r.account.address)}
          </a>
          {r.account.delegate ? ", an Altana Smart Agentic Wallet (an EIP-7702 account running Altana's code)" : ""}. Each holds only the session below.
        </p>
        <ul className="al-agents">
          {r.agents.map((a) => (
            <li key={a.slug} className="al-agent k-panel" data-job={a.job} data-state={a.state}>
              <header className="al-agent__head">
                <Agent job={a.job} seed={a.tokenId} house size={64} state={poseFor(a)} slot={`ala${a.slug}`} />
                <div>
                  <h3 className="al-agent__name">
                    <Link href={`/agents/${a.tokenId}`}>{a.name}</Link>
                  </h3>
                  <p className="al-agent__state">
                    <span className={`k-dot ${a.state === "live" ? "k-dot--ready" : a.state === "lapsed" ? "k-dot--warn" : ""}`} aria-hidden="true" />
                    {STATE[a.state]}
                    {a.expiry ? (a.state === "live" ? `, until ${day(a.expiry)}` : `, since ${day(a.expiry)}`) : ""}
                  </p>
                </div>
              </header>
              <dl className="al-agent__facts">
                <div>
                  <dt>May call</dt>
                  <dd>
                    {a.calls} {a.calls === 1 ? "function" : "functions"}, each on one contract
                  </dd>
                </div>
                <div>
                  <dt>May move</dt>
                  <dd>{a.caps.join(", ")}</dd>
                </div>
                <div>
                  <dt>On chain</dt>
                  <dd>
                    {a.keystore ? VERDICT[a.keystore] ?? a.keystore : "Not read just now"}
                    {a.registrationTx ? (
                      <>
                        {", "}
                        <a href={bscscanTx(a.registrationTx)} target="_blank" rel="noreferrer">
                          granted here
                        </a>
                      </>
                    ) : null}
                  </dd>
                </div>
                <div>
                  <dt>Its work</dt>
                  <dd>
                    {a.slug === "grid-1" && r.grid
                      ? `${n(r.grid.fills)} fills and ${n(r.grid.roundTrips)} round ${r.grid.roundTrips === 1 ? "trip" : "trips"} through its session, read from the chain`
                      : a.acted === null
                        ? "Not read just now"
                        : a.acted === 0
                          ? a.looked
                            ? `Checked ${n(a.looked)} times; nothing called for action yet`
                            : "No runs on record"
                          : `Acted ${n(a.acted)} times in ${n(a.looked ?? 0)} checks, ${n(a.txs ?? 0)} transactions`}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>

        <h2 className="k-h2 al-h2">What they did through them</h2>
        {r.latest === null ? (
          <p className="al-lead">The record could not be read just now.</p>
        ) : r.latest.length === 0 ? (
          <p className="al-lead">No action on record yet.</p>
        ) : (
          <ol className="al-acts">
            {r.latest.map((x) => (
              <li key={`${x.slug}${x.at}`} className="al-act">
                <span className="al-act__who">{x.slug.replace(/^./, (c) => c.toUpperCase())}</span>
                <span className="al-act__what">{tidy(x.reason)}</span>
                <span className="al-act__when">
                  <Ago iso={x.at} />
                </span>
                <span className="al-act__txs">
                  {x.txs.map((t) => (
                    <a key={t.tx} className="k-mono" href={bscscanTx(t.tx)} target="_blank" rel="noreferrer" title={t.step}>
                      {t.tx.slice(0, 10)}
                      <ArrowUpRight size={12} aria-hidden="true" />
                    </a>
                  ))}
                </span>
              </li>
            ))}
          </ol>
        )}

        <h2 className="k-h2 al-h2">On your own wallet</h2>
        <div className="al-yours k-panel k-panel--raised">
          <div>
            <p className="al-yours__t">Give Guard-1 or Yield-1 the same leash on a wallet you own.</p>
            <p className="al-lead">
              A passkey makes the wallet, an Altana account; you choose the daily cap and how long; the agent acts only within it, and you revoke it in one tap.{" "}
              {r.leashes
                ? `So far ${n(r.leashes.granted)} ${r.leashes.granted === 1 ? "leash has" : "leashes have"} been granted on users' wallets${r.leashes.ours ? `, ${r.leashes.ours} of them by us` : ""}; ${r.leashes.live ? `${n(r.leashes.live)} live now` : "none is live right now"}${r.leashes.txs ? `, and the agents sent ${n(r.leashes.txs)} ${r.leashes.txs === 1 ? "transaction" : "transactions"} through them` : ""}.`
                : "The count of users' leashes could not be read just now."}
            </p>
          </div>
          <Link href="/leash" className="k-btn k-btn--primary">
            Put an agent on your wallet
            <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
          </Link>
        </div>
        {r.recent && r.recent.length ? (
          <ol className="al-acts al-leashes">
            {r.recent.map((l) => {
              const state = l.revokedAt ? "revoked" : l.expiry * 1000 < Date.now() ? "ran out" : "live";
              return (
                <li key={`${l.wallet}${l.agent}${l.grantedAt}`} className="al-act">
                  <span className="al-act__who">{l.agent}</span>
                  <span className="al-act__what">
                    On{" "}
                    <a className="k-mono" href={bscscanAddress(l.wallet)} target="_blank" rel="noreferrer">
                      {short(l.wallet)}
                    </a>
                    , up to {l.dailyUsdt} USDT a day; {state === "revoked" ? "revoked by its owner" : state === "ran out" ? "ran out" : `live until ${day(l.expiry)}`}.
                    {l.ours ? <span className="k-tag k-tag--ours al-leashes__ours">Ours, a test</span> : null}
                  </span>
                  <span className="al-act__when">
                    <Ago iso={l.grantedAt} />
                  </span>
                  <span className="al-act__txs">
                    {l.grantTx ? (
                      <a className="k-mono" href={bscscanTx(l.grantTx)} target="_blank" rel="noreferrer" title="The grant">
                        granted {l.grantTx.slice(0, 10)}
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </a>
                    ) : null}
                    {l.firstActTx ? (
                      <a className="k-mono" href={bscscanTx(l.firstActTx)} target="_blank" rel="noreferrer" title="What the agent did through it first">
                        acted {l.firstActTx.slice(0, 10)}
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </a>
                    ) : null}
                    {l.revokeTx ? (
                      <a className="k-mono" href={bscscanTx(l.revokeTx)} target="_blank" rel="noreferrer" title="The revoke">
                        revoked {l.revokeTx.slice(0, 10)}
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </a>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : null}

        <h2 className="k-h2 al-h2">What Altana does, and what we add</h2>
        <div className="al-split">
          <div className="al-col">
            <p className="al-col__t">Altana</p>
            <ul>
              <li>The wallet itself: a smart account that checks every call a session key makes against its session.</li>
              <li>The KeyStore: each session public, with its calls, limits and expiry, and a revoke that ends it at once.</li>
              <li>The relay that carries our agents&apos; calls, paid from the session&apos;s own small BNB allowance.</li>
              <li>Passkey wallets, so a user needs no extension and no seed phrase.</li>
            </ul>
          </div>
          <div className="al-col">
            <p className="al-col__t">MANDATE</p>
            <ul>
              <li>Guards under the session: RecipientBound and SwapBound let Range-1 and Grid-1 pay only the account they work for.</li>
              <li>Allowlists cut to the few calls each job needs: Guard-1 may call one function, Yield-1 two, each on one contract.</li>
              <li>
                Every key the KeyStore holds on our account, read beside our own record on{" "}
                <Link className="k-link" href="/desk">
                  the desk
                </Link>
                , so a key nobody accounts for shows up.
              </li>
              <li>A watch on every session&apos;s expiry, on our status page, so a lapsed leash is seen, not silent.</li>
            </ul>
          </div>
        </div>

        <h2 className="k-h2 al-h2">The contracts</h2>
        <div className="k-table-wrap">
          <table className="k-table al-table">
            <thead>
              <tr>
                <th scope="col">Contract</th>
                <th scope="col">By</th>
                <th scope="col">What it does</th>
              </tr>
            </thead>
            <tbody>
              {r.contracts.map((c) => (
                <tr key={c.address}>
                  <td>
                    {c.name}
                    <br />
                    <a className="k-mono al-addr" href={bscscanAddress(c.address)} target="_blank" rel="noreferrer">
                      {short(c.address)}
                    </a>
                  </td>
                  <td>{c.by}</td>
                  <td>{c.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="k-src al-foot">
          Altana&apos;s documentation:{" "}
          <a href={ALTANA.docs} target="_blank" rel="noreferrer">
            docs.altana.network
          </a>
          . Every key on our account, with its revoke:{" "}
          <Link href="/desk">the desk</Link>.
        </p>
      </section>
    </AppShell>
  );
}
