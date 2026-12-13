"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import Agent from "@/components/characters/Agent";
import { untilText, whenUtc } from "@/lib/view/format";
import { amountText, dollarText } from "@/lib/view/desk";
import { addressUrl } from "@/lib/chain/deployments";
import { agentByRef, foldChecks, rowIsOf, type HireIn, type YourAgent } from "@/lib/view/yours";
import { useIdentity } from "@/lib/identity/useIdentity";
import Watch from "@/components/scenes/Watch";
import { useAppData } from "./AppData";
import ActivityList from "./ActivityList";
import { useMotion } from "./Motion";
import { sceneOfAgent } from "./Office";
import { Val } from "./HideValues";
import Known from "./Known";
import { Since, TxLink, Unread, drawnOf, useNow } from "./parts";

const HIRE_WORD: Record<string, string> = { "paid-call": "Paid call", "market-job": "Job with capital", "escrow-job": "Escrowed job" };

/** What became of a hire, as its record says it. */
function hireDone(h: HireIn): string {
  if (h.kind === "paid-call") return h.completed ? "It answered." : "It did not answer.";
  if (h.kind === "market-job") return h.completed ? "It ran its full term." : "Not finished.";
  return h.completed ? "It delivered." : "Not delivered.";
}

/**
 * Every hire of this agent from the wallet, one receipt each: what kind, what
 * became of it, what it held, and where to check it. A job on the market
 * contract has no time on record, so it is named by its job number instead.
 */
function HireReceipts({ hires, now }: { hires: HireIn[]; now: number | null }) {
  if (!hires.length) return <p className="ap-quiet">No hire on record yet.</p>;
  const sorted = [...hires].sort((x, y) => Date.parse(y.at ?? "0") - Date.parse(x.at ?? "0"));
  return (
    <ol className="ap-receipts" role="list">
      {sorted.map((h, i) => {
        const amount = h.amount ? amountText(h.amount, h.asset) : null;
        return (
          <li key={`${h.kind}.${h.tx ?? h.jobId ?? i}.${h.contract ?? ""}`} className="ap-receipt">
            <div className="ap-receipt__main">
              <p className="ap-receipt__t">
                {HIRE_WORD[h.kind] ?? "Hire"}
                {h.jobId ? <span className="ap-receipt__id k-num">Job #{h.jobId}</span> : null}
              </p>
              <p className="ap-receipt__d">{hireDone(h)}</p>
            </div>
            <div className="ap-receipt__side">
              {amount ? (
                <span className="ap-act__amt">
                  <Val>{amount.main}</Val>
                  {amount.token ? <span className="ap-act__tok">{amount.token}</span> : null}
                </span>
              ) : null}
              {h.at ? (
                <span className="ap-act__when">
                  <Since iso={h.at} now={now} />
                </span>
              ) : null}
              {h.tx ? (
                <TxLink tx={h.tx} />
              ) : h.contract ? (
                <a className="ap-tx" href={addressUrl(h.contract)} target="_blank" rel="noreferrer">
                  Its contract <ExternalLink size={12} aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** What the agent is to the person, in one line, as its record stands. */
function ledeOf(a: YourAgent | null): string {
  if (!a) return "One of your agents.";
  if (a.kind === "hire") return "Hired by you, one job at a time.";
  if (a.kind === "house") return a.house?.paused ? "Ours, paused by us: it does not act on our demo account until we resume it." : "Ours, at work on our demo account through sessions its owner granted.";
  if (a.group !== "stopped") return "On your leash: it acts on your wallet within the limits you signed.";
  return a.leash?.revoked ? "Its leash was revoked: it no longer acts on your wallet." : "Its leash ended: it no longer acts on your wallet.";
}

/**
 * One of the person's agents: its stage (the Treasury ground, its face in the
 * pose its record shows, what it is doing and when it looks next), its limits
 * when it is on their leash, and every turn it took or hire they made.
 */
export default function AgentDetail({ agentRef }: { agentRef: string }) {
  const data = useAppData();
  const now = useNow();
  const a = agentByRef(data.agents, agentRef);
  const read = data.leashes.state !== "loading" && data.hires.state !== "loading";
  const rows = a ? data.activity.filter((r) => rowIsOf(a, r)) : [];
  const acted = a?.lastAction ? { at: a.lastAction.at, txs: a.lastAction.txs } : (a?.state?.lastAction ?? null);
  const motion = useMotion();
  const watching = useIdentity().kind === "watch";
  const kind = a ? sceneOfAgent(a) : null;
  const beat = a ? data.beats[a.ref] : undefined;

  return (
    <Known title={a?.name ?? "Agent"} lede={ledeOf(a)}>
      <Link href="/app/agents" className="ap-back">
        <ArrowLeft size={15} aria-hidden="true" /> All agents
      </Link>
      {!read ? (
        <span className="ap-skel" style={{ height: 280, borderRadius: 22 }} aria-label="Reading this agent" />
      ) : !a ? (
        data.leashes.state === "unread" || data.hires.state === "unread" ? (
          <Unread what="Your agents" why="So we cannot say whether this one is yours." onRetry={data.refresh} />
        ) : (
          <div className="ap-calm">
            <p className="ap-card__h">This agent is not on this wallet</p>
            <p className="ap-src">It holds no leash here and was not hired from it.</p>
          </div>
        )
      ) : (
        <>
          {kind && (a.leash || a.house) ? (
            // Its scene, fed its own turns: live as they land, or any earlier one replayed from the scrubber.
            <section className="ap-scene-watch" aria-label={`${a.name} at work`}>
              <Watch
                agent={{ job: a.job ?? "health-factor", seed: a.tokenId ?? a.ref, house: a.ours, name: a.name, ours: a.ours }}
                runs={(a.leash?.runs ?? a.house?.runs ?? []).map((r) => ({ ...r, id: r.at }))}
                lastAction={a.lastAction ? { ...a.lastAction, id: `last.${a.lastAction.at}` } : null}
                bnbUsd={data.bnbUsd}
                pose={a.group === "stopped" ? "asleep" : (a.state?.pose ?? null)}
                beat={beat ? { beat: beat.beat, id: beat.id } : null}
                size="lg"
                live={data.live === "live" && a.group !== "stopped"}
                holdStill={motion.paused}
              />
            </section>
          ) : null}
          <section className={kind ? "ap-card ap-card--pad ap-stage ap-stage--facts" : "ap-stage k-treasury"} aria-label={kind ? `${a.name}: its limits` : `${a.name} at work`}>
            {kind ? null : (
              <div className="ap-stage__actor">
                <Agent job={a.job} seed={a.tokenId ?? a.ref} house={a.ours} size={196} state={drawnOf(a)} slot="detail" label={`${a.name}, ${a.poseWord.toLowerCase()}`} />
              </div>
            )}
            <div className="ap-stage__copy">
              <span className="ap-pose" data-pose={a.group === "stopped" ? "stopped" : a.pose}>
                <span className="ap-pose__dot" aria-hidden="true" />
                {a.poseWord}
              </span>
              {/* With its scene above, the scene's bubble and narration say this already. */}
              {kind ? null : <p className="ap-stage__why">{a.why}</p>}
              <dl className="ap-stage__facts">
                {a.nextDue && now ? (
                  <div>
                    <dt>Next look</dt>
                    <dd className="k-num">{untilText(a.nextDue, now)}</dd>
                  </div>
                ) : null}
                {acted ? (
                  <div>
                    <dt>Last acted</dt>
                    <dd>
                      <Since iso={acted.at} now={now} /> {acted.txs[0] ? <TxLink tx={acted.txs[0].tx} label="tx" /> : null}
                    </dd>
                  </div>
                ) : null}
                {a.leash ? (
                  <>
                    <div>
                      <dt>Daily limit</dt>
                      <dd className="k-num">
                        <Val>{dollarText(Number(a.leash.dailyUsdt))}</Val>
                      </dd>
                    </div>
                    <div>
                      <dt>{a.leash.revoked ? "Revoked" : now && a.leash.expiry * 1000 <= now ? "Ended" : "Leash ends"}</dt>
                      <dd>{whenUtc(new Date(a.leash.expiry * 1000).toISOString())}</dd>
                    </div>
                  </>
                ) : a.hires ? (
                  <div>
                    <dt>Hired</dt>
                    <dd className="k-num">{a.hires.count === 1 ? "Once" : `${a.hires.count} times`}</dd>
                  </div>
                ) : null}
              </dl>
              <div className="k-row" style={{ ["--gap" as string]: "8px" }}>
                {a.kind === "leash" && a.group !== "stopped" ? (
                  <Link href={`/leash?agent=${a.slug}`} className="k-btn k-btn--sm">
                    Change or revoke its leash
                  </Link>
                ) : null}
                {a.kind === "leash" && a.group === "stopped" ? (
                  <Link href={`/leash?agent=${a.slug}`} className="k-btn k-btn--sm k-btn--primary">
                    Leash it again
                    <ArrowRight size={15} className="k-btn__go" aria-hidden="true" />
                  </Link>
                ) : null}
                {a.tokenId ? (
                  <Link href={`/agents/${a.tokenId}`} className="k-btn k-btn--sm k-btn--ghost">
                    {a.kind === "hire" ? "Hire it again" : "Its public page"}
                  </Link>
                ) : null}
              </div>
            </div>
          </section>
          <section className="ap-sec" aria-labelledby="ap-turns-h">
            <div className="ap-sec__head">
              <h2 id="ap-turns-h" className="ap-h2">
                {a.kind === "hire" ? (watching ? "Hires from this wallet" : "Your hires") : "Its turns"}
              </h2>
            </div>
            <div className="ap-card ap-card--pad">
              {a.kind === "hire" ? (
                <HireReceipts hires={data.hires.state === "ok" ? data.hires.data.filter((h) => !h.sponsored && h.agentId === a.tokenId) : []} now={now} />
              ) : rows.length ? (
                <ActivityList rows={foldChecks(rows)} now={now} />
              ) : (
                <p className="ap-quiet">No turn on record yet.</p>
              )}
            </div>
          </section>
        </>
      )}
    </Known>
  );
}
