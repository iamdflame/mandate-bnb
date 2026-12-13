"use client";

/**
 * The live spine's browser half: one connection per tab, shared by every
 * component that watches it.
 *
 * It opens /api/live when the first watcher mounts and closes when the last
 * one goes, and while the tab is hidden, so a tab left open in the background
 * costs nothing. It resumes from the last run it saw: EventSource sends
 * Last-Event-ID on its own reconnects, and a reopened stream asks with
 * ?after=, so a run is never skipped or shown twice.
 *
 * A beat is the one-off a new run plays (lib/live/crew beatOf), held for its
 * length and then dropped; a component reads it to animate once.
 */

import { useSyncExternalStore } from "react";
import { BEAT_MS, beatOf, type CrewBeat, type CrewRun, type CrewState } from "./crew";

export interface LiveRun {
  id: number;
  slug: string;
  run: CrewRun;
  state: CrewState;
}

export interface LiveSnapshot {
  status: "idle" | "connecting" | "live" | "reconnecting" | "unavailable";
  crew: Record<string, CrewState>;
  /** The latest runs that landed while watching, newest first. */
  runs: LiveRun[];
  /** The one-off each agent is playing now, if any, and until when. */
  beats: Record<string, { beat: CrewBeat; until: number; id: number }>;
  /** Each agent's newest turn, readings and all, for its scene. */
  latest: Record<string, CrewRun>;
  cursor: number | null;
  /** When the server last said hello. */
  at: string | null;
}

const EMPTY: LiveSnapshot = { status: "idle", crew: {}, runs: [], beats: {}, latest: {}, cursor: null, at: null };
let snap: LiveSnapshot = EMPTY;
const subs = new Set<() => void>();
let es: EventSource | null = null;
let watchers = 0;

const set = (next: Partial<LiveSnapshot>) => {
  snap = { ...snap, ...next };
  for (const s of subs) s();
};

function open() {
  if (es || typeof window === "undefined" || typeof EventSource === "undefined") return;
  if (document.visibilityState === "hidden") return;
  set({ status: snap.cursor === null ? "connecting" : "reconnecting" });
  const src = new EventSource(snap.cursor === null ? "/api/live" : `/api/live?after=${snap.cursor}`);
  es = src;
  src.addEventListener("hello", (e) => {
    const d = JSON.parse((e as MessageEvent).data) as { at: string; crew: Record<string, CrewState>; recent?: LiveRun[]; latest?: Record<string, CrewRun | null> };
    const latest = { ...snap.latest };
    for (const [slug, run] of Object.entries(d.latest ?? {})) if (run && !(latest[slug] && Date.parse(latest[slug]!.at) > Date.parse(run.at))) latest[slug] = run;
    const id = Number((e as MessageEvent).lastEventId);
    // The latest work, on a first connection only: a resumed stream already holds it.
    const runs = snap.runs.length ? snap.runs : (d.recent ?? []);
    set({ status: "live", crew: d.crew, at: d.at, runs, latest, cursor: Number.isFinite(id) && id > 0 ? Math.max(id, snap.cursor ?? 0) : snap.cursor });
  });
  src.addEventListener("run", (e) => {
    const r = JSON.parse((e as MessageEvent).data) as LiveRun;
    if (snap.cursor !== null && r.id <= snap.cursor) return;
    const beat = beatOf(r.run);
    const beats = { ...snap.beats };
    if (beat) {
      beats[r.slug] = { beat, until: Date.now() + BEAT_MS[beat], id: r.id };
      window.setTimeout(() => {
        if (snap.beats[r.slug]?.id === r.id) {
          const rest = { ...snap.beats };
          delete rest[r.slug];
          set({ beats: rest });
        }
      }, BEAT_MS[beat]);
    }
    set({ cursor: r.id, crew: { ...snap.crew, [r.slug]: r.state }, runs: [r, ...snap.runs].slice(0, 40), beats, latest: { ...snap.latest, [r.slug]: r.run } });
  });
  src.addEventListener("unavailable", () => set({ status: "unavailable" }));
  src.onerror = () => {
    // EventSource retries on its own (the server asks for 3 s); say so meanwhile.
    if (src.readyState !== EventSource.CLOSED) set({ status: "reconnecting" });
  };
}

function close() {
  es?.close();
  es = null;
}

function onVisibility() {
  if (document.visibilityState === "hidden") close();
  else if (watchers > 0) open();
}

function subscribe(cb: () => void) {
  subs.add(cb);
  watchers += 1;
  if (watchers === 1) {
    document.addEventListener("visibilitychange", onVisibility);
    open();
  }
  return () => {
    subs.delete(cb);
    watchers -= 1;
    if (watchers === 0) {
      document.removeEventListener("visibilitychange", onVisibility);
      close();
    }
  };
}

/** The live state of our agents, from the tab's one shared stream. */
export function useLive(): LiveSnapshot {
  return useSyncExternalStore(subscribe, () => snap, () => EMPTY);
}
