"use client";

/**
 * One animation loop for the whole page. Every canvas subscribes a draw
 * function; the loop runs while anything is subscribed, the tab is visible
 * and the page is not paused. Time comes from labElapsed(), so ?freeze=
 * holds every drawing at the same instant.
 */

import { labElapsed } from "@/lib/lab/useFeed";

type Draw = (t: number) => void;
const subs = new Set<Draw>();
let raf = 0;
let paused = false;
const pauseSubs = new Set<(p: boolean) => void>();

function frame() {
  raf = 0;
  const t = labElapsed();
  for (const d of subs) d(t);
  schedule();
}
function schedule() {
  if (raf || !subs.size || typeof window === "undefined") return;
  if (document.visibilityState === "hidden") return;
  if (paused) return;
  raf = requestAnimationFrame(frame);
}
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => schedule());
}

export function subscribe(d: Draw): () => void {
  subs.add(d);
  d(labElapsed());
  schedule();
  return () => {
    subs.delete(d);
  };
}

/** Draw every subscriber once now (after a resize, or while paused). */
export function redrawAll() {
  const t = labElapsed();
  for (const d of subs) d(t);
}

export function setPaused(p: boolean) {
  paused = p;
  for (const f of pauseSubs) f(p);
  if (!p) schedule();
  else if (raf) {
    cancelAnimationFrame(raf);
    raf = 0;
  }
}
export function isPaused() {
  return paused;
}
export function onPause(f: (p: boolean) => void): () => void {
  pauseSubs.add(f);
  return () => {
    pauseSubs.delete(f);
  };
}
