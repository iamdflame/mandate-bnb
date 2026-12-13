"use client";

import "@/styles/live.css";
import { useEffect, useState } from "react";
import Link from "next/link";
import Agent, { type CharacterState } from "@/components/characters/Agent";
import { useLive, type LiveRun } from "@/lib/live/useLive";
import type { CrewBeat, CrewState } from "@/lib/live/crew";

/** Our four, by the slug their runs are recorded under. */
const CREW: { slug: string; id: string; name: string; job: string; watches: string }[] = [
  { slug: "guard-1", id: "344123", name: "Guard-1", job: "health-factor", watches: "a Venus loan" },
  { slug: "range-1", id: "344119", name: "Range-1", job: "rebalancing", watches: "a PancakeSwap position" },
  { slug: "yield-1", id: "344122", name: "Yield-1", job: "yield-optimisation", watches: "idle USDT" },
  { slug: "grid-1", id: "344121", name: "Grid-1", job: "grid-trading", watches: "a WBNB/USDT grid" },
];

const POSE_WORD: Record<CrewState["pose"], string> = { "on-duty": "On duty", alarmed: "Alarm", failed: "Failed", asleep: "Asleep" };

/** How a pose and the beat playing on it are drawn: a beat shows once, then the pose returns. */
function drawn(pose: CrewState["pose"], beat: CrewBeat | undefined): CharacterState {
  if (beat === "acting") return "working";
  if (beat === "celebrating") return "delivered";
  if (beat === "failing") return "failed";
  return pose === "asleep" ? "dozing" : pose === "failed" ? "failed" : "awake";
}

const short = (tx: string) => `${tx.slice(0, 6)}…${tx.slice(-4)}`;
const sinceText = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};
const dayText = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** A ring that empties towards the agent's next look on its clock. */
function CheckRing({ last, next, now, label }: { last: string | null; next: string | null; now: number; label: string }) {
  if (!last || !next) return null;
  const span = Math.max(1, Date.parse(next) - Date.parse(last));
  const left = Date.parse(next) - now;
  const done = Math.min(1, Math.max(0, 1 - left / span));
  const r = 15;
  const c = 2 * Math.PI * r;
  const mins = Math.ceil(left / 60_000);
  return (
    <span className="lv-ring" title={`${label}'s clock gives it a turn on a schedule; the scheduler ticks every 5 min`}>
      <svg viewBox="0 0 36 36" aria-hidden="true" focusable="false">
        <circle cx="18" cy="18" r={r} className="lv-ring__track" />
        <circle cx="18" cy="18" r={r} className="lv-ring__fill" strokeDasharray={c} strokeDashoffset={c * (1 - done)} />
      </svg>
      <span className="lv-ring__t k-num">{left <= 0 ? "due" : mins < 60 ? `in ${mins} min` : `in ${Math.round(mins / 60)} h`}</span>
    </span>
  );
}

/**
 * Our agents at work, live: each one's face in the pose its own record shows,
 * why, when it looks next, and what it last did; under them, every turn as it
 * lands. A new turn plays once on the face (lib/live/crew), and under reduced
 * motion it is a highlighted row instead.
 */
export default function CrewBoard({ initial }: { initial: Record<string, CrewState> | null }) {
  const live = useLive();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const crew = Object.keys(live.crew).length ? live.crew : (initial ?? {});
  const status = live.status === "live" ? "live" : live.status === "unavailable" ? "unavailable" : live.status === "idle" ? "connecting" : live.status;

  return (
    <section className="lv" aria-labelledby="lv-h">
      <div className="lv__head">
        <h2 className="k-h3" id="lv-h">
          Our agents, on duty now
        </h2>
        <p className="k-src lv__status" data-status={status} aria-live="polite">
          <span className={`k-dot ${status === "live" ? "k-dot--live" : status === "unavailable" ? "k-dot--warn" : ""}`} aria-hidden="true" />
          {status === "live" ? "Live: each turn shows as it lands" : status === "unavailable" ? "Their record could not be read just now" : status === "reconnecting" ? "Reconnecting" : "Connecting"}
        </p>
      </div>
      <p className="k-small lv__note">Ours, acting on our own demo account through sessions its owner granted. Each turn is from their own run record.</p>

      <ul className="lv__crew">
        {CREW.map((a) => {
          const s = crew[a.slug];
          const beat = live.beats[a.slug]?.beat;
          const tx = s?.lastAction?.txs[0]?.tx ?? null;
          return (
            <li key={a.slug} className="lv-st" data-job={a.job} data-pose={s?.pose ?? "unknown"} data-beat={beat}>
              <Link href={`/agents/${a.id}`} className="lv-st__face" aria-label={`${a.name}, ${s ? POSE_WORD[s.pose].toLowerCase() : "not read"}`}>
                <Agent job={a.job} seed={a.id} house size={88} state={s ? drawn(s.pose, beat) : "dozing"} slot={`lv${a.slug}`} />
              </Link>
              <div className="lv-st__body">
                <p className="lv-st__top">
                  <span className="lv-st__name">{a.name}</span>
                  <span className="lv-st__pose">{s ? (s.late ? "Late" : POSE_WORD[s.pose]) : "Not read"}</span>
                </p>
                <p className="lv-st__why">{s?.why ?? "Its record could not be read just now."}</p>
                <p className="lv-st__meta">
                  <span>Watches {a.watches}</span>
                  {s && s.pose !== "asleep" ? <CheckRing last={s.lastAt} next={s.nextDue} now={now} label={a.name} /> : null}
                </p>
                <p className="lv-st__act k-src">
                  {s?.lastAction ? (
                    <>
                      Last acted {dayText(s.lastAction.at)}
                      {tx ? (
                        <a className="k-mono" href={`https://bscscan.com/tx/${tx}`} target="_blank" rel="noreferrer">
                          {short(tx)}
                        </a>
                      ) : null}
                    </>
                  ) : s && (s.pose === "on-duty" || s.pose === "alarmed") ? (
                    // Said only of an agent at work: a paused one may have acted outside this record.
                    "No action on this record yet"
                  ) : null}
                </p>
              </div>
            </li>
          );
        })}
      </ul>

      <ol className="lv__feed" aria-label="Their latest turns, newest first">
        {live.runs.slice(0, 8).map((r: LiveRun) => {
          const a = CREW.find((x) => x.slug === r.slug);
          const tx = r.run.txs[0]?.tx ?? null;
          const fresh = live.beats[r.slug]?.id === r.id;
          return (
            <li key={r.id} className="lv-row" data-outcome={r.run.outcome} data-fresh={fresh ? "1" : undefined}>
              <span className="lv-row__who">{a?.name ?? r.slug}</span>
              <span className="lv-row__what">{r.run.reason}</span>
              <span className="lv-row__at k-num">{sinceText(r.run.at, now)}</span>
              {tx ? (
                <a className="lv-row__tx k-mono" href={`https://bscscan.com/tx/${tx}`} target="_blank" rel="noreferrer">
                  {short(tx)}
                </a>
              ) : null}
            </li>
          );
        })}
        {!live.runs.length && status === "live" ? <li className="lv-row lv-row--empty">No turn has landed since you opened the page; each one shows here as it does.</li> : null}
      </ol>
    </section>
  );
}
