/**
 * Which renderer draws each scene. Every entry takes the same states and
 * inputs (contract.ts), so swapping one is a one-line change here.
 *
 * Today all four are code scenes, each loaded only when a stage of its kind
 * is on the page. The seam for a motion designer's file:
 *
 *   guard: { kind: "rive", src: "/scenes/guard.riv", stateMachine: "Main", fallback: SVG.guard }
 *
 * RiveScene (./RiveScene) then loads the runtime and drives the state machine
 * "Main" with `riveInputsOf`; until a file and the runtime are added, it draws
 * the fallback. Nothing loads Rive while no entry names it.
 */

import type { ComponentType } from "react";
import type { Renderer, SceneKind, SceneProps, SvgRenderer } from "./contract";

export const SVG: { [K in SceneKind]: SvgRenderer<K> } = {
  guard: { kind: "svg", load: () => import("./svg/Guard") },
  courier: { kind: "svg", load: () => import("./svg/Courier") },
  keeper: { kind: "svg", load: () => import("./svg/Keeper") },
  grid: { kind: "svg", load: () => import("./svg/Grid") },
};

export const RENDERERS: { [K in SceneKind]: Renderer<K> } = {
  guard: SVG.guard,
  courier: SVG.courier,
  keeper: SVG.keeper,
  grid: SVG.grid,
};

/** A kind's code scene, its kind erased, for a stage that learns the kind at run time. */
export function loaderOf(kind: SceneKind): () => Promise<{ default: ComponentType<SceneProps> }> {
  const r = RENDERERS[kind];
  return (r.kind === "rive" ? r.fallback.load : r.load) as unknown as () => Promise<{ default: ComponentType<SceneProps> }>;
}
