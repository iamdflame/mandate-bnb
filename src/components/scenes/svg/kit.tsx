"use client";

/**
 * What every code scene shares: the stage's units, the agent's own drawing
 * placed in it, the channels a scene moves, and the props more than one
 * scene holds (a coin, a slip).
 *
 * A channel is a motion value; the scene's one render function reads them all
 * and writes transforms and opacities straight to the elements, once a frame,
 * so a moving scene never re-renders in React. A state's end frame is a set of
 * channel values (its pose); a one-off is a timeline that ends on that pose.
 */

import { useEffect, useId, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { animate, frame, motionValue, type AnimationPlaybackControls, type MotionValue } from "motion/react";
import { character } from "@/components/characters/engine";
import { rig as rigOf, type OmitPart, type Rig } from "@/components/characters/rig";
import type { CharacterState } from "@/components/characters/Agent";
import type { SceneAgent, SceneState } from "../contract";

/** The stage, in its own units: 16 by 10. */
export const W = 320;
export const H = 200;
/** Where everyone stands. */
export const FLOOR = 162;

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const r2 = (v: number) => Math.round(v * 100) / 100;

/* ------------------------------------------------------------- affine maths */

/** An affine transform as SVG writes it: [a, b, c, d, e, f]. */
export type M = [number, number, number, number, number, number];
export const I: M = [1, 0, 0, 1, 0, 0];
export const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
export const tr = (x: number, y: number): M => [1, 0, 0, 1, x, y];
export const rot = (deg: number, cx = 0, cy = 0): M => {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
};
export const scl = (sx: number, sy: number, cx = 0, cy = 0): M => [sx, 0, 0, sy, cx - sx * cx, cy - sy * cy];
export const chain = (...ms: M[]): M => ms.reduce((acc, m) => mul(acc, m), I);
export const apply = (m: M, p: [number, number]): [number, number] => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
export const css = (m: M) => `matrix(${m.map(r2).join(" ")})`;

/** A point on a quadratic curve. */
export const quad = (t: number, a: [number, number], c: [number, number], b: [number, number]): [number, number] => {
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
};

/* ------------------------------------------------------------- the drawing */

export interface Placement {
  /** The centre of its base, in stage units. */
  x: number;
  y: number;
  /** How tall its drawing's frame is, in stage units. */
  side: number;
}

/**
 * The agent's own drawing for a scene: its face never changes, its pose is
 * the scene state's. Returns the drawing, its rig, and the matrix from the
 * drawing's units to the stage's.
 */
export function useDrawing(agent: SceneAgent, o: { state: CharacterState; size: "sm" | "lg"; at: Placement; omit?: OmitPart[]; look?: [number, number] | null }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const px = o.size === "lg" ? 160 : 96;
  const omitKey = (o.omit ?? []).join(",");
  const lookKey = o.look ? o.look.join(",") : "";
  const r = useMemo(() => rigOf({ job: agent.job, seed: agent.seed, house: agent.house, size: px }), [agent.job, agent.seed, agent.house, px]);
  const html = useMemo(
    () =>
      character({
        job: agent.job,
        seed: agent.seed,
        house: !!agent.house,
        state: o.state,
        size: px,
        inner: true,
        uid: `sc${id}${o.state.slice(0, 2)}`,
        omit: omitKey ? omitKey.split(",") : [],
        ...(o.look ? { look: o.look } : {}),
      }) as string,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [agent.job, agent.seed, agent.house, o.state, px, id, omitKey, lookKey],
  );
  const [fx, fy, fs] = r.frame;
  const k = o.at.side / fs;
  // The base's centre (rig.ground) lands on (at.x, at.y).
  const toStage: M = [k, 0, 0, k, o.at.x - (r.ground[0] - fx) * k - fx * k, o.at.y - (r.ground[1] - fy) * k - fy * k];
  const box = { x: o.at.x - (r.ground[0] - fx) * k, y: o.at.y - (r.ground[1] - fy) * k, side: o.at.side };
  return { html, rig: r, k, toStage, box };
}

/** The drawing itself, in its own frame, as a nested svg so its own motion keeps its origins. */
export function Figure({ html, frame: f, box, svgRef }: { html: string; frame: Rig["frame"]; box: { x: number; y: number; side: number }; svgRef?: RefObject<SVGSVGElement | null> }) {
  return <svg ref={svgRef} x={r2(box.x)} y={r2(box.y)} width={r2(box.side)} height={r2(box.side)} viewBox={`${f[0]} ${f[1]} ${f[2]} ${f[2]}`} overflow="visible" dangerouslySetInnerHTML={{ __html: html }} />;
}

/**
 * The drawing's named parts (engine `inner` drawings name them), found again
 * whenever its nodes are replaced: a new pose, and also hydration, which may
 * swap the server's nodes for the client's after the first lookup.
 */
export function useParts<N extends string>(svgRef: RefObject<SVGSVGElement | null>, html: string, names: readonly N[], onFound: () => void) {
  const parts = useRef<Partial<Record<N, SVGGElement>>>({});
  const found = useRef(onFound);
  found.current = onFound;
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const look = () => {
      const next: Partial<Record<N, SVGGElement>> = {};
      for (const n of names) next[n] = (svg.querySelector(`[data-part="${n}"]`) as SVGGElement | null) ?? undefined;
      parts.current = next;
      found.current();
    };
    look();
    const mo = new MutationObserver(look);
    mo.observe(svg, { childList: true });
    return () => mo.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);
  return parts;
}

/* ------------------------------------------------------------- channels */

export type Channels<K extends string> = Record<K, MotionValue<number>>;

/** A scene's channels, made once. */
export function useChannels<K extends string>(init: Record<K, number>): Channels<K> {
  const ref = useRef<Channels<K> | null>(null);
  if (!ref.current) ref.current = Object.fromEntries(Object.entries(init).map(([k, v]) => [k, motionValue(v as number)])) as Channels<K>;
  return ref.current;
}

/** Calls `render` once a frame while any channel moves, and once now. */
export function useRender(values: MotionValue<number>[], render: () => void) {
  const fn = useRef(render);
  fn.current = render;
  useEffect(() => {
    let queued = false;
    const run = () => {
      queued = false;
      fn.current();
    };
    const schedule = () => {
      if (queued) return;
      queued = true;
      frame.render(run);
    };
    const offs = values.map((v) => v.on("change", schedule));
    fn.current();
    return () => offs.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** A value that follows the data with a spring while the stage may move, and jumps to it when it may not. */
export function useFollow(value: number, active: boolean, spring = { stiffness: 120, damping: 18, mass: 1 }) {
  const mv = useRef<MotionValue<number> | null>(null);
  if (!mv.current) mv.current = motionValue(value);
  useEffect(() => {
    const v = mv.current!;
    if (!active) {
      v.jump(value);
      return;
    }
    const c = animate(v, value, { type: "spring", ...spring });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, active]);
  return mv.current;
}

export type Pose<K extends string> = Partial<Record<K, number>>;
export type Beat<K extends string> = (ch: Channels<K>) => AnimationPlaybackControls;

const SETTLE = { type: "spring" as const, stiffness: 170, damping: 22, mass: 1 };

/**
 * Moves a scene between its states. A new play key plays the state's one-off
 * from wherever the channels are; a held state springs to its pose; a stage
 * that may not move, or a reader who asked for less motion, gets the pose at
 * once (the designed still).
 */
export function useStates<K extends string>(o: {
  ch: Channels<K>;
  state: SceneState;
  play: string | null;
  active: boolean;
  pose: (s: SceneState) => Pose<K>;
  beat: (s: SceneState) => Beat<K> | null;
  base: Record<K, number>;
}) {
  const played = useRef<string | null>(null);
  const running = useRef<AnimationPlaybackControls[]>([]);
  const stop = () => {
    running.current.forEach((c) => c.stop());
    running.current = [];
  };
  useEffect(() => {
    stop();
    const target = { ...o.base, ...o.pose(o.state) } as Record<K, number>;
    const one = o.play ? o.beat(o.state) : null;
    if (one && o.active && played.current !== o.play) {
      played.current = o.play;
      running.current = [one(o.ch)];
      return stop;
    }
    if (o.play && played.current === o.play && o.active) return stop; // already played this one: hold where it ended
    for (const k of Object.keys(target) as K[]) {
      const v = o.ch[k];
      if (!o.active) v.jump(target[k]);
      else if (v.get() !== target[k]) running.current.push(animate(v, target[k], SETTLE));
    }
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.state, o.play, o.active]);
}

/* ------------------------------------------------------------- shared props */

/** A coin, about its centre, radius 6. Gold, like the coin Yield-1 carries in the engine. */
export function Coin({ id }: { id: string }) {
  return (
    <>
      <circle r="6.2" fill={`url(#${id}k)`} />
      <circle r="4.3" fill="none" stroke="#b07a24" strokeOpacity=".75" strokeWidth=".9" />
      <path d="M0 -2.3V2.3" stroke="#b07a24" strokeWidth="1.2" strokeLinecap="round" />
      <ellipse cx="-2.3" cy="-2.7" rx="1.5" ry="1" fill="#fff" opacity=".85" />
    </>
  );
}
export function CoinDefs({ id }: { id: string }) {
  return (
    <linearGradient id={`${id}k`} x1="0" y1="0" x2=".4" y2="1">
      <stop offset="0" stopColor="#fbe8bf" />
      <stop offset=".45" stopColor="#f4cf86" />
      <stop offset="1" stopColor="#b07a24" />
    </linearGradient>
  );
}

/**
 * The slip an agent holds up when it needs its owner: a bone paper ticket,
 * "Needs you" and, where there is room, the limit itself.
 */
export function Slip({ text, lines, width = 74 }: { text: string; lines: string[]; width?: number }) {
  const h = 20 + lines.length * 10;
  return (
    <g>
      <rect x={-width / 2 + 1.5} y={-h + 2.5} width={width} height={h} rx="4" fill="#000" opacity=".28" />
      <rect x={-width / 2} y={-h} width={width} height={h} rx="4" fill="#f2f5ee" />
      <rect x={-width / 2} y={-h} width={width} height="3" rx="1.5" fill="#e8a33a" />
      <text className="sc-t sc-t--ink sc-t--b" x={-width / 2 + 7} y={-h + 15}>
        {text}
      </text>
      {lines.map((l, i) => (
        <text key={i} className="sc-t sc-t--ink" x={-width / 2 + 7} y={-h + 26 + i * 10} style={{ fontSize: 7.4 }}>
          {l}
        </text>
      ))}
    </g>
  );
}

/** Splits a sentence into lines of about `n` characters, at most `max` lines, with an ellipsis when cut. */
export function wrapText(s: string, n: number, max: number): string[] {
  const words = s.split(/\s+/);
  const out: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > n && line) {
      out.push(line);
      line = w;
    } else line = (line + " " + w).trim();
  }
  if (line) out.push(line);
  if (out.length > max) {
    const cut = out.slice(0, max);
    cut[max - 1] = cut[max - 1].replace(/\s*\S*$/, "") + "…";
    return cut;
  }
  return out;
}

/** A soft cast shadow on the floor, the job colour's spill around it. */
export function FloorShadow({ x, rx, id, tint }: { x: number; rx: number; id: string; tint: string }) {
  return (
    <g>
      <ellipse cx={x} cy={FLOOR + 1} rx={rx * 1.6} ry={rx * 0.26} fill={`url(#${id}sp)`} />
      <ellipse cx={x} cy={FLOOR + 1} rx={rx} ry={rx * 0.12} fill={`url(#${id}sh)`} />
      <defs>
        <radialGradient id={`${id}sp`}>
          <stop offset="0" stopColor={tint} stopOpacity=".2" />
          <stop offset="1" stopColor={tint} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}sh`}>
          <stop offset="0" stopColor="#000" stopOpacity=".55" />
          <stop offset=".6" stopColor="#000" stopOpacity=".22" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
    </g>
  );
}

/** The stage's floor: a faint horizon and a pool of light where the work happens. */
export function Floor({ id, cx = 160, w = 150 }: { id: string; cx?: number; w?: number }) {
  return (
    <g>
      <defs>
        <linearGradient id={`${id}fl`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2f5ee" stopOpacity=".05" />
          <stop offset=".35" stopColor="#f2f5ee" stopOpacity=".018" />
          <stop offset="1" stopColor="#000" stopOpacity=".2" />
        </linearGradient>
        <radialGradient id={`${id}pl`}>
          <stop offset="0" stopColor="#f2f5ee" stopOpacity=".07" />
          <stop offset="1" stopColor="#f2f5ee" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y={FLOOR - 16} width={W} height={H - FLOOR + 16} fill={`url(#${id}fl)`} />
      <rect x="0" y={FLOOR - 16} width={W} height=".6" fill="#f2f5ee" opacity=".06" />
      <ellipse cx={cx} cy={FLOOR + 4} rx={w} ry="18" fill={`url(#${id}pl)`} />
    </g>
  );
}

/** A stable, id-safe prefix for a scene's own gradients. */
export function useSceneId(prefix: string) {
  return prefix + useId().replace(/[^a-zA-Z0-9]/g, "");
}
