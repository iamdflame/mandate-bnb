"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Check, ExternalLink, Eye, EyeOff, Inbox, LogOut } from "lucide-react";
import Agent from "@/components/characters/Agent";
import { PasskeyStart } from "@/components/x/Passkey";
import YourApprovals from "@/components/x/YourApprovals";
import YourHires from "@/components/x/YourHires";
import AppDeskWallet from "./AppDeskWallet";
import { forgetWatched } from "@/lib/identity/browser";
import { useIdentity } from "@/lib/identity/useIdentity";
import { whenUtc } from "@/lib/view/format";
import { addressUrl } from "@/lib/chain/deployments";
import type { AgentSession } from "@/lib/view/altana";
import { dollarText } from "@/lib/view/desk";
import { moneyText } from "./Funds";
import type { ActivityRow, AgentGroup, YourAgent } from "@/lib/view/yours";
import { useAppData } from "./AppData";
import ActivityList from "./ActivityList";
import { EscrowList } from "./Escrow";
import Answers from "./Answers";
import Funds from "./Funds";
import { useHideValues, Val } from "./HideValues";
import { useMotion } from "./Motion";
import Known from "./Known";
import NeedList from "./NeedList";
import { Station } from "./Office";
import WaysIn from "./WaysIn";
import { Addr, TxLink, Unread, useNow } from "./parts";

/* ------------------------------------------------------------ needs you */

export function NeedsSection() {
  const data = useAppData();
  const watching = useIdentity().kind === "watch";
  const settled = data.leashes.state !== "loading" && data.check.state !== "loading";
  return (
    <Known title={watching ? "Needs its owner" : "Needs you"} lede="Decisions only, the most urgent first: a loan near the line, an agent that could not act, a leash about to end.">
      {data.needs.length ? (
        <NeedList items={data.needs} />
      ) : !settled ? (
        <span className="ap-skel" style={{ height: 120 }} aria-label="Reading what needs you" />
      ) : data.check.state === "unread" || data.leashes.state === "unread" ? (
        <Unread what={watching ? "Part of this wallet" : "Part of your wallet"} why={watching ? "So we cannot say yet that nothing needs its owner." : "So we cannot say yet that nothing needs you."} onRetry={data.refresh} />
      ) : (
        <div className="ap-calm">
          <Inbox size={22} aria-hidden="true" />
          <p className="ap-card__h">{watching ? "Nothing needs its owner" : "Nothing needs you"}</p>
          <p className="ap-src">{watching ? "When its loan nears the line, an agent cannot act, or a leash is about to end, it lands here first." : "When your loan nears the line, an agent cannot act, or a leash is about to end, it lands here first."}</p>
        </div>
      )}
    </Known>
  );
}

/* --------------------------------------------------------------- agents */

const GROUPS: { id: AgentGroup; title: string; empty: string }[] = [
  { id: "needs", title: "Needs you", empty: "" },
  { id: "working", title: "Working", empty: "" },
  { id: "idle", title: "Hired, between jobs", empty: "" },
  { id: "stopped", title: "Stopped", empty: "" },
];

export function AgentsSection({ ours }: { ours: string[] }) {
  const data = useAppData();
  const id = useIdentity();
  const now = useNow();
  const oursSet = useMemo(() => new Set(ours), [ours]);
  const read = data.leashes.state !== "loading" && data.hires.state !== "loading";
  return (
    <Known title="Agents" lede="Every agent on your leash or hired by you, grouped by what it is doing now, each drawn as its own record stands.">
      {!read ? (
        <span className="ap-skel" style={{ height: 260 }} aria-label="Reading your agents" />
      ) : (
        <>
          {data.leashes.state === "unread" ? <Unread what="Your leashes" why={data.leashes.why} onRetry={data.refresh} /> : null}
          {data.hires.state === "unread" ? <Unread what="Your hires" why={data.hires.why} onRetry={data.refresh} /> : null}
          {data.agents.length ? (
            GROUPS.map((g) => {
              const list = data.agents.filter((a) => a.group === g.id);
              if (!list.length) return null;
              return (
                <section key={g.id} className="ap-sec" aria-labelledby={`ap-g-${g.id}`}>
                  <div className="ap-sec__head">
                    <h2 id={`ap-g-${g.id}`} className="ap-h2">
                      {g.title} <span className="ap-count">{list.length}</span>
                    </h2>
                  </div>
                  <ul className="ap-stations" role="list">
                    {list.map((a, i) => (
                      <Station key={a.ref} agent={a} now={now} slot={`ag${g.id}${i}`} size={96} />
                    ))}
                  </ul>
                </section>
              );
            })
          ) : data.leashes.state === "ok" && data.hires.state === "ok" ? (
            <div className="ap-calm">
              <Agent job="health-factor" seed="344123" house size={96} state="ready" slot="agempty" />
              <p className="ap-card__h">No agents on this wallet yet</p>
              <p className="ap-src">Leash Guard-1 to your Venus loan, or hire an agent from the market.</p>
              <div className="k-row" style={{ ["--gap" as string]: "8px", justifyContent: "center" }}>
                <Link href="/leash?agent=guard-1" className="k-btn k-btn--sm k-btn--primary">
                  Leash Guard-1
                  <ArrowRight size={15} className="k-btn__go" aria-hidden="true" />
                </Link>
                <Link href="/agents" className="k-btn k-btn--sm">
                  Find an agent
                </Link>
              </div>
            </div>
          ) : null}
          {data.testHires > 0 ? (
            <p className="ap-src">
              This is one of our own wallets: its {data.testHires === 1 ? "hire was a test" : `${data.testHires} hires were tests`} of hiring end to end, so {data.testHires === 1 ? "it is" : "they are"} not shown as its agents.
            </p>
          ) : null}
          {data.hires.state === "ok" && data.hires.data.some((h) => !h.sponsored) ? (
            <section className="ap-sec" aria-labelledby="ap-hires-h" id="hires">
              <div className="ap-sec__head">
                <h2 id="ap-hires-h" className="ap-h2">
                  Your hires, one by one
                </h2>
              </div>
              {id.canSign ? (
                <div className="ap-card ap-card--pad ap-legacy">
                  <AppDeskWallet>
                    <YourHires ours={oursSet} />
                  </AppDeskWallet>
                </div>
              ) : (
                <p className="ap-quiet">Each hire with its receipt, a refund when one is due and a rating, shown here once this wallet is connected: claiming a refund and rating are signed by it.</p>
              )}
            </section>
          ) : null}
        </>
      )}
    </Known>
  );
}

/* ------------------------------------------------------------- activity */

const FILTERS: { id: string; label: string; keep: (r: ActivityRow) => boolean }[] = [
  { id: "all", label: "All", keep: () => true },
  { id: "acted", label: "Actions", keep: (r) => r.tone === "acted" },
  { id: "checked", label: "Checks", keep: (r) => r.tone === "checked" || r.tone === "dry" || r.tone === "skipped" },
  { id: "permissions", label: "Permissions", keep: (r) => r.kind === "leash" },
  { id: "money", label: "Money moved", keep: (r) => r.kind === "move" || r.kind === "hire" },
  { id: "failed", label: "Failures", keep: (r) => r.tone === "failed" },
];

export function ActivitySection() {
  const data = useAppData();
  const watching = useIdentity().kind === "watch";
  const now = useNow();
  const [filter, setFilter] = useState("all");
  const read = data.leashes.state !== "loading" && data.hires.state !== "loading";
  const f = FILTERS.find((x) => x.id === filter) ?? FILTERS[0]!;
  // Answers you paid for are listed above with their answers, so the list below does not repeat them.
  const rows = data.activity.filter((r) => !(r.kind === "hire" && (r.hireKind === "paid-call" || r.hireKind === "escrow-job"))).filter(f.keep);
  return (
    <Known
      title="Activity"
      lede={
        watching
          ? "Every answer this wallet paid for, then everything else on it: its agents' turns, the leashes its owner granted and revoked, and the money moved for them, newest first, each with the transaction that proves it."
          : "Every answer you paid for, then everything else on your wallet: your agents' turns, the leashes you granted and revoked, and the money you moved for them, newest first, each with the transaction that proves it."
      }
    >
      {data.address ? <Answers address={data.address} /> : null}
      <div className="ap-filters" role="group" aria-label="Show">
        {FILTERS.map((x) => (
          <button key={x.id} type="button" className="k-chip" aria-pressed={filter === x.id} onClick={() => setFilter(x.id)}>
            {x.label}
          </button>
        ))}
      </div>
      {data.leashes.state === "unread" ? <Unread what="Your leashes" why={data.leashes.why} onRetry={data.refresh} /> : null}
      {data.hires.state === "unread" ? <Unread what="Your hires" why={data.hires.why} onRetry={data.refresh} /> : null}
      {data.moves.state === "unread" ? <Unread what="Money you moved" why={data.moves.why} onRetry={data.refresh} /> : null}
      <div className="ap-card ap-card--pad">
        {!read ? (
          <span className="ap-skel" style={{ height: 240 }} aria-label="Reading your activity" />
        ) : rows.length ? (
          <ActivityList rows={rows} now={now} />
        ) : (
          <p className="ap-quiet">{filter === "all" ? "Nothing yet. What your agents do lands here as it happens." : "None of these yet."}</p>
        )}
      </div>
    </Known>
  );
}

/* ---------------------------------------------------------------- funds */

export function FundsSection({ children }: { children?: React.ReactNode }) {
  const data = useAppData();
  const now = useNow();
  const c = data.check.state === "ok" ? data.check.data : null;
  const markets = c?.venus?.markets?.filter((m) => m.collateralUsd > 0 || m.borrowUsd > 0) ?? [];
  const watching = useIdentity().kind === "watch";
  return (
    <Known title="Funds" lede={watching ? "Its loan, its positions and its idle cash, read from BNB Smart Chain. Each figure says where and when it was read." : "Your loan, your positions and your idle cash, read from BNB Smart Chain. Each figure says where and when it was read."}>
      <div className="ap-card ap-card--pad">
        <Funds check={data.check} now={now} onRetry={data.refresh} full escrow={data.escrow} watching={watching} />
      </div>
      <section className="ap-sec" aria-labelledby="ap-escrow-h" id="escrow">
        <div className="ap-sec__head">
          <h2 id="ap-escrow-h" className="ap-h2">
            Money in escrow
          </h2>
        </div>
        {data.escrow.state === "loading" ? (
          <span className="ap-skel" style={{ height: 96 }} aria-label={watching ? "Reading its escrowed jobs" : "Reading your escrowed jobs"} />
        ) : data.escrow.state === "unread" ? (
          <Unread what={watching ? "Its escrowed jobs" : "Your escrowed jobs"} why={data.escrow.why} onRetry={data.refresh} />
        ) : data.escrow.data.length ? (
          <div className="ap-card ap-card--pad">
            <EscrowList items={[...data.escrow.data].sort((a, b) => Number(b.held) - Number(a.held))} />
            <p className="ap-src">Escrowed jobs from the last eight days, and any not yet delivered, read from the escrow on BNB Smart Chain.</p>
          </div>
        ) : (
          <p className="ap-quiet">{watching ? "No money in escrow from this wallet. A job it funds shows here until the agent delivers, with the date it pays out." : "No money in escrow. When you hire an agent with escrow, the money waits here until it delivers, with the date it pays out."}</p>
        )}
      </section>
      {markets.length ? (
        <section className="ap-sec" aria-labelledby="ap-markets-h">
          <div className="ap-sec__head">
            <h2 id="ap-markets-h" className="ap-h2">
              {watching ? "Its Venus markets" : "Your Venus markets"}
            </h2>
          </div>
          <div className="k-table-wrap">
            <table className="k-table">
              <thead>
                <tr>
                  <th scope="col">Market</th>
                  <th scope="col">Supplied</th>
                  <th scope="col">Borrowed</th>
                  <th scope="col">Liquidation threshold</th>
                </tr>
              </thead>
              <tbody>
                {markets.map((m) => (
                  <tr key={m.symbol}>
                    <th scope="row">{m.symbol}</th>
                    <td className="k-num">
                      <Val>{moneyText(m.collateralUsd)}</Val>
                    </td>
                    <td className="k-num">
                      <Val>{moneyText(m.borrowUsd)}</Val>
                    </td>
                    <td className="k-num">{`${Math.round((m.liquidationThreshold ?? m.collateralFactor) * 100)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      {children}
    </Known>
  );
}

/* ---------------------------------------------------------- permissions */

function leashState(a: YourAgent, now: number | null): string {
  if (!a.leash) return "";
  if (a.leash.revoked) return "Revoked";
  if (now && a.leash.expiry * 1000 <= now) return "Ended";
  return `Until ${whenUtc(new Date(a.leash.expiry * 1000).toISOString())}`;
}

export function PermissionsSection() {
  const data = useAppData();
  const id = useIdentity();
  const now = useNow();
  const leashed = data.agents.filter((a) => a.kind === "leash");
  return (
    <Known title="Permissions" lede={id.kind === "watch" ? "What each agent may do with this wallet. Only its owner can change or take it back." : "What each agent may do with your wallet, and the way to take it back. Every change is signed by you."}>
      {data.sessions ? <DemoSessionsBlock read={data.sessions} now={now} onRetry={data.refresh} /> : null}
      {data.demo && !leashed.length ? null : (
      <section className="ap-sec" aria-labelledby="ap-leashes-h">
        <div className="ap-sec__head">
          <h2 id="ap-leashes-h" className="ap-h2">
            {id.kind === "watch" ? "Agents on its leash" : "Agents on your leash"}
          </h2>
        </div>
        {data.leashes.state === "loading" ? (
          <span className="ap-skel" style={{ height: 120 }} />
        ) : data.leashes.state === "unread" ? (
          <Unread what="Your leashes" why={data.leashes.why} onRetry={data.refresh} />
        ) : leashed.length ? (
          <ul className="ap-perms" role="list">
            {leashed.map((a, i) => (
              <li key={a.ref} className="ap-perm" data-live={a.group !== "stopped" ? "1" : "0"}>
                <Agent job={a.job} seed={a.tokenId ?? a.ref} house size={44} state={a.group === "stopped" ? "dozing" : "leashed"} omit={["leash"]} slot={`pm${i}`} />
                <div className="ap-perm__main">
                  <p className="ap-perm__t">{a.name}</p>
                  <p className="ap-perm__d">
                    Up to <Val>{dollarText(Number(a.leash?.dailyUsdt ?? 0))}</Val> a day, {id.kind === "watch" ? "within the limit its owner signed" : "within the limit you signed"}. {leashState(a, now)}.
                  </p>
                </div>
                {a.group !== "stopped" ? (
                  <Link href={`/leash?agent=${a.slug}`} className="k-btn k-btn--sm">
                    {id.canSign ? "Change or revoke" : "See its limits"}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="ap-quiet">No agent holds a leash on this wallet.</p>
        )}
        {!id.canSign && leashed.some((a) => a.group !== "stopped") ? <p className="ap-src">To revoke, connect this wallet: a revoke is a transaction it signs.</p> : null}
      </section>
      )}
      <section className="ap-sec" aria-labelledby="ap-approvals-h" id="approvals">
        <div className="ap-sec__head">
          <h2 id="ap-approvals-h" className="ap-h2">
            Token approvals
          </h2>
        </div>
        <p className="ap-src">What paying here can leave behind, read from the chain: USDT you let the payment contract spend when you paid for an answer in USDT, and $U you let the escrow spend when you funded a job. Each with what it still allows, and a revoke you sign.</p>
        <div className="ap-card ap-card--pad ap-legacy">
          <AppDeskWallet>
            <YourApprovals />
          </AppDeskWallet>
        </div>
        {!id.canSign ? <p className="ap-src">To revoke one, connect this wallet: a revoke is a transaction it signs.</p> : null}
      </section>
    </Known>
  );
}

/** The sessions at a glance: how many are live, which ends next, and whether the chain (Altana's KeyStore) agrees with each. */
function SessionSummary({ agents, now }: { agents: AgentSession[]; now: number | null }) {
  const live = agents.filter((s) => s.state === "live" && (now === null || (s.expiry ?? 0) * 1000 > now));
  const next = [...live].filter((s) => s.expiry).sort((a, b) => (a.expiry ?? 0) - (b.expiry ?? 0))[0];
  const agree = agents.filter((s) => s.keystore === "matches").length;
  const read = agents.filter((s) => s.keystore && s.keystore !== "unreadable").length;
  return (
    <dl className="ap-sumstrip">
      <div>
        <dt>Live sessions</dt>
        <dd className="k-num">
          {live.length} <span>of {agents.length}</span>
        </dd>
      </div>
      <div>
        <dt>Next to end</dt>
        <dd>{next ? `${next.name}, ${new Date((next.expiry ?? 0) * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : "None live"}</dd>
      </div>
      <div>
        <dt>Confirmed on chain</dt>
        <dd className="k-num">
          {agree} <span>of {read} read</span>
        </dd>
      </div>
    </dl>
  );
}

/** What the chain (Altana's KeyStore, named once in the section's source line) says of a session now, in plain words (R1b rank 33). */
const VERDICT: Record<string, { word: string; tone: "ok" | "warn" | "err" }> = {
  matches: { word: "Confirmed on chain", tone: "ok" },
  "registry says expired": { word: "Ended, confirmed on chain", tone: "warn" },
  "registry says revoked": { word: "Revoked, confirmed on chain", tone: "warn" },
  "expiry differs": { word: "The chain gives another end date", tone: "err" },
  "not registered": { word: "Not found on chain", tone: "err" },
  unreadable: { word: "Not read from the chain just now", tone: "warn" },
};

const HOUSE_JOB: Record<string, string> = { "range-1": "rebalancing", "grid-1": "grid-trading", "yield-1": "yield-optimisation", "guard-1": "health-factor" };

/**
 * Our demo account's permissions: the session each of our agents acts
 * through, as Altana's KeyStore holds it (which calls, how much a day, until
 * when), with the KeyStore's own answer read now beside it. Only the
 * account's owner can revoke one; a revoke ends the key at once.
 */
function DemoSessionsBlock({ read, now, onRetry }: { read: NonNullable<ReturnType<typeof useAppData>["sessions"]>; now: number | null; onRetry: () => void }) {
  return (
    <section className="ap-sec" aria-labelledby="ap-sessions-h">
      <div className="ap-sec__head">
        <h2 id="ap-sessions-h" className="ap-h2">
          Sessions our agents act through
        </h2>
      </div>
      <p className="ap-src">Each agent acts through a session this account granted in Altana&rsquo;s KeyStore, read now beside each one.</p>
      {read.state === "ok" ? <SessionSummary agents={read.data.agents} now={now} /> : null}
      {read.state === "loading" ? (
        <span className="ap-skel" style={{ height: 160 }} aria-label="Reading the sessions" />
      ) : read.state === "unread" ? (
        <Unread what="The sessions" why={read.why} onRetry={onRetry} />
      ) : (
        <>
          <ul className="ap-perms" role="list">
            {read.data.agents.map((s: AgentSession, i) => {
              const ended = s.state !== "live" || (now !== null && s.expiry !== null && s.expiry * 1000 <= now);
              const v = s.keystore ? VERDICT[s.keystore] : null;
              return (
                <li key={s.slug} className="ap-perm" data-live={ended ? "0" : "1"}>
                  <Agent job={HOUSE_JOB[s.slug] ?? s.job} seed={s.tokenId} house size={44} state={ended ? "dozing" : "leashed"} omit={["leash"]} slot={`ss${i}`} />
                  <div className="ap-perm__main">
                    <p className="ap-perm__t">
                      {s.name}
                      {v ? (
                        <span className={`ap-verdict ap-verdict--${v.tone}`}>
                          <span className="ap-pose__dot" aria-hidden="true" />
                          {v.word}
                        </span>
                      ) : null}
                    </p>
                    {s.caps.length ? (
                      <ul className="ap-caps" role="list" aria-label="What it may move">
                        {s.caps.map((c) => (
                          <li key={c} className="ap-cap k-num">
                            Up to <Val>{c}</Val>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <p className="ap-perm__d">
                      {s.state === "paused" ? "Paused by us, left to end. " : null}
                      {s.expiry ? `${ended ? "Ended" : "Until"} ${whenUtc(new Date(s.expiry * 1000).toISOString())}.` : "No end on record."} {s.calls ? `${s.calls === 1 ? "One call" : `${s.calls} calls`} allowed, each named.` : null}
                    </p>
                  </div>
                  <div className="ap-perm__act">
                    {!ended ? (
                      <button type="button" className="k-btn k-btn--sm" aria-disabled="true" title="Only this account's owner can revoke: a transaction its wallet signs." onClick={(e) => e.preventDefault()}>
                        Revoke
                      </button>
                    ) : null}
                    {s.registrationTx ? <TxLink tx={s.registrationTx} label="Granted" /> : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="ap-src">
            Only this account&rsquo;s owner can revoke a session: a revoke is a transaction its wallet signs, and it ends the key at once.{" "}
            {read.data.keystore ? (
              <a className="ap-tx" href={addressUrl(read.data.keystore)} target="_blank" rel="noreferrer">
                The KeyStore on BscScan <ExternalLink size={12} aria-hidden="true" />
              </a>
            ) : null}{" "}
            <Link href="/altana" className="ap-tx">
              How the sessions work
            </Link>
          </p>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------- settings */

export function SettingsSection() {
  const id = useIdentity();
  const { hidden, toggle } = useHideValues();
  const motion = useMotion();
  return (
    <div className="ap-section">
      <header className="ap-desk__head">
        <h1 className="ap-h1">Settings</h1>
        <p className="ap-lede">Who the app shows, what it shows, and where it tells you.</p>
      </header>
      <div className="ap-settings">
        <section className="ap-card ap-card--pad ap-setting" aria-labelledby="ap-set-who">
          <h2 id="ap-set-who" className="ap-card__h">
            Wallet
          </h2>
          {id.address ? (
            <>
              <p className="ap-src">{id.kind === "watch" ? "Watching, view only." : id.kind === "passkey" ? "Your passkey wallet." : "Connected."}</p>
              <p className="ap-setting__addr">
                <Addr address={id.address} />
              </p>
              <div className="k-row" style={{ ["--gap" as string]: "8px" }}>
                {id.kind === "watch" ? (
                  <button type="button" className="k-btn k-btn--sm" onClick={forgetWatched}>
                    Stop watching
                  </button>
                ) : id.wallet?.address || id.kind === "wallet" ? (
                  <button type="button" className="k-btn k-btn--sm" onClick={() => void id.wallet.disconnect()}>
                    <LogOut size={15} aria-hidden="true" /> Disconnect
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <WaysIn idPrefix="ap-set" />
          )}
        </section>
        <section className="ap-card ap-card--pad ap-setting" aria-labelledby="ap-set-hide">
          <h2 id="ap-set-hide" className="ap-card__h">
            Hide values
          </h2>
          <p className="ap-src">Dots instead of every dollar figure, for a screen someone else can see. The eye in the top bar does the same.</p>
          <button type="button" className="k-btn k-btn--sm" aria-pressed={hidden} onClick={toggle}>
            {hidden ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />} {hidden ? "Values hidden" : "Hide values"}
          </button>
        </section>
        <section className="ap-card ap-card--pad ap-setting" aria-labelledby="ap-set-motion">
          <h2 id="ap-set-motion" className="ap-card__h">
            Motion
          </h2>
          <p className="ap-src">Agents move only when they act, and breathe between turns. Pause it here and every agent is a still and every turn a highlighted card; reduce motion in your system settings does the same.</p>
          <button type="button" className="k-btn k-btn--sm" aria-pressed={motion.paused} onClick={motion.toggle}>
            {motion.paused ? "Play motion" : "Pause motion"}
          </button>
        </section>
        <section className="ap-card ap-card--pad ap-setting" aria-labelledby="ap-set-alerts">
          <h2 id="ap-set-alerts" className="ap-card__h">
            Alerts
          </h2>
          <p className="ap-src">A Telegram message when your Venus loan nears the line, with the fix in it.</p>
          <Link href="/alerts" className="k-btn k-btn--sm">
            <Bell size={15} aria-hidden="true" /> Set up alerts
          </Link>
        </section>
        {!id.address || id.kind === "watch" ? (
          <section className="ap-card ap-card--pad ap-setting" aria-labelledby="ap-set-pk">
            <h2 id="ap-set-pk" className="ap-card__h">
              Passkey wallet
            </h2>
            <p className="ap-src">A wallet made with your fingerprint or face, no extension needed. Its key never leaves your device.</p>
            <PasskeyStart compact />
          </section>
        ) : (
          <section className="ap-card ap-card--pad ap-setting" aria-labelledby="ap-set-ok">
            <h2 id="ap-set-ok" className="ap-card__h">
              Signing
            </h2>
            <p className="ap-src">
              {id.canSign ? (
                <>
                  <Check size={14} aria-hidden="true" /> This wallet can sign here. Every limit you grant is shown before you sign it.
                </>
              ) : (
                "View only until you unlock it; you are asked when you act."
              )}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
