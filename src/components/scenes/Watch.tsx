"use client";

import { useEffect, useState } from "react";
import { beatOf, crewState, type CrewBeat, type CrewPose, type CrewRun } from "@/lib/live/crew";
import { needOf } from "@/lib/scenes/state";
import { courierInputsOf, guardInputsOf, keeperInputsOf, type GridInputs } from "@/lib/scenes/inputs";
import { SCENE_OF_JOB } from "@/lib/scenes/words";
import type { SceneAgent, SceneInputs, SceneKind } from "./contract";
import Stage from "./Stage";
import Narration from "./Narration";

export interface WatchRun extends CrewRun {
  id: string | number;
}

const NO_GRID: GridInputs = { price: null, levels: [], filled: [] };

/** A scene's inputs from one of the agent's runs (lib/scenes/inputs). */
export function inputsOf<K extends SceneKind>(kind: K, run: CrewRun | null): SceneInputs[K] {
  if (kind === "guard") return guardInputsOf(run) as SceneInputs[K];
  if (kind === "keeper") return keeperInputsOf(run) as SceneInputs[K];
  if (kind === "courier") return courierInputsOf(run) as SceneInputs[K];
  return NO_GRID as SceneInputs[K];
}

const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 1 ? "Just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

/**
 * One agent, watched: its stage, the reason it gave for its last turn, and
 * the narration of its turns with Pause and a replay scrubber. Live, the
 * stage plays each run as it lands (pose and beat from lib/live). Replaying,
 * it is fed an older run: the pose its record held then and the beat that
 * run played, so a replayed repay plays exactly as it did.
 */
export default function Watch({
  agent,
  runs,
  pose,
  beat,
  size = "lg",
  live = false,
  holdStill = false,
}: {
  agent: SceneAgent & { ours?: boolean };
  /** Its runs, newest first. */
  runs: WatchRun[];
  /** Its pose now (lib/live/crew crewState); null when its record was not read. */
  pose: CrewPose | null;
  /** The beat a run that just landed plays (lib/live/useLive beats). */
  beat?: { beat: CrewBeat; id: number | string } | null;
  size?: "sm" | "lg";
  live?: boolean;
  /** Held still from outside, as the app's own Pause motion does; its own Pause still works. */
  holdStill?: boolean;
}) {
  const [paused, setPaused] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const kind = SCENE_OF_JOB[agent.job] ?? "guard";
  const run = runs[sel ?? 0] ?? null;
  const need = run ? needOf(run) : null;
  const then = sel !== null && run ? crewState({ slug: "", cadenceMin: null, paused: null, runs: runs.slice(sel), now: Date.parse(run.at) || 0 }).pose : null;
  const replayBeat = sel !== null && run ? beatOf(run) : null;

  return (
    <div className="sc-watch">
      <Stage
        agent={agent}
        kind={kind}
        inputs={inputsOf(kind, run)}
        pose={sel !== null ? then : pose}
        beat={sel !== null ? (replayBeat && run ? { beat: replayBeat, id: `replay${run.id}` } : null) : beat}
        need={need}
        size={size}
        paused={paused || holdStill}
        live={live && sel === null}
        // With a slip up, the slip names the limit and the narration has the whole sentence: the bubble steps aside rather than cover it.
        say={run && !need ? { text: run.reason, at: ago(run.at, now), key: `${sel ?? "now"}${run.id}`, tone: run.outcome === "failed" ? "err" : "plain" } : null}
      />
      <Narration runs={runs} selected={sel} onSelect={setSel} paused={paused} onPause={setPaused} fresh={sel === null ? (beat?.id ?? null) : null} now={now} />
    </div>
  );
}
