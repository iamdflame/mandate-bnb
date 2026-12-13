"use client";

import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { loaderOf } from "./registry";
import type { SceneKind, SceneProps } from "./contract";

const fallbacks = new Map<SceneKind, LazyExoticComponent<ComponentType<SceneProps>>>();

/**
 * The seam for a motion designer's Rive file. Not in use: no registry entry
 * names one, and the runtime is not installed.
 *
 * When one is: add `@rive-app/canvas-lite`, point a registry entry at the
 * file (`{ kind: "rive", src, stateMachine: "Main", fallback }`), and here,
 * load the runtime on the client only, draw into a canvas the stage's size,
 * and on every change set the state machine "Main"'s inputs from
 * `riveInputsOf(kind, state, inputs, SCENE_STATES)` (contract.ts): a number
 * `state`, one input per number in the scene's inputs, and the trigger
 * `play` fired on every new play key. Reduced motion and a stage without a
 * slot pause the file on its state's end frame, as the code scenes do.
 *
 * Until then it draws the fallback, so a registry entry can be switched
 * before its file is ready without a stage going blank.
 */
export default function RiveScene(props: SceneProps) {
  let Fallback = fallbacks.get(props.kind);
  if (!Fallback) {
    Fallback = lazy(loaderOf(props.kind));
    fallbacks.set(props.kind, Fallback);
  }
  return (
    <Suspense fallback={null}>
      <Fallback {...props} />
    </Suspense>
  );
}
