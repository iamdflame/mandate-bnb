/**
 * What a scene shows, as a pure function of the agent's record.
 *
 * A scene (components/scenes) draws one agent doing its job. Its state comes
 * from the crew reducer (lib/live/crew): the pose its record holds, plus the
 * beat a newly landed run plays once on top. Nothing here moves on its own,
 * so the same record always draws the same scene, live or replayed.
 *
 *   idle         on duty, nothing to do: only breathing moves
 *   asleep       paused, unleashed, lapsed or late: never drawn as work
 *   alarmed      what it watches is in trouble at its last look
 *   failing      its last attempt did not land: plays once, then holds its end frame
 *   checking     a run that looked and sent nothing
 *   acting       a run that sent something
 *   celebrating  what it sent landed and did what it said (after acting)
 *   needs-you    a limit it would have to cross to do its job: outranks all
 */

import { BEAT_MS, beatOf, crewState, type CrewBeat, type CrewPose, type CrewRun } from "@/lib/live/crew";

export type SceneState = "idle" | "asleep" | "alarmed" | "failing" | "checking" | "acting" | "celebrating" | "needs-you";

export const SCENE_STATES: readonly SceneState[] = ["idle", "asleep", "alarmed", "failing", "checking", "acting", "celebrating", "needs-you"];

/** The states that play once and end (the rest hold, with only breathing). */
export const ONE_SHOT: ReadonlySet<SceneState> = new Set(["checking", "acting", "celebrating", "failing"]);

/** A limit the agent would have to cross to do its job, named exactly, from its own record. */
export interface SceneNeed {
  /** The limit, as its record states it: "its 0.05 USDT daily repay cap is used". */
  limit: string;
}

/** The state a pose holds when no beat is playing. */
export function restingState(pose: CrewPose, need?: SceneNeed | null): SceneState {
  if (need) return "needs-you";
  if (pose === "asleep") return "asleep";
  if (pose === "alarmed") return "alarmed";
  if (pose === "failed") return "failing";
  return "idle";
}

export interface SceneStep {
  state: SceneState;
  ms: number;
}

/**
 * What a beat plays, in order. An acted run acts, then celebrates: the beat
 * says only that it landed, and the scene shows the work before the result.
 */
export function stepsOf(beat: CrewBeat): SceneStep[] {
  if (beat === "checking") return [{ state: "checking", ms: BEAT_MS.checking }];
  if (beat === "acting") return [{ state: "acting", ms: BEAT_MS.acting }];
  if (beat === "failing") return [{ state: "failing", ms: BEAT_MS.failing }];
  return [
    { state: "acting", ms: BEAT_MS.acting },
    { state: "celebrating", ms: BEAT_MS.celebrating },
  ];
}

/** How long a beat plays from start to end, in ms. */
export const beatLength = (beat: CrewBeat) => stepsOf(beat).reduce((s, x) => s + x.ms, 0);

export interface SceneMoment {
  state: SceneState;
  /** A key for the one-off now playing (a new key plays it from the start); null when the state is held. */
  play: string | null;
  /** Ms until the next step starts, when a beat is playing. */
  next: number | null;
}

/**
 * The scene at a moment: needs-you outranks everything; a beat plays its
 * steps in order; then the pose holds. A failure holds its end frame, so the
 * held `failing` carries no play key.
 */
export function sceneMoment(input: { pose: CrewPose; need?: SceneNeed | null; beat?: { beat: CrewBeat; id: number | string } | null; elapsedMs?: number }): SceneMoment {
  const rest = restingState(input.pose, input.need);
  if (rest === "needs-you" || !input.beat) return { state: rest, play: null, next: null };
  const steps = stepsOf(input.beat.beat);
  let t = Math.max(0, input.elapsedMs ?? 0);
  for (let i = 0; i < steps.length; i++) {
    if (t < steps[i].ms) return { state: steps[i].state, play: `${input.beat.id}:${i}`, next: steps[i].ms - t };
    t -= steps[i].ms;
  }
  return { state: rest, play: null, next: null };
}

/** The state a past run is drawn in when replayed: the end of what it played, or the pose it left. */
export function stillOfRun(run: CrewRun, need?: SceneNeed | null): SceneState {
  if (need) return "needs-you";
  const beat = beatOf(run);
  if (beat === "celebrating") return "celebrating";
  if (beat === "acting") return "acting";
  if (beat === "failing") return "failing";
  // A look or a skip: the pose its record held at that moment, with no clock to be late against.
  const pose = crewState({ slug: "", cadenceMin: null, paused: null, runs: [run], now: Date.parse(run.at) || 0 }).pose;
  return restingState(pose);
}

/**
 * The limit an agent stopped at, read from its own run, for our own agents'
 * records (lib/house/venus, lib/house/range): work it would have done but a
 * cap, an allowance or the account's own cash said no. Null when the run
 * names none. Never invented: the words are the record's.
 */
export function needOf(run: CrewRun): SceneNeed | null {
  const why = run.reason ?? "";
  // Range-1: out of range, and a new range could not be opened: <the limit>.
  const range = /a new range could not be opened: (.+?)\.(?: It does not|$)/.exec(why);
  if (range) return { limit: range[1].charAt(0).toUpperCase() + range[1].slice(1) };
  // Guard-1: under its trigger, but its daily cap is used, or there is no cash to repay with.
  const cap = /under its [\d.]+ trigger, but it has already repaid its ([\d.]+) USDT for today/.exec(why);
  if (cap) return { limit: `Its ${cap[1]} USDT daily repay cap is used` };
  if (/under its [\d.]+ trigger, but the account holds no USDT to repay with/.test(why)) return { limit: "The account holds no USDT to repay with" };
  // An agent on a person's leash (lib/leash/run): their wallet has not given Venus its USDT budget yet.
  const approve = /^(The wallet has not approved Venus to take (?:its )?USDT(?: for repayment)?)/.exec(why);
  if (approve) return { limit: approve[1] };
  return null;
}
