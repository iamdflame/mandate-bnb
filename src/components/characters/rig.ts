/**
 * The rig: where a scene may stand, hold and carry things on a character.
 *
 * Every number is in the character's own drawing units (the 120-unit square
 * the engine draws in; `frame` is the part of it a drawing shows). A scene
 * places the drawing with an <svg> whose viewBox is `frame`, so a point here
 * maps to the scene by the same scale. The engine computes these with the
 * same arithmetic it draws with (engine.ts rangeAt, shieldAt...), so a prop a
 * scene draws itself sits exactly where the character's own would have.
 */
import { rig as engineRig } from "./engine";
import type { CharacterJob, CharacterView } from "./Agent";

export type Point = [number, number];

/** What a scene may leave out of the drawing, to draw and move itself. */
export type OmitPart =
  | "leash" // the line off a leashed agent
  | "ground" // the cast shadow and the floor spill under it
  | "ball" // Range-1: the price ball on its head
  | "brackets" // Range-1: the two range marks on its head
  | "shield" // Guard-1: the shield with the gauge, whole
  | "needle" // Guard-1: only the gauge's needle on the shield
  | "sprout" // Yield-1: the sprout on its crown
  | "coin" // Yield-1: the coin it carries while working
  | "spot" // Yield-1: the better spot it heads for while working
  | "ladder"; // Grid-1: the ladder it climbs while working

export interface RigOptions {
  job: CharacterJob | string;
  seed: string;
  house?: boolean;
  view?: CharacterView;
  /** Drawn size in px; under 60 the engine draws the simplified small figure, with its own frame and props. */
  size?: number;
}

export interface Rig {
  job: string;
  key: "range" | "grid" | "yield" | "guard";
  view: CharacterView;
  size: number;
  small: boolean;
  /** The drawing's viewBox: [x, y, side]. */
  frame: [number, number, number];
  /** Where it stands: the centre of its base. */
  ground: Point;
  body: { cx: number; top: number; bottom: number; rx: number; h: number; waist: number };
  /** The crown, where a carried thing rests. */
  head: Point;
  /** The top of the body across its width, left to right: what a beam or a slip rests on. */
  headLine: Point[];
  /** The middle of its eyes. */
  face: Point;
  /** The collar line's height. */
  collar: number;
  /** Where a leash clips on, and where its tag hangs. */
  ring: Point;
  tag: Point;
  props: {
    ball?: { x: number; y: number; r: number };
    brackets?: { x: number; top: number; foot: number }[];
    shield?: { x: number; y: number; scale: [number, number]; pivot: Point; radius: number; lift: Point; top: number; bottom: number };
    sprout?: { x: number; y: number; tip: number };
    coin?: { x: number; y: number; r: number };
    ladder?: { x: number; top: number; bottom: number; halfWidth: number; rungs: number; climb: { halfWidth: number; top: number; bottom: number; step: number } };
  };
}

export const rig = engineRig as unknown as (opts: RigOptions) => Rig;

/** A point in the drawing, in a scene that shows the drawing at (x, y) with side `side`. */
export function toScene(r: Rig, p: Point, at: { x: number; y: number; side: number }): Point {
  const [fx, fy, fs] = r.frame;
  const k = at.side / fs;
  return [at.x + (p[0] - fx) * k, at.y + (p[1] - fy) * k];
}
