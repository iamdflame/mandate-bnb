"use client";
/**
 * Every listed agent as a light round our seal: the census, drawn. A light is
 * as bright as the agent's last answer is fresh; the newest round of calls
 * plays across it at its recorded offsets, and the page says it is a replay
 * and of when. Our agents are not drawn here: their instruments say what they
 * are doing.
 *
 * Drawn by the lab's scene (components/lab/core/scene.ts) on the shared frame
 * loop, which stops when the tab is hidden, the field is off screen, or the
 * visitor pauses motion.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Pulse } from "@/lib/view/pulse";
import { labElapsed } from "@/lib/lab/useFeed";
import { drawScene, layoutScene, seatAt, type Layout } from "@/components/lab/core/scene";
import { placeTags, type FieldTag } from "./tags";

export type { FieldTag };
import { subscribe, redrawAll, setPaused } from "@/components/lab/core/ticker";
import { ago } from "./time";

const utc = (iso: string) => new Date(iso).toISOString().slice(11, 16);

export default function Field({
  pulse,
  nowS,
  reduce,
  names,
  className,
  core,
  note = true,
  front = false,
  tags,
  maxTags = 4,
  marks,
}: {
  pulse: Pulse;
  nowS: number;
  reduce: boolean;
  names?: Record<string, string>;
  className?: string;
  /** What sits in the ring's middle; by default the last round's count. */
  core?: ReactNode;
  /** Whether the line saying what the lights are sits under the ring. */
  note?: boolean;
  /** The front door's quieter ring (scene.ts SceneState.front). */
  front?: boolean;
  /** Labels to put beside the ring, best first; the ring places as many as fit. */
  tags?: FieldTag[];
  maxTags?: number;
  /** Lights to ring when no label is placed (the page lists those agents instead). */
  marks?: string[];
}) {
  const router = useRouter();
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState<{ w: number; h: number; phone: boolean } | null>(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      const h = Math.round(e.contentRect.height);
      if (w > 0 && h > 0) setBox({ w, h, phone: w < 520 });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The round being played and when the page started playing it. The first is a replay, labelled as one.
  const [play, setPlay] = useState<{ start: string | null; at: number | null; fresh: boolean }>({ start: null, at: null, fresh: false });
  useEffect(() => {
    if (!pulse.round) return;
    setPlay((p) => (p.start === pulse.round!.start ? p : { start: pulse.round!.start, at: labElapsed() + (p.start === null ? 900 : 300), fresh: p.start !== null }));
  }, [pulse.round]);

  const nowRef = useRef(nowS);
  nowRef.current = nowS;
  const playRef = useRef(play);
  playRef.current = play;
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const hoverRef = useRef<string | null>(null);
  hoverRef.current = hover?.id ?? null;

  const layout: Layout | null = useMemo(() => (box ? layoutScene(box.w, box.h, pulse, Date.parse(pulse.readAt) / 1000, box.phone) : null), [box, pulse]);
  const placed = useMemo(() => (layout && tags?.length ? placeTags(layout, tags, maxTags) : null), [layout, tags, maxTags]);
  const marksRef = useRef<string[] | undefined>(undefined);
  marksRef.current = placed ? placed.map((p) => p.tag.id) : marks;

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !layout || !box) return;
    const dpr = Math.min(window.devicePixelRatio || 1, box.phone ? 1.5 : 2);
    cv.width = Math.round(box.w * dpr);
    cv.height = Math.round(box.h * dpr);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(cv);
    const roundStartS = pulse.round ? Date.parse(pulse.round.start) / 1000 : null;
    const draw = (t: number) => {
      if (!visible) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawScene(ctx, layout, { t, playAt: reduce ? null : playRef.current.at, nowS: nowRef.current, roundStartS, reduce, heroes: [], hover: hoverRef.current, tint: "state", front, marks: marksRef.current });
    };
    const off = subscribe(draw);
    return () => {
      off();
      io.disconnect();
    };
  }, [layout, box, reduce, pulse.round, front]);
  // A label placed or moved: draw once, so a still ring (reduced motion, paused) rings the right lights.
  useEffect(() => redrawAll(), [placed]);

  // Motion paused site-wide (the footer's switch sets data-motion="off"): draw once, still.
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      setPaused(root.dataset.motion === "off");
      redrawAll();
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
    return () => mo.disconnect();
  }, []);

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!layout) return;
    const r = e.currentTarget.getBoundingClientRect();
    const s = seatAt(layout, e.clientX - r.left, e.clientY - r.top);
    setHover(s ? { id: s.id, x: s.x, y: s.y } : null);
  };
  // A light is a way in: tap or click it and that agent's page opens (the jury of 16 Dec asked for it).
  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!layout) return;
    const r = e.currentTarget.getBoundingClientRect();
    const s = seatAt(layout, e.clientX - r.left, e.clientY - r.top);
    if (s) router.push(`/agents/${s.id}`);
  };
  const seat = hover && layout ? layout.byId.get(hover.id) : null;
  const round = pulse.round;

  return (
    <div className={`ff${className ? ` ${className}` : ""}`} ref={boxRef} data-tags={placed ? "on" : "off"}>
      <canvas
        ref={canvasRef}
        className="ff__canvas"
        style={box ? { width: box.w, height: box.h, cursor: hover ? "pointer" : undefined } : undefined}
        onPointerMove={onMove}
        onClick={onClick}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Every listed agent as a light, ${pulse.listed} in all. ${round ? `The last round of calls, at ${utc(round.start)} UTC, reached ${round.calls}; ${round.answered} answered.` : "No round of calls on record."}`}
      />
      {core !== undefined ? (
        <div className="ff__core">{core}</div>
      ) : round ? (
        <div className="ff__core" aria-hidden="true">
          <span className="ff__n k-num">
            {round.answered}
            <small>/{round.calls}</small>
          </span>
          <span className="ff__cap">answered our last call</span>
          <span className="ff__when k-num">{utc(round.start)} UTC</span>
        </div>
      ) : null}
      {round && note ? (
        <p className="ff__note">
          Each light is one listed agent, as bright as its last answer is fresh. The sweep replays our {utc(round.start)} UTC round of calls at its recorded pace.
        </p>
      ) : null}
      {placed && box ? (
        <>
          <svg className="ff__leads" width={box.w} height={box.h} aria-hidden="true">
            {placed.map((p) => (
              <polyline key={p.tag.id} points={`${p.seat.x},${p.seat.y} ${p.ex},${p.ey} ${p.lx},${p.y}`} />
            ))}
          </svg>
          {placed.map((p) => (
            <div
              key={p.tag.id}
              className={`ff__tag ff__tag--${p.side === 1 ? "r" : "l"}`}
              style={p.side === 1 ? { left: p.lx + 10, top: p.y, width: p.width } : { right: box.w - p.lx + 10, top: p.y, width: p.width }}
            >
              {p.tag.node}
            </div>
          ))}
        </>
      ) : null}
      {seat && hover ? (
        <span className="ff__tip k-num" style={{ left: hover.x, top: hover.y }}>
          {names?.[seat.id] ?? `#${seat.id}`}
          <small>
            {seat.lastAns !== null ? `answered ${ago(seat.lastAns, nowS)}` : "has never answered us"}. Open its page
          </small>
        </span>
      ) : null}
    </div>
  );
}
