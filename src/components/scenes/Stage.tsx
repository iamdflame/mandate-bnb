"use client";

import "@/styles/scenes.css";
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType, type LazyExoticComponent } from "react";
import { useReducedMotion } from "motion/react";
import { claimSlot, SLOT_PRIORITY } from "@/components/characters/clock";
import type { CrewBeat, CrewPose } from "@/lib/live/crew";
import { sceneMoment, type SceneNeed, type SceneState } from "@/lib/scenes/state";
import { courierSays, gridSays, guardSays, keeperSays, SCENE_OF_JOB, STATE_WORD } from "@/lib/scenes/words";
import type { CourierInputs, GridInputs, GuardInputs, KeeperInputs, SceneAgent, SceneInputs, SceneKind, SceneProps } from "./contract";
import { loaderOf, RENDERERS } from "./registry";
import Bubble from "./Bubble";

/**
 * A stage: one agent doing its job on the Treasury ground.
 *
 * It decides what the scene shows (lib/scenes/state: the agent's pose, the
 * beat a newly landed run plays, needs-you above all), whether the scene may
 * move (a slot from characters/clock, the reader's motion setting, Pause),
 * and what it says: a spoken label written from the same inputs, the state
 * in its tag, and the run's own reason in a bubble. The scene itself is
 * loaded only when a stage of its kind is on the page (registry.ts).
 */

const scenes = new Map<SceneKind, LazyExoticComponent<ComponentType<SceneProps>>>();
function sceneOf(kind: SceneKind) {
  let s = scenes.get(kind);
  if (!s) {
    const r = RENDERERS[kind];
    s = r.kind === "rive" ? lazy(() => import("./RiveScene")) : lazy(loaderOf(kind));
    scenes.set(kind, s);
  }
  return s;
}

export interface StageSay {
  text: string;
  /** When it said it, already written for people ("5 min ago"). */
  at?: string | null;
  tone?: "plain" | "warn" | "err";
  /** A new key pops the bubble in again. */
  key?: string | number;
}

export interface StageProps<K extends SceneKind = SceneKind> {
  agent: SceneAgent & { ours?: boolean };
  /** Which scene; by default the one for the agent's job. */
  kind?: K;
  inputs: SceneInputs[K];
  /** Its pose from the crew reducer (lib/live/crew); null when its record was not read. */
  pose: CrewPose | null;
  /** The beat a newly landed run plays once; a new id plays it again. */
  beat?: { beat: CrewBeat; id: number | string } | null;
  /** A limit it would cross: it holds up a slip, and this outranks everything. */
  need?: SceneNeed | null;
  /** Draw this state instead of the pose's (the lab, a still). */
  state?: SceneState;
  /** With `state`: a key that plays its one-off. */
  play?: string | null;
  size?: "sm" | "lg";
  /** Held still by the reader (Narration's Pause). */
  paused?: boolean;
  /** Fed live from the stream: the tag wears the seal's green. */
  live?: boolean;
  /** The run's own recorded reason, in a bubble by its head. */
  say?: StageSay | null;
  /** A past turn on the stage, not now: said on the stage itself ("Replay, 23 Sept"), so the scene is never read as the present. */
  replay?: string | null;
  className?: string;
}

const TONE: Record<SceneState, "live" | "warn" | "err" | "need" | "dim" | "plain"> = {
  idle: "plain",
  asleep: "dim",
  alarmed: "warn",
  failing: "err",
  checking: "plain",
  acting: "plain",
  celebrating: "plain",
  "needs-you": "need",
};

function spoken(kind: SceneKind, who: { name: string; ours?: boolean }, state: SceneState, inputs: unknown, need: string | null) {
  if (kind === "guard") return guardSays(who, state, inputs as GuardInputs, need);
  if (kind === "keeper") return keeperSays(who, state, inputs as KeeperInputs, need);
  if (kind === "courier") return courierSays(who, state, inputs as CourierInputs, need);
  return gridSays(who, state, inputs as GridInputs, need);
}

export default function Stage<K extends SceneKind>(props: StageProps<K>) {
  const kind = (props.kind ?? SCENE_OF_JOB[props.agent.job] ?? "guard") as SceneKind;
  const size = props.size ?? "sm";
  const reduced = !!useReducedMotion();

  // A beat is held here for its whole length, even after the stream drops it.
  const [held, setHeld] = useState<{ beat: CrewBeat; id: number | string; start: number } | null>(null);
  const beatId = props.beat?.id;
  useEffect(() => {
    if (!props.beat) return;
    const b = props.beat;
    setHeld((cur) => (cur && cur.id === b.id ? cur : { beat: b.beat, id: b.id, start: Date.now() }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beatId]);
  const [, tick] = useState(0);

  const pose = props.pose ?? "on-duty";
  const moment = props.state
    ? { state: props.state, play: props.play ?? null, next: null }
    : sceneMoment({ pose, need: props.need, beat: held, elapsedMs: held ? Date.now() - held.start : 0 });
  useEffect(() => {
    if (moment.next === null) {
      if (held && !moment.play) setHeld(null);
      return;
    }
    const t = window.setTimeout(() => tick((n) => n + 1), moment.next + 16);
    return () => window.clearTimeout(t);
  }, [moment.play, moment.next, held]);

  // One of the few moving slots: needs-you first, then a run playing, then an alert.
  const priority =
    moment.state === "needs-you" ? SLOT_PRIORITY.needsYou : moment.play ? SLOT_PRIORITY.beat : moment.state === "alarmed" || moment.state === "failing" ? SLOT_PRIORITY.alert : SLOT_PRIORITY.rest;
  const sceneRef = useRef<HTMLDivElement>(null);
  const slot = useRef<ReturnType<typeof claimSlot> | null>(null);
  const [slotted, setSlotted] = useState(false);
  useEffect(() => {
    const el = sceneRef.current;
    if (!el) return;
    const s = claimSlot(el, priority, setSlotted);
    slot.current = s;
    return () => {
      s.release();
      slot.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => slot.current?.setPriority(priority), [priority]);
  const moving = slotted && !props.paused;

  const Scene = sceneOf(kind);
  const need = moment.state === "needs-you" ? (props.need?.limit ?? null) : null;
  const who = { name: props.agent.name, ours: props.agent.ours };
  const label = props.pose === null && !props.state ? `${props.agent.name}${props.agent.ours ? ", ours" : ""}: its record was not read just now.` : spoken(kind, who, moment.state, props.inputs, need);
  const tone = TONE[moment.state];
  const word = props.pose === null && !props.state ? "Not read" : STATE_WORD[moment.state];

  return (
    <div className={`sc-stage${props.className ? ` ${props.className}` : ""}`} data-size={size} data-kind={kind}>
      <div
        ref={sceneRef}
        className="sc-scene"
        role="img"
        aria-label={label}
        data-state={moment.state}
        data-replay={props.replay ? "" : undefined}
        data-moving={moving ? "" : undefined}
        data-play={moment.play ? "" : undefined}
      >
        <Suspense fallback={null}>
          <Scene kind={kind} agent={props.agent} state={moment.state} inputs={props.inputs} play={moment.play} moving={moving} reduced={reduced} size={size} need={need} />
        </Suspense>
        <p className="sc-tag" aria-hidden="true">
          <span className="sc-tag__name">{props.agent.name}</span>
          {props.agent.ours ? <span className="sc-tag__ours">Ours</span> : null}
          <span className="sc-tag__state" data-tone={props.replay ? "replay" : props.live && tone === "plain" ? "live" : tone}>
            {props.replay ? `Replay, ${props.replay}` : word}
          </span>
        </p>
        {props.replay ? (
          <p className="sc-replay-mark" aria-hidden="true">
            Replay, {props.replay}
          </p>
        ) : null}
      </div>
      {props.say ? (
        <div className="sc-say">
          <Bubble key={props.say.key ?? props.say.text} text={props.say.text} at={props.say.at} tone={props.say.tone} fresh={!reduced} />
        </div>
      ) : null}
    </div>
  );
}
