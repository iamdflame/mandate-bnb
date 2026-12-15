"use client";

import Link from "next/link";
import { ArrowRight, Check, Eye, Play } from "lucide-react";
import Agent from "@/components/characters/Agent";
import { FOUNDERS } from "@/components/builders/house";
import { useIdentity } from "@/lib/identity/useIdentity";
import { untilText } from "@/lib/view/format";
import { foldChecks, type YourAgent } from "@/lib/view/yours";
import { useAppData, type AppData } from "./AppData";
import ActivityList from "./ActivityList";
import Funds, { moneyText } from "./Funds";
import { Val } from "./HideValues";
import NeedList from "./NeedList";
import Office from "./Office";
import WaysIn from "./WaysIn";
import WalletCore from "@/components/core/WalletCore";
import { Unread, useNow } from "./parts";

/** "Guard-1", "Guard-1 and Yield-1", "Guard-1, Yield-1 and Range-1". */
const names = (list: YourAgent[]) => {
  const n = list.map((a) => a.name);
  return n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
};

/**
 * The desk's headline is the person's state, not a greeting: what needs them,
 * or that nothing does, said only once everything it rests on was read.
 */
function headline(data: AppData, now: number | null, kind: string): { title: string; lede: string } {
  const whose = data.demo ? "our demo account" : kind === "watch" ? "this wallet" : "your wallet";
  const settled = data.leashes.state !== "loading" && data.hires.state !== "loading" && data.check.state !== "loading" && (!data.demo || (data.house !== null && data.house.state !== "loading"));
  const working = data.agents.filter((a) => a.group === "working");
  const next = working.map((a) => a.nextDue).filter((d): d is string => Boolean(d)).sort()[0];
  const duty = working.length ? `${names(working)} ${working.length === 1 ? "is" : "are"} on duty on ${whose}${next && now ? `, next look ${untilText(next, now)}` : ""}.` : "";
  const n = data.needs.length;
  // A visitor watching our demo account came to see the agents work; what needs its owner is said after.
  if (data.demo && settled && data.agents.length) return { title: "Our agents at work", lede: `${duty}${n ? ` ${n === 1 ? "One thing needs its owner." : `${n} things need its owner.`}` : ""}`.trim() || "Our four agents, as their records stand." };
  // Watching someone else's wallet, the desk speaks of its owner, not of "you" (R1b rank 28).
  if (kind === "watch") {
    if (n) return { title: n === 1 ? "One thing needs its owner" : `${n} things need its owner`, lede: duty || "The most urgent is first." };
    if (!settled) return { title: "This wallet", lede: "Reading its agents and its money from the chain." };
    if (data.check.state === "unread" || data.leashes.state === "unread") return { title: "This wallet", lede: "Part of this wallet was not read just now, so we cannot yet say that nothing needs its owner." };
    if (!data.agents.length) return { title: "No agent works on this wallet", lede: "Nothing acts on it until its owner signs an agent's limits." };
    return { title: "Nothing needs its owner", lede: duty || "No agent is acting on this wallet right now." };
  }
  if (n) return { title: n === 1 ? "One thing needs you" : `${n} things need you`, lede: duty || "The most urgent is first." };
  if (!settled) return { title: "Your desk", lede: "Reading your agents and your money from the chain." };
  if (data.check.state === "unread" || data.leashes.state === "unread") return { title: "Your desk", lede: "Part of your wallet was not read just now, so we cannot yet say that nothing needs you." };
  if (!data.agents.length) return { title: "Put an agent to work", lede: "Three steps, each one real. Nothing acts on your wallet until you sign its limits." };
  return { title: "Nothing needs you", lede: duty || "No agent is acting on your wallet right now. The agents you hired work one hire at a time." };
}

/*
  A note only where the desk is not the visitor's own: watching a wallet, or
  our demo account (Aave's read-only mode says the same). Their own wallet
  reconnecting, or not connected in this tab, is said on the wallet chip,
  as Uniswap does, and an action that needs a signature asks for it itself:
  a banner on every visit read as something broken (14 Dec).
*/
function ViewOnly() {
  const id = useIdentity();
  const { demo } = useAppData();
  if (id.canSign || !id.address || (!demo && id.kind !== "watch")) return null;
  return (
    <p className="ap-viewonly" role="note" data-demo={demo ? "" : undefined}>
      <Eye size={16} aria-hidden="true" />
      <span>{demo ? "Our demo account: our agents at work on our own wallet." : "View only: you are watching this wallet. To act for it, connect it."}</span>
      {id.wallet?.available ? (
        <button type="button" className="k-btn k-btn--sm" onClick={() => void id.wallet.connect().catch(() => undefined)}>
          {demo ? "Connect yours" : "Connect"}
        </button>
      ) : null}
    </p>
  );
}

/** A first visit's three steps, Linear's way: each ends in real work, and "done" is read from the data. */
function FirstSteps({ data }: { data: AppData }) {
  const id = useIdentity();
  const checked = data.check.state === "ok";
  const steps = [
    { done: true, title: "Open your desk", text: id.kind === "watch" ? "You are watching this wallet." : "Your wallet is here." },
    {
      done: checked,
      title: "Check your wallet",
      text: checked ? "Read from the chain: your loan, positions and idle cash are below." : data.check.state === "loading" ? "Reading it from the chain now." : "Not read this time; it is read again every minute.",
      action: { label: "See your funds", href: "/app/funds" },
    },
    {
      done: false,
      title: "Put an agent to work",
      text: "Leash Guard-1 to your Venus loan, or hire an agent from the market. You sign every limit, and you can revoke it.",
      action: { label: "Leash Guard-1", href: "/leash?agent=guard-1", primary: true },
      second: { label: "Find an agent", href: "/agents" },
    },
  ];
  return (
    <div className="ap-first">
      <div className="ap-first__cast" aria-hidden="true">
        {FOUNDERS.map((f, i) => (
          <Agent key={f.id} job={f.job} seed={f.id} house size={i === 3 ? 132 : 96} state="ready" slot={`fs${i}`} />
        ))}
      </div>
      <ol className="ap-first__steps" role="list">
        {steps.map((s, i) => (
          <li key={s.title} className="ap-first__step" data-done={s.done ? "1" : "0"}>
            <span className="ap-first__n" aria-hidden="true">
              {s.done ? <Check size={16} /> : i + 1}
            </span>
            <div>
              <p className="ap-first__t">
                {s.title}
                {s.done ? <span className="k-sr"> (done)</span> : null}
              </p>
              <p className="ap-first__d">{s.text}</p>
              {s.action && !s.done ? (
                <div className="k-row" style={{ ["--gap" as string]: "8px" }}>
                  <Link href={s.action.href} className={`k-btn k-btn--sm${"primary" in s.action && s.action.primary ? " k-btn--primary" : ""}`}>
                    {s.action.label}
                    <ArrowRight size={15} className="k-btn__go" aria-hidden="true" />
                  </Link>
                  {s.second ? (
                    <Link href={s.second.href} className="k-btn k-btn--sm k-btn--ghost">
                      {s.second.label}
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Welcome() {
  return (
    <section className="ap-welcome k-treasury" aria-labelledby="ap-welcome-h">
      <div className="ap-welcome__copy">
        <h1 id="ap-welcome-h" className="ap-welcome__h">
          Your agents, at work on your wallet.
        </h1>
        <p className="ap-welcome__lede">Every agent on your wallet, what it did and what it will do next, read from the chain. Looking signs nothing.</p>
        {/* No demo entry (13 Dec): the desk is for your own wallet; the guide shows it working. */}
        <Link href="/guide" className="ap-welcome__guide">
          <Play size={14} aria-hidden="true" /> Watch the 55-second guide
        </Link>
      </div>
      <div className="ap-welcome__in">
        <p className="ap-card__h">Open your desk</p>
        <p className="ap-src">Connect a wallet, make one with a passkey, or paste any address to watch it.</p>
        <WaysIn idPrefix="ap-welcome" />
      </div>
      <div className="ap-welcome__cast" aria-hidden="true">
        {FOUNDERS.map((f, i) => (
          <Agent key={f.id} job={f.job} seed={f.id} house size={i === 3 ? 188 : 136} state="ready" slot={`wl${i}`} />
        ))}
      </div>
    </section>
  );
}

/**
 * The three numbers an owner reads first, from the wallet check: the loan's
 * health factor, positions in range, idle cash. Each says "not read" rather
 * than inventing a value, and money hides with the eye.
 */
function DeskFigures({ data }: { data: AppData }) {
  if (data.check.state !== "ok") return null;
  const c = data.check.data;
  const hf = c.venus && (c.venus.borrowUsd ?? 0) > 0 && typeof c.venus.healthFactor === "number" ? c.venus.healthFactor : null;
  const open = c.positions.filter((p) => !p.closed);
  const inRange = open.filter((p) => p.inRange === true).length;
  return (
    <dl className="ap-sumstrip ap-figs">
      <div>
        <dt>Loan health</dt>
        <dd className="k-num">{hf === null ? <span>{c.venus ? "No loan" : "Not read"}</span> : hf.toFixed(2)}</dd>
      </div>
      <div>
        <dt>Positions in range</dt>
        <dd className="k-num" data-warn={open.length && inRange < open.length ? "" : undefined}>
          {open.length ? (
            <>
              {inRange} <span>of {open.length}</span>
            </>
          ) : (
            <span>None open</span>
          )}
        </dd>
      </div>
      <div>
        <dt>Idle cash</dt>
        <dd className="k-num">{c.idle ? <Val>{moneyText(c.idle.totalUsd)}</Val> : <span>Not read</span>}</dd>
      </div>
    </dl>
  );
}

function DeskSkeleton() {
  return (
    <div className="ap-desk" aria-busy="true" aria-label="Opening your desk">
      <span className="ap-skel" style={{ width: "min(420px, 80%)", height: 44 }} />
      <span className="ap-skel" style={{ width: "min(560px, 90%)", height: 20, marginTop: -8 }} />
      <span className="ap-skel" style={{ height: 300, borderRadius: 22 }} />
      <div className="ap-desk__cols">
        <span className="ap-skel" style={{ height: 260 }} />
        <span className="ap-skel" style={{ height: 260 }} />
      </div>
    </div>
  );
}

/**
 * The desk: where the person stands, at a glance. What needs them first (at
 * most three), then their agents at work on one floor, then their money and
 * the latest of what their agents did. A first visit gets three real steps.
 */
export default function Desk() {
  const id = useIdentity();
  const data = useAppData();
  const now = useNow();

  if (!id.address) return id.phase === "checking" ? <DeskSkeleton /> : <Welcome />;

  const { title, lede } = headline(data, now, id.kind);
  // On our demo account its agents at work are ours: their records are waited for too, so the floor does not fill in late.
  const agentsRead = data.leashes.state !== "loading" && data.hires.state !== "loading" && (!data.demo || (data.house !== null && data.house.state !== "loading"));
  const empty = agentsRead && data.leashes.state === "ok" && data.hires.state === "ok" && !data.agents.length;
  // A wallet with agents on it opens on its core: the wallet, its money and its agents at work, live.
  const core = agentsRead && data.agents.length > 0;
  const floor = !agentsRead ? (
    <span className="ap-skel" style={{ height: 520, borderRadius: 20 }} aria-label="Reading your agents" />
  ) : empty ? (
    <Office agents={[]} now={now}>
      <FirstSteps data={data} />
    </Office>
  ) : core ? (
    <WalletCore title={data.demo ? "Our agents at work on it" : id.kind === "watch" ? "Its agents at work" : "Your agents at work"} />
  ) : null;

  return (
    <div className="ap-desk">
      <header className="ap-desk__head">
        <h1 className="ap-h1">{title}</h1>
        <p className="ap-lede">{lede}</p>
      </header>
      <ViewOnly />
      {core ? null : <DeskFigures data={data} />}

      {/* With a core, it comes first: the wallet and its agents are the reason the desk exists. What needs the owner follows, and the stage marks it too. */}
      {core ? floor : null}
      {data.needs.length ? (
        <section aria-labelledby="ap-needs-h" className="ap-sec">
          <div className="ap-sec__head">
            <h2 id="ap-needs-h" className="ap-h2">
              {id.kind === "watch" ? "Needs its owner" : "Needs you"}
            </h2>
            {data.needs.length > 3 ? (
              <Link href="/app/needs" className="ap-more">
                All {data.needs.length}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : null}
          </div>
          <NeedList items={data.needs} limit={3} compact />
        </section>
      ) : null}

      {core ? null : floor}
      {data.leashes.state === "unread" ? <Unread what="Your leashes" why={data.leashes.why} onRetry={data.refresh} /> : null}
      {data.hires.state === "unread" ? <Unread what="Your hires" why={data.hires.why} onRetry={data.refresh} /> : null}
      {data.house?.state === "unread" ? <Unread what="Our agents' record" why={data.house.why} onRetry={data.refresh} /> : null}

      {/* The core already holds the money and their words; the two columns are for a desk without it. */}
      {core ? null : (
      <div className="ap-desk__cols">
        <section aria-labelledby="ap-funds-h" className="ap-card ap-card--pad ap-sec">
          <div className="ap-sec__head">
            <h2 id="ap-funds-h" className="ap-h2">
              {data.demo ? "Money on our demo account" : id.kind === "watch" ? "Money on this wallet" : "Your money"}
            </h2>
            <Link href="/app/funds" className="ap-more">
              Funds
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <Funds check={data.check} now={now} onRetry={data.refresh} escrow={data.escrow} watching={id.kind === "watch"} />
        </section>
        <section aria-labelledby="ap-latest-h" className="ap-card ap-card--pad ap-sec">
          <div className="ap-sec__head">
            <h2 id="ap-latest-h" className="ap-h2">
              Latest
            </h2>
            {data.activity.length ? (
              <Link href="/app/activity" className="ap-more">
                All activity
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : null}
          </div>
          {!agentsRead ? (
            <span className="ap-skel" style={{ height: 180 }} />
          ) : data.activity.length ? (
            <ActivityList rows={foldChecks(data.activity)} now={now} limit={5} />
          ) : (
            <p className="ap-quiet">Nothing yet. What your agents do lands here as it happens, with the transaction that proves it.</p>
          )}
        </section>
      </div>
      )}
    </div>
  );
}
