"use client";

/**
 * The lab's feeds for the browser.
 *
 * useFeed: the market's pulse. It starts from the snapshot the page was given
 * and polls GET /api/v1/pulse every 30 s while the tab is visible. A failed
 * read keeps the last good pulse and says so; it never blanks the view.
 * `?snap=1` in the URL keeps the snapshot (for repeatable captures).
 *
 * useNow: seconds since the epoch, ticking. With the snapshot it starts at
 * the snapshot's read time and runs forward at real speed, so a capture taken
 * 20 s after load always shows the same moment.
 *
 * Our agents' turns as they land come from the existing live spine
 * (`useLive` in src/lib/live/useLive.ts); a prototype uses it directly.
 */

import { useEffect, useRef, useState } from "react";
import type { Pulse } from "@/lib/view/pulse";

export type FeedSource = "snapshot" | "live";
export interface Feed {
  pulse: Pulse;
  source: FeedSource;
  /** True when the last live read failed and the pulse shown is older. */
  stale: boolean;
}

const POLL_MS = 30_000;

export function snapMode(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("snap") === "1";
}

/** `?freeze=<ms>`: hold every clock at that many ms after load, for a repeatable capture of one moment. */
export function freezeAt(): number | null {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("freeze");
  const n = v === null ? NaN : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const T0 = typeof performance !== "undefined" ? performance.now() : 0;
/**
 * Milliseconds since the page loaded: the one clock a prototype's animation
 * reads instead of performance.now(), so `?freeze=` stops every motion at the
 * same instant. Keep drawing frames while frozen; only time stands still.
 */
export function labElapsed(): number {
  const f = freezeAt();
  return f !== null ? f : performance.now() - T0;
}

export function useFeed(initial: Pulse): Feed {
  const [feed, setFeed] = useState<Feed>({ pulse: initial, source: "snapshot", stale: false });
  useEffect(() => {
    if (snapMode()) return;
    let stop = false;
    let timer: number | undefined;
    const read = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const r = await fetch("/api/v1/pulse", { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const body = (await r.json()) as { data: Pulse };
        if (!stop && body?.data?.agents) setFeed({ pulse: body.data, source: "live", stale: false });
      } catch {
        if (!stop) setFeed((f) => ({ ...f, stale: f.source === "live" }));
      }
    };
    void read();
    timer = window.setInterval(read, POLL_MS);
    const onVis = () => document.visibilityState === "visible" && void read();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  return feed;
}

/** Seconds since the epoch, updated every `stepMs`. Anchored to `snapAt` (ISO) when the URL asks for the snapshot. */
export function useNow(stepMs = 1000, snapAt?: string): number {
  const origin = useRef<{ wall: number; base: number } | null>(null);
  const calc = () => {
    if (!origin.current) {
      const base = snapMode() && snapAt ? Date.parse(snapAt) : Date.now();
      origin.current = { wall: Date.now(), base };
    }
    const f = freezeAt();
    return (origin.current.base + (f !== null ? f : Date.now() - origin.current.wall)) / 1000;
  };
  const [now, setNow] = useState(() => (snapAt ? Date.parse(snapAt) / 1000 : Date.now() / 1000));
  useEffect(() => {
    setNow(calc());
    const t = window.setInterval(() => setNow(calc()), stepMs);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepMs, snapAt]);
  return now;
}

/** True when the visitor asked for reduced motion. */
export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(m.matches);
    const on = () => setReduce(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduce;
}
