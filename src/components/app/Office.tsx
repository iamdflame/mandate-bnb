"use client";

import Link from "next/link";
import { ArrowRight, Pause, Play } from "lucide-react";
import { useMotion } from "./Motion";
import Agent from "@/components/characters/Agent";
import { untilText } from "@/lib/view/format";
import type { YourAgent } from "@/lib/view/yours";
import type { CharacterState } from "@/components/characters/Agent";
import { useAppData, type Beat } from "./AppData";
import { Since, TxLink, drawnOf } from "./parts";

/** How a beat draws the agent while it plays: at work, delivered, failed; a look keeps its pose. */
function drawnInBeat(a: YourAgent, beat: Beat | undefined): CharacterState {
  if (beat?.beat === "acting") return "working";
  if (beat?.beat === "celebrating") return "delivered";
  if (beat?.beat === "failing") return "failed";
  return drawnOf(a);
}

/** The word for a turn that just landed, said once over its own reason. */
const BEAT_WORD: Record<Beat["beat"], string> = { checking: "Just looked", acting: "Acting now", celebrating: "Just acted", failing: "Just failed" };

/** Where a person's agent lives in the app. */
export const agentHref = (ref: string) => `/app/agents/${encodeURIComponent(ref)}`;

/**
 * One agent at its station: its face in the pose its own record shows, what
 * it is doing in one sentence, when it looks next, and the last thing it did
 * with the transaction that proves it. Between turns only breathing moves.
 */
export function Station({ agent: a, now, slot, size = 112, i = 0 }: { agent: YourAgent; now: number | null; slot: string; size?: number; i?: number }) {
  const acted = a.state?.lastAction ?? null;
  const actedRun = acted && a.leash ? a.leash.runs.find((r) => r.at === acted.at) : null;
  const beat = useAppData().beats[a.ref];
  return (
    <li className="ap-station" data-pose={a.pose} data-group={a.group} data-beat={beat?.beat} style={{ ["--i" as string]: i }}>
      <Link href={agentHref(a.ref)} className="ap-station__link">
        <span className="ap-station__stage">
          <Agent job={a.job} seed={a.tokenId ?? a.ref} house={a.ours} size={size} state={drawnInBeat(a, beat)} slot={slot} />
        </span>
        <span className="ap-station__id">
          <span className="ap-station__name">{a.name}</span>
          <span className="ap-pose" data-pose={a.group === "stopped" ? "stopped" : a.pose}>
            <span className="ap-pose__dot" aria-hidden="true" />
            {a.poseWord}
          </span>
        </span>
      </Link>
      {beat ? (
        <p className="ap-station__why ap-station__beat" role="status" data-beat={beat.beat}>
          <span className="ap-station__beat-w">{BEAT_WORD[beat.beat]}</span> {beat.reason}
        </p>
      ) : (
        <p className="ap-station__why">{a.why}</p>
      )}
      <dl className="ap-station__facts">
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
              <Since iso={acted.at} now={now} />
              {acted.txs[0] ? <TxLink tx={acted.txs[0].tx} label="tx" /> : null}
            </dd>
          </div>
        ) : a.lastAt ? (
          <div>
            <dt>{a.kind === "hire" ? "Last hired" : "Last look"}</dt>
            <dd>
              <Since iso={a.lastAt} now={now} />
            </dd>
          </div>
        ) : null}
      </dl>
      {actedRun ? <p className="ap-station__did">{actedRun.reason}</p> : null}
    </li>
  );
}

/**
 * Your agents at work, together on one floor (the Pixel Agents office, for
 * agents that hold money): every agent on your leash or hired by you, each at
 * its station. The floor is the Treasury ground, the one deep green surface.
 */
/** Whether a turn reaches the desk as it lands, said plainly; nothing claims live that is not. */
const LIVE_WORD: Record<string, string> = { live: "Live: a turn lands here as it happens", connecting: "Connecting", reconnecting: "Reconnecting", unavailable: "Not live just now: read every minute" };

export default function Office({ agents, now, limit, children }: { agents: YourAgent[]; now: number | null; limit?: number; children?: React.ReactNode }) {
  const shown = limit ? agents.slice(0, limit) : agents;
  const more = agents.length - shown.length;
  const { live } = useAppData();
  const motion = useMotion();
  const leashed = agents.some((a) => a.kind === "leash" && a.group !== "stopped");
  return (
    <section className="ap-office k-treasury" aria-labelledby="ap-office-h">
      <header className="ap-office__head">
        <div>
          <h2 id="ap-office-h" className="ap-office__h">
            Your agents at work
          </h2>
          <p className="ap-office__sub">Each drawn as its own record stands. They move when they act, and only then.</p>
          {leashed && LIVE_WORD[live] ? (
            <p className="ap-live" data-status={live}>
              {LIVE_WORD[live]}
            </p>
          ) : null}
        </div>
        <div className="ap-office__tools">
          {agents.length ? (
            <button type="button" className="k-btn k-btn--sm k-btn--ghost" aria-pressed={motion.paused} onClick={motion.toggle}>
              {motion.paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
              {motion.paused ? "Play motion" : "Pause motion"}
            </button>
          ) : null}
          {more > 0 ? (
            <Link href="/app/agents" className="k-btn k-btn--sm ap-office__all">
              All {agents.length}
              <ArrowRight size={15} className="k-btn__go" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </header>
      {children ?? (
        <ul className="ap-office__floor" role="list">
          {shown.map((a, i) => (
            <Station key={a.ref} agent={a} now={now} slot={`of${i}`} i={i} />
          ))}
        </ul>
      )}
    </section>
  );
}
