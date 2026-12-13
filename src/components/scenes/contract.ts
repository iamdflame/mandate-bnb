/**
 * The scene contract: what every scene draws (its states) and what it is
 * drawn from (its inputs). A scene is a pure function of these two, so the
 * same run draws the same scene live, in replay, or as a still.
 *
 * Any renderer takes exactly this: today the code scenes in ./svg, later a
 * Rive file (`{ kind: "rive", src, stateMachine: "Main" }`) whose state
 * machine uses the same state names and input names (`riveInputsOf`).
 */

import type { ComponentType } from "react";
import type { SceneState } from "@/lib/scenes/state";
import type { CourierInputs, GridInputs, GuardInputs, KeeperInputs } from "@/lib/scenes/inputs";
import type { SceneKind } from "@/lib/scenes/words";

export type { SceneState } from "@/lib/scenes/state";
export { SCENE_STATES } from "@/lib/scenes/state";
export type { CourierInputs, GridInputs, GuardInputs, KeeperInputs } from "@/lib/scenes/inputs";
export type { SceneKind } from "@/lib/scenes/words";

export interface SceneInputs {
  /** Guard-1's job: a loan's health factor against its trigger, liquidation at 1. */
  guard: GuardInputs;
  /** Range-1's job: the price against the position's range, and where a recenter moved it. */
  keeper: KeeperInputs;
  /** Yield-1's job: idle cash out to the best rate it may use, and the receipt back. */
  courier: CourierInputs;
  /** Grid-1's job: price levels, and the ones that filled. */
  grid: GridInputs;
}

/** The input names each scene takes, as a Rive file must name its inputs. */
export const INPUTS: { [K in SceneKind]: readonly (keyof SceneInputs[K])[] } = {
  guard: ["hf", "trigger", "liquidation", "hfAfter", "userTrigger", "repaid"],
  keeper: ["price", "lower", "upper", "recenterTo", "pair"],
  courier: ["amount", "apr", "destination", "receiptTx", "idle", "elsewhere"],
  grid: ["price", "levels", "filled"],
};

export interface SceneAgent {
  job: string;
  /** Its token id: the seed its face is drawn from. */
  seed: string;
  /** One of Mandate's own four. */
  house?: boolean;
  name: string;
}

/** What every renderer is given. */
export interface SceneProps<K extends SceneKind = SceneKind> {
  kind: K;
  agent: SceneAgent;
  state: SceneState;
  inputs: SceneInputs[K];
  /** A key for the one-off now playing: a new key plays the state from its start. Null: hold the state's end frame. */
  play: string | null;
  /** May it move now (it holds a slot, it is on screen, the tab is visible, nobody paused it)? */
  moving: boolean;
  /** The reader asked for reduced motion: every state is its designed still. */
  reduced: boolean;
  /** "sm" for a card, "lg" for a page: the drawing's detail and the stage's type follow it. */
  size: "sm" | "lg";
  /** The limit it would cross, for the slip it holds up in needs-you. */
  need?: string | null;
}

export type SvgRenderer<K extends SceneKind = SceneKind> = { kind: "svg"; load: () => Promise<{ default: ComponentType<SceneProps<K>> }> };
/** The seam for a motion designer's file: the same states and inputs, one state machine called "Main". */
export type RiveRenderer<K extends SceneKind = SceneKind> = { kind: "rive"; src: string; stateMachine: "Main"; fallback: SvgRenderer<K> };
export type Renderer<K extends SceneKind = SceneKind> = SvgRenderer<K> | RiveRenderer<K>;

/**
 * The inputs a Rive state machine "Main" is driven by, by name: `state` is
 * the index of the scene state in SCENE_STATES; every number in the scene's
 * inputs keeps its own name (the range it moved to as `recenterToLower`
 * and `recenterToUpper`);
 * an unknown number is left out, never sent as 0; a list goes as its
 * count (`levelsCount`, `filledCount`, and `lastFilled`, the level it stands
 * on). A new play key fires the trigger `play`.
 */
export function riveInputsOf<K extends SceneKind>(kind: K, state: SceneState, inputs: SceneInputs[K], states: readonly SceneState[]): Record<string, number | boolean> {
  const out: Record<string, number | boolean> = { state: states.indexOf(state) };
  for (const name of INPUTS[kind] as string[]) {
    const v = (inputs as unknown as Record<string, unknown>)[name];
    if (typeof v === "number" && Number.isFinite(v)) out[name] = v;
    else if (name === "recenterTo" && Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number")) {
      // a range, as its two ends
      out[`${name}Lower`] = v[0];
      out[`${name}Upper`] = v[1];
    } else if (Array.isArray(v) && (name === "levels" || name === "filled")) {
      // a list, as its length (a state machine takes numbers, not lists); the level it stands on is the last that filled
      out[`${name}Count`] = v.length;
      if (name === "filled" && v.length) out.lastFilled = v[v.length - 1] as number;
    }
    // Decimal amounts only: a transaction hash is a string, even though Number() would read "0x…" as hex.
    else if (typeof v === "string" && /^\d+(\.\d+)?$/.test(v.trim())) out[name] = Number(v);
  }
  if (kind === "guard") out.noDebt = (inputs as GuardInputs).hf === null;
  return out;
}
