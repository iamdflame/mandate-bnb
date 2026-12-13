"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { BEAT_MS, beatOf, crewState, type CrewBeat, type CrewPose, type CrewRun } from "@/lib/live/crew";
import { needOf } from "@/lib/scenes/state";
import { courierInputsOf, guardInputsOf, keeperInputsOf, type GridInputs } from "@/lib/scenes/inputs";
import { SCENE_OF_JOB } from "@/lib/scenes/words";
import type { SceneAgent, SceneInputs, SceneKind } from "./contract";
import Stage from "./Stage";
import Narration, { Scrubber } from "./Narration";
import { useMask } from "@/components/app/HideValues";

export interface WatchRun extends CrewRun {
  id: string | number;
}

const NO_GRID: GridInputs = { price: null, levels: [], filled: [] };

/**
 * A scene's inputs from one of the agent's runs (lib/scenes/inputs). The grid
 * keeps no runs of its own while it is paused, so it is given the BNB price
 * the page already read elsewhere (another agent's turn, the wallet check)
 * rather than drawn without one.
 */
export function inputsOf<K extends SceneKind>(kind: K, run: CrewRun | null, bnbUsd: number | null = null): SceneInputs[K] {
  if (kind === "guard") return guardInputsOf(run) as SceneInputs[K];
  if (kind === "keeper") return keeperInputsOf(run) as SceneInputs[K];
  if (kind === "courier") return courierInputsOf(run) as SceneInputs[K];
  return (bnbUsd !== null && Number.isFinite(bnbUsd) ? { ...NO_GRID, price: bnbUsd } : NO_GRID) as SceneInputs[K];
}

/** The BNB price in USDT a keeper's turn read, for the scenes that read none themselves. */
export function bnbOfRun(run: CrewRun | null): number | null {
  return run ? keeperInputsOf(run).price : null;
}

const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 1 ? "Just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** How long the replay of its last action holds the stage: the action's own motion, then long enough to read what it did. */
const INTRO_MS = BEAT_MS.acting + 4_200;

/**
 * One agent, watched: its stage with the replay scrubber right under it,
 * the reason it gave for its last turn, and the narration of its turns
 * (identical turns folded into one line) with Pause.
 *
 * Live, the stage plays each run as it lands (pose and beat from lib/live).
 * Replaying, it is fed an older run: the pose its record held then and the
 * beat that run played, so a replayed repay plays exactly as it did. When
 * its newest turns found nothing to do, the stage opens by replaying its
 * last real action once, said as a replay with its date, then comes back to
 * now: a quiet agent still shows the work it does.
 */
export default function Watch({
  agent,
  runs,
  pose,
  beat,
  lastAction = null,
  bnbUsd = null,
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
  /** Its newest turn that sent something, however far back: replayed once on open when its newest turns did nothing. */
  lastAction?: WatchRun | null;
  /** The BNB price the page read elsewhere, for a scene that read none itself (inputsOf). */
  bnbUsd?: number | null;
  size?: "sm" | "lg";
  live?: boolean;
  /** Held still from outside, as the app's own Pause motion does; its own Pause still works. */
  holdStill?: boolean;
}) {
  const reduced = !!useReducedMotion();
  const mask = useMask();
  const [paused, setPaused] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [intro, setIntro] = useState<WatchRun | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  // On a phone the large stage's labels would draw under 8 px: it takes the compact layout, drawn for small screens.
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 640px)");
    const on = () => setNarrow(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  // On open: its last action, replayed once, unless the newest turn is that action already or the reader holds motion still.
  const introId = lastAction?.id ?? null;
  const newestActed = runs[0] ? runs[0].outcome === "acted" || runs[0].outcome === "partial" : false;
  useEffect(() => {
    if (!lastAction || newestActed || holdStill || reduced) return;
    setIntro(lastAction);
    const t = window.setTimeout(() => setIntro(null), INTRO_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introId]);
  const replayLast = () => {
    if (!lastAction) return;
    setSel(null);
    setIntro({ ...lastAction, id: `${lastAction.id}.${Date.now()}` });
    window.setTimeout(() => setIntro((cur) => (cur && String(cur.id).startsWith(`${lastAction.id}.`) ? null : cur)), INTRO_MS);
  };
  const pick = (i: number | null) => {
    setIntro(null);
    setSel(i);
  };

  const kind = SCENE_OF_JOB[agent.job] ?? "guard";
  const run = intro ?? runs[sel ?? 0] ?? null;
  const replaying = intro !== null || sel !== null;
  const need = run && !intro ? needOf(run) : null;
  const then = intro ? "on-duty" : sel !== null && run ? crewState({ slug: "", cadenceMin: null, paused: null, runs: runs.slice(sel), now: Date.parse(run.at) || 0 }).pose : null;
  const replayBeat = replaying && run ? beatOf(run) : null;

  return (
    <div className="sc-watch" data-replaying={replaying ? "" : undefined}>
      <div className="sc-watch__stage">
        <Stage
          agent={agent}
          kind={kind}
          inputs={inputsOf(kind, run, bnbUsd)}
          pose={replaying ? then : pose}
          beat={replaying ? (replayBeat && run ? { beat: replayBeat, id: `replay${run.id}` } : null) : beat}
          need={need}
          replay={intro ? dayOf(intro.at) : sel !== null && run ? ago(run.at, now).toLowerCase() : null}
          size={narrow ? "sm" : size}
          paused={paused || holdStill}
          live={live && !replaying}
          // With a slip up, the slip names the limit and the narration has the whole sentence: the bubble steps aside rather than cover it.
          say={run && !need ? { text: mask(run.reason), at: intro ? `Its last action, ${dayOf(run.at)}` : ago(run.at, now), key: `${intro ? "intro" : (sel ?? "now")}${run.id}`, tone: run.outcome === "failed" ? "err" : "plain" } : null}
        />
        {intro ? (
          <p className="sc-replaying" role="status">
            <span className="sc-replaying__dot" aria-hidden="true" />
            Replaying its last action, {dayOf(intro.at)}
            <button type="button" className="sc-narr__btn" onClick={() => setIntro(null)}>
              Back to now
            </button>
          </p>
        ) : null}
        <Scrubber runs={runs} selected={sel} onSelect={pick} now={now} />
      </div>
      <Narration
        runs={runs}
        selected={intro ? null : sel}
        onSelect={pick}
        paused={paused}
        onPause={setPaused}
        fresh={sel === null && !intro ? (beat?.id ?? null) : null}
        now={now}
        onReplayLast={lastAction ? replayLast : undefined}
        lastActionAt={lastAction?.at ?? null}
      />
    </div>
  );
}
