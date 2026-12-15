"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, History, Pause, Play } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useMotion } from "./Motion";
import { useIdentity } from "@/lib/identity/useIdentity";
import Agent from "@/components/characters/Agent";
import Stage from "@/components/scenes/Stage";
import { inputsOf } from "@/components/scenes/Watch";
import { needOf } from "@/lib/scenes/state";
import { BEAT_MS, type CrewRun } from "@/lib/live/crew";
import { SCENE_OF_JOB, type SceneKind } from "@/lib/scenes/words";
import { untilText } from "@/lib/view/format";
import type { YourAgent } from "@/lib/view/yours";
import type { CharacterState } from "@/components/characters/Agent";
import { useAppData, type Beat } from "./AppData";
import { useMask } from "./HideValues";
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
/** The scene an agent on the person's leash does its job in; none for a hired agent, which is not at work on their wallet. */
export function sceneOfAgent(a: YourAgent): SceneKind | null {
  return (a.kind === "leash" || a.kind === "house") && a.job ? (SCENE_OF_JOB[a.job] ?? null) : null;
}

/**
 * The agent at work in its scene, drawn from its own record: the pose its
 * turns give it, the inputs its latest turn read (a health factor against
 * its trigger, idle cash and the rate it may use), a turn that just landed
 * played once, and the slip it holds up when only its owner can unblock it.
 */
/** How long the replay of an agent's last action holds its stage: the action's own motion, then time to read what it did. */
const INTRO_MS = BEAT_MS.acting + BEAT_MS.celebrating + 3_400;

const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function AgentScene({ agent: a, kind, size, replayAsk = 0 }: { agent: YourAgent; kind: SceneKind; size: "sm" | "lg"; replayAsk?: number }) {
  const { beats, live, bnbUsd } = useAppData();
  const motion = useMotion();
  const mask = useMask();
  const reduced = !!useReducedMotion();
  // A stopped agent plays nothing: no turn lands for it, and none is shown as if it had.
  const beat = a.group === "stopped" ? undefined : beats[a.ref];
  // The scene shows now. Its last real action replays only when the person asks (the Replay button under it),
  // marked on the stage with its date, then it comes back to now.
  const [intro, setIntro] = useState<CrewRun | null>(null);
  const last = a.lastAction ?? null;
  useEffect(() => {
    if (!replayAsk || !last) return;
    setIntro(last);
    const end = window.setTimeout(() => setIntro(null), reduced || motion.paused ? 6_000 : INTRO_MS);
    return () => window.clearTimeout(end);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayAsk]);
  const playing = intro && !beat ? intro : null;
  const run = beat?.run ?? playing ?? a.leash?.runs[0] ?? a.house?.runs[0] ?? null;
  const need = !playing && a.pose === "needs-you" && run ? needOf(run) : null;
  return (
    <Stage
      agent={{ job: a.job ?? "health-factor", seed: a.tokenId ?? a.ref, house: a.ours, name: a.name, ours: a.ours }}
      kind={kind}
      inputs={inputsOf(kind, run, bnbUsd)}
      pose={a.group === "stopped" ? "asleep" : playing ? "on-duty" : (a.state?.pose ?? null)}
      beat={beat ? { beat: beat.beat, id: beat.id } : playing ? { beat: "celebrating", id: `last${playing.at}` } : null}
      need={need}
      replay={playing ? dayOf(playing.at) : null}
      size={size}
      paused={motion.paused}
      live={live === "live" && a.group !== "stopped" && !playing}
      say={
        beat && !need
          ? { text: mask(beat.reason), key: beat.id, tone: beat.beat === "failing" ? "err" : "plain" }
          : playing
            ? { text: mask(playing.reason), at: "Its last action", key: `last${playing.at}`, tone: "plain" }
            : null
      }
    />
  );
}

export function Station({ agent: a, now, slot, size = 112, i = 0 }: { agent: YourAgent; now: number | null; slot: string; size?: number; i?: number }) {
  // Its last action however far back (its runs API reads it apart from the page of turns), else the newest in that page.
  const acted = a.lastAction ? { at: a.lastAction.at, txs: a.lastAction.txs } : (a.state?.lastAction ?? null);
  const actedRun = a.lastAction ?? (acted && a.leash ? a.leash.runs.find((r) => r.at === acted.at) : null);
  const beats = useAppData().beats;
  const beat = a.group === "stopped" ? undefined : beats[a.ref];
  const mask = useMask();
  const kind = sceneOfAgent(a);
  const [replayAsk, setReplayAsk] = useState(0);
  return (
    <li className={`ap-station${kind ? " ap-station--scene" : ""}`} data-pose={a.pose} data-group={a.group} data-beat={beat?.beat} style={{ ["--i" as string]: i }}>
      {kind ? (
        // The scene names the agent and its state on its own tag; the link opens its page.
        <Link href={agentHref(a.ref)} className="ap-station__link ap-station__scene" aria-label={`${a.name}: ${a.poseWord.toLowerCase()}. Open its page`}>
          <AgentScene agent={a} kind={kind} size="sm" replayAsk={replayAsk} />
        </Link>
      ) : null}
      {kind && a.lastAction ? (
        <button type="button" className="ap-station__replay" onClick={() => setReplayAsk((n) => n + 1)}>
          <History size={14} aria-hidden="true" /> Replay its last action <span className="ap-station__when">{dayOf(a.lastAction.at)}</span>
        </button>
      ) : null}
      {kind ? null : (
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
      )}
      {beat && !kind ? (
        <p className="ap-station__why ap-station__beat" role="status" data-beat={beat.beat}>
          <span className="ap-station__beat-w">{BEAT_WORD[beat.beat]}</span> {mask(beat.reason)}
        </p>
      ) : (
        <p className="ap-station__why">{mask(a.why)}</p>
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
      {/* A scene says its last action itself when it replays it: the line is for a hired agent's plain station. */}
      {actedRun && !kind ? <p className="ap-station__did">{mask(actedRun.reason)}</p> : null}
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
  const leashed = agents.some((a) => (a.kind === "leash" || a.kind === "house") && a.group !== "stopped");
  // Whose floor it is: yours, a wallet you are watching, or our demo account.
  const { demo } = useAppData();
  const watching = useIdentity().kind === "watch";
  return (
    <section className="ap-office k-treasury" aria-labelledby="ap-office-h">
      <header className="ap-office__head">
        <div>
          {/* On our demo account the page's own title already says it: the floor's heading is for screen readers. */}
          <h2 id="ap-office-h" className={demo ? "k-sr" : "ap-office__h"}>
            {demo ? "Our agents at work on it" : watching ? "Its agents at work" : "Your agents at work"}
          </h2>
          <p className="ap-office__sub">Drawn from their own records. They move only when they act.</p>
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
        <>
          {/* The agents at work on the wallet stand in their scenes; the ones hired for a job wait beside them, smaller. */}
          {shown.some((a) => sceneOfAgent(a)) ? (
            <ul className="ap-office__floor ap-office__floor--scenes" role="list">
              {shown
                .filter((a) => sceneOfAgent(a))
                .map((a, i) => (
                  <Station key={a.ref} agent={a} now={now} slot={`of${i}`} i={i} />
                ))}
            </ul>
          ) : null}
          {shown.some((a) => !sceneOfAgent(a)) ? (
            <>
              {shown.some((a) => sceneOfAgent(a)) ? <p className="ap-office__rest-h">{demo ? "Hired by this account, between jobs" : watching ? "Hired from this wallet, between jobs" : "Hired by you, between jobs"}</p> : null}
              <ul className="ap-office__floor ap-office__floor--rest" role="list">
                {shown
                  .filter((a) => !sceneOfAgent(a))
                  .map((a, i) => (
                    <Station key={a.ref} agent={a} now={now} slot={`or${i}`} i={i + 2} size={shown.some((x) => sceneOfAgent(x)) ? 84 : 112} />
                  ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
