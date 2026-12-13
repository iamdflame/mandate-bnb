"use client";

import { useEffect, useRef } from "react";
import { drawBot, type BotJob, type BotState } from "./bot";
import { subscribe } from "./ticker";

export interface BotCanvasProps {
  job: BotJob;
  seed: string;
  state: BotState;
  size: number;
  ours?: boolean;
  reading?: string;
  lookX?: number;
  power?: number;
  still?: boolean;
  label?: string;
  className?: string;
}

/** One agent on its own canvas, drawn by the page's shared loop while on screen. */
export function BotCanvas(p: BotCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const props = useRef(p);
  props.current = p;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const box = Math.round(p.size * 1.18);
    cv.width = Math.round(box * dpr);
    cv.height = Math.round(box * dpr);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: "120px" });
    io.observe(cv);
    const pad = (box - p.size) / 2;
    const draw = (t: number) => {
      if (!visible) return;
      const q = props.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, box, box);
      drawBot(ctx, pad, pad * 1.2, q.size, { job: q.job, seed: q.seed, state: q.state, ours: q.ours, t, reading: q.reading, lookX: q.lookX, power: q.power, still: q.still });
    };
    const off = subscribe(draw);
    return () => {
      off();
      io.disconnect();
    };
  }, [p.size]);
  const box = Math.round(p.size * 1.18);
  return <canvas ref={ref} className={p.className} style={{ width: box, height: box }} role={p.label ? "img" : undefined} aria-label={p.label} aria-hidden={p.label ? undefined : true} />;
}
