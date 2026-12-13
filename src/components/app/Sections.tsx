"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Check, Eye, EyeOff, Inbox, LogOut } from "lucide-react";
import Agent from "@/components/characters/Agent";
import { PasskeyStart } from "@/components/x/Passkey";
import YourApprovals from "@/components/x/YourApprovals";
import YourHires from "@/components/x/YourHires";
import AppDeskWallet from "./AppDeskWallet";
import { forgetWatched } from "@/lib/identity/browser";
import { useIdentity } from "@/lib/identity/useIdentity";
import { whenUtc } from "@/lib/view/format";
import { dollarText } from "@/lib/view/desk";
import { moneyText } from "./Funds";
import type { ActivityRow, AgentGroup, YourAgent } from "@/lib/view/yours";
import { useAppData } from "./AppData";
import ActivityList from "./ActivityList";
import Funds from "./Funds";
import { useHideValues, Val } from "./HideValues";
import { useMotion } from "./Motion";
import Known from "./Known";
import NeedList from "./NeedList";
import { Station } from "./Office";
import WaysIn from "./WaysIn";
import { Unread, useNow } from "./parts";

/* ------------------------------------------------------------ needs you */

export function NeedsSection() {
  const data = useAppData();
  const settled = data.leashes.state !== "loading" && data.check.state !== "loading";
  return (
    <Known title="Needs you" lede="Decisions only, the most urgent first: a loan near the line, an agent that could not act, a leash about to end.">
      {data.needs.length ? (
        <NeedList items={data.needs} />
      ) : !settled ? (
        <span className="ap-skel" style={{ height: 120 }} aria-label="Reading what needs you" />
      ) : data.check.state === "unread" || data.leashes.state === "unread" ? (
        <Unread what="Part of your wallet" why="So we cannot say yet that nothing needs you." onRetry={data.refresh} />
      ) : (
        <div className="ap-calm">
          <Inbox size={22} aria-hidden="true" />
          <p className="ap-card__h">Nothing needs you</p>
          <p className="ap-src">When your loan nears the line, an agent cannot act, or a leash is about to end, it lands here first.</p>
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
  { id: "hired", label: "Hires", keep: (r) => r.kind === "hire" },
  { id: "failed", label: "Failures", keep: (r) => r.tone === "failed" },
];

export function ActivitySection() {
  const data = useAppData();
  const now = useNow();
  const [filter, setFilter] = useState("all");
  const read = data.leashes.state !== "loading" && data.hires.state !== "loading";
  const f = FILTERS.find((x) => x.id === filter) ?? FILTERS[0]!;
  const rows = data.activity.filter(f.keep);
  return (
    <Known title="Activity" lede="Every turn your agents took and every hire you made, newest first, each with the transaction that proves it.">
      <div className="ap-filters" role="group" aria-label="Show">
        {FILTERS.map((x) => (
          <button key={x.id} type="button" className="k-chip" aria-pressed={filter === x.id} onClick={() => setFilter(x.id)}>
            {x.label}
          </button>
        ))}
      </div>
      {data.leashes.state === "unread" ? <Unread what="Your leashes" why={data.leashes.why} onRetry={data.refresh} /> : null}
      {data.hires.state === "unread" ? <Unread what="Your hires" why={data.hires.why} onRetry={data.refresh} /> : null}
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

export function FundsSection() {
  const data = useAppData();
  const now = useNow();
  const c = data.check.state === "ok" ? data.check.data : null;
  const markets = c?.venus?.markets?.filter((m) => m.collateralUsd > 0 || m.borrowUsd > 0) ?? [];
  return (
    <Known title="Funds" lede="Your loan, your positions and your idle cash, read from BNB Smart Chain. Each figure says where and when it was read.">
      <div className="ap-card ap-card--pad">
        <Funds check={data.check} now={now} onRetry={data.refresh} full />
      </div>
      {markets.length ? (
        <section className="ap-sec" aria-labelledby="ap-markets-h">
          <div className="ap-sec__head">
            <h2 id="ap-markets-h" className="ap-h2">
              Your Venus markets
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
    <Known title="Permissions" lede="What each agent may do with your wallet, and the way to take it back. Every change is signed by you.">
      <section className="ap-sec" aria-labelledby="ap-leashes-h">
        <div className="ap-sec__head">
          <h2 id="ap-leashes-h" className="ap-h2">
            Agents on your leash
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
                    Up to <Val>{dollarText(Number(a.leash?.dailyUsdt ?? 0))}</Val> a day, through the session you granted on your wallet. {leashState(a, now)}.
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
      <section className="ap-sec" aria-labelledby="ap-approvals-h" id="approvals">
        <div className="ap-sec__head">
          <h2 id="ap-approvals-h" className="ap-h2">
            Token approvals
          </h2>
        </div>
        <p className="ap-src">What a hire here can leave behind, read from the chain: USDT approved to Permit2 when you pay for a call in USDT, $U approved to the escrow when you fund a job. Each with what it still allows, and a revoke you sign.</p>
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
              <p className="k-mono ap-setting__addr">{id.address}</p>
              <div className="k-row" style={{ ["--gap" as string]: "8px" }}>
                {id.kind === "watch" ? (
                  <button type="button" className="k-btn k-btn--sm" onClick={forgetWatched}>
                    Stop watching
                  </button>
                ) : id.wallet?.address ? (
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
