"use client";

/**
 * Grid: the agent on a ladder of price levels.
 *
 * Each rung is one of the grid's levels, its price beside it; a level that
 * filled is lit in the agent's own amber. The agent stands on the level its
 * last fill landed at, and the price hangs on the ladder's side where the
 * last look read it. When a fill lands it climbs to that level (up for a
 * sell, down for a buy) and the rung lights as it lands. Asleep, it dozes at
 * the foot of a dimmed ladder.
 */

import { useMemo, useRef } from "react";
import { animate } from "motion/react";
import type { SceneProps, SceneState } from "../contract";
import type { CharacterState } from "@/components/characters/Agent";
import { priceText } from "@/lib/scenes/words";
import {
  FLOOR,
  H,
  W,
  apply,
  chain,
  clamp01,
  css,
  lerp,
  scl,
  tr,
  useChannels,
  useDrawing,
  useParts,
  useRender,
  useSceneId,
  useStates,
  wrapText,
  Figure,
  Floor,
  FloorShadow,
  Slip,
  type Channels,
  type M,
} from "./kit";

const LX = 214;
const HALFW = 21;
const TOP = 52;
const BOTTOM = FLOOR - 14;
const SIDE = 70;
/** Where it naps: at the foot of the ladder, on the floor. */
const NAP_X = LX - 84;

type K = "climb" | "squash" | "hop" | "lit" | "look" | "burst" | "slip" | "dim" | "nap";
const BASE: Record<K, number> = { climb: 1, squash: 0, hop: 0, lit: 1, look: 0, burst: 0, slip: 0, dim: 0, nap: 0 };

function pose(s: SceneState): Partial<Record<K, number>> {
  if (s === "asleep") return { dim: 1, nap: 1, squash: 0.25 };
  if (s === "needs-you") return { slip: 1 };
  return {};
}

const sec = (ms: number) => ms / 1000;

function beat(s: SceneState) {
  if (s === "acting")
    return (ch: Channels<K>) => {
      ch.climb.jump(0);
      ch.lit.jump(0);
      return animate([
        [ch.squash, [0, 0.85], { duration: sec(320), ease: [0.4, 0, 0.6, 1], at: 0.1 }],
        [ch.squash, [0.85, -0.6], { duration: sec(200), ease: "easeOut", at: 0.42 }],
        [ch.climb, [0, 1], { duration: sec(520), ease: [0.3, 0.1, 0.25, 1], at: 0.42 }],
        [ch.squash, [-0.6, 0.6], { duration: sec(140), ease: "easeIn", at: 0.86 }],
        [ch.lit, [0, 1], { duration: sec(240), ease: "easeOut", at: 0.92 }],
        [ch.squash, [0.6, 0], { type: "spring", stiffness: 240, damping: 13, at: 1.0 }],
      ]);
    };
  if (s === "celebrating")
    return (ch: Channels<K>) =>
      animate([
        [ch.squash, [0, 0.5], { duration: sec(120), ease: "easeOut", at: 0 }],
        [ch.squash, [0.5, -0.4], { duration: sec(220), ease: "easeOut", at: 0.12 }],
        [ch.hop, [0, 6], { duration: sec(240), ease: [0.2, 0.8, 0.4, 1], at: 0.12 }],
        [ch.hop, [6, 0], { duration: sec(220), ease: [0.6, 0, 0.8, 0.4], at: 0.36 }],
        [ch.squash, [-0.4, 0.45], { duration: sec(110), ease: "easeIn", at: 0.47 }],
        [ch.squash, [0.45, 0], { type: "spring", stiffness: 260, damping: 14, at: 0.58 }],
      ]);
  if (s === "checking")
    return (ch: Channels<K>) =>
      animate([
        [ch.look, [0, 1], { duration: sec(240), ease: "easeOut", at: 0.1 }],
        [ch.look, [1, 0], { duration: sec(500), ease: "easeIn", at: 0.65 }],
      ]);
  if (s === "failing")
    return (ch: Channels<K>) =>
      animate([
        [ch.burst, [0, 1], { duration: sec(220), ease: [0.5, 0, 0.9, 0.5], at: 0 }],
        [ch.squash, [0, 0.9], { duration: sec(120), ease: "easeOut", at: 0.2 }],
        [ch.burst, [1, 0], { type: "spring", stiffness: 140, damping: 13, at: 0.5 }],
        [ch.squash, [0.9, 0], { type: "spring", stiffness: 220, damping: 14, at: 0.5 }],
      ]);
  return null;
}

function faceOf(s: SceneState, above: number): { face: CharacterState; look: [number, number] | null } {
  if (s === "asleep") return { face: "dozing", look: null };
  if (s === "failing") return { face: "failed", look: null };
  if (s === "celebrating") return { face: "delivered", look: null };
  if (s === "acting") return { face: "working", look: [0.4, above > 0 ? -1.4 : 1] };
  if (s === "needs-you") return { face: "awake", look: [0, 0.5] };
  if (s === "alarmed") return { face: "working", look: [1.6, above > 0 ? -1.5 : 1.2] };
  if (s === "checking") return { face: "awake", look: [1.7, above > 0 ? -1 : 0.8] };
  return { face: "awake", look: [1.2, Math.max(-1, Math.min(1, -above * 0.3))] };
}

export default function Grid({ agent, state, inputs, play, moving, reduced, size, need }: SceneProps<"grid">) {
  const id = useSceneId("r");
  const active = moving && !reduced;
  const n = Math.max(2, inputs.levels.length || 5);
  const yOf = (i: number) => BOTTOM - (i * (BOTTOM - TOP)) / (n - 1);

  // Its level: where its last fill landed, else the one nearest the price.
  const nearest = useMemo(() => {
    if (inputs.price === null || !inputs.levels.length) return 0;
    let best = 0;
    inputs.levels.forEach((l, i) => {
      if (Math.abs(l - (inputs.price as number)) < Math.abs(inputs.levels[best] - (inputs.price as number))) best = i;
    });
    return best;
  }, [inputs.price, inputs.levels]);
  const at = inputs.filled.length ? inputs.filled[inputs.filled.length - 1] : nearest;
  const from = inputs.filled.length > 1 ? inputs.filled[inputs.filled.length - 2] : at;
  // Where the price hangs on the ladder (in levels), past either end when it left the grid.
  const priceAt = useMemo(() => {
    if (inputs.price === null || inputs.levels.length < 2) return null;
    const L = inputs.levels;
    const p = inputs.price;
    if (p <= L[0]) return (p - L[0]) / (L[1] - L[0]);
    if (p >= L[L.length - 1]) return L.length - 1 + (p - L[L.length - 1]) / (L[L.length - 1] - L[L.length - 2]);
    for (let i = 0; i < L.length - 1; i++) if (p <= L[i + 1]) return i + (p - L[i]) / (L[i + 1] - L[i]);
    return null;
  }, [inputs.price, inputs.levels]);
  const above = priceAt === null ? 0 : priceAt - at;

  const { face, look } = faceOf(state, above);
  const d = useDrawing(agent, { state: face, size, at: { x: LX, y: yOf(at), side: SIDE }, omit: ["ground", "ladder"], look });
  const ch = useChannels(BASE);
  useStates({ ch, state, play, active, pose, beat, base: BASE });

  const figure = useRef<SVGGElement>(null);
  const drawing = useRef<SVGSVGElement>(null);
  const shadow = useRef<SVGEllipseElement>(null);
  const ladder = useRef<SVGGElement>(null);
  const litNew = useRef<SVGGElement>(null);
  const marker = useRef<SVGGElement>(null);
  const slip = useRef<SVGGElement>(null);

  const render = () => {
    const v = Object.fromEntries(Object.entries(ch).map(([k, mv]) => [k, (mv as { get(): number }).get()])) as Record<K, number>;
    // From the level before to its level now, in an arc; asleep, down at the foot of the ladder.
    const y0 = yOf(from);
    const y1 = yOf(at);
    const t = clamp01(v.climb);
    const arc = Math.sin(Math.PI * t) * 9;
    const climbY = lerp(y0, y1, t) - arc;
    const fall = v.burst * 7;
    const baseY = lerp(climbY + fall, FLOOR, v.nap);
    const baseX = lerp(LX, NAP_X, v.nap);
    const sq = v.squash;
    const F: M = chain(tr(baseX - LX, baseY - y1 - v.hop), scl(1 + 0.045 * sq, 1 - 0.065 * sq, LX, y1));
    figure.current?.setAttribute("transform", css(F));
    shadow.current?.setAttribute("transform", css(tr(baseX, baseY + 0.8)));
    shadow.current?.setAttribute("opacity", (0.55 - v.hop * 0.03).toFixed(3));
    ladder.current?.setAttribute("opacity", (1 - v.dim * 0.5).toFixed(3));
    litNew.current?.setAttribute("opacity", clamp01(v.lit).toFixed(3));
    marker.current?.setAttribute("transform", css(chain(tr(0, 0), scl(1 + 0.12 * Math.sin(Math.PI * clamp01(v.look)), 1 + 0.12 * Math.sin(Math.PI * clamp01(v.look)), LX + HALFW + 3, markerY))));
    marker.current?.setAttribute("opacity", (1 - v.dim * 0.5).toFixed(3));
    const head = apply(chain(F, d.toStage), [d.rig.head[0], d.rig.body.top]);
    // Held up to its right, clear of the levels' prices.
    slip.current?.setAttribute("transform", css(chain(tr(head[0] + (size === "lg" ? 50 : 40), head[1] + 4 + (1 - v.slip) * 6), scl(0.92 + 0.08 * v.slip, 0.92 + 0.08 * v.slip))));
    slip.current?.setAttribute("opacity", v.slip.toFixed(3));
  };

  useParts(drawing, d.html, [] as const, render);
  useRender(Object.values(ch), render);

  const markerY = priceAt === null ? yOf(n - 1) : Math.max(TOP - 16, Math.min(BOTTOM + 8, BOTTOM - (priceAt * (BOTTOM - TOP)) / (n - 1)));
  const out = priceAt !== null && (priceAt < 0 || priceAt > n - 1);
  const needLines = need ? wrapText(need, 22, 2) : [];
  const breath = state === "asleep" ? "doze" : state === "idle" || state === "alarmed" || state === "needs-you" ? "calm" : "none";
  const filled = new Set(inputs.filled);
  const rung = (i: number, lit: boolean) => (
    <g key={i}>
      <rect x={LX - HALFW - 1} y={yOf(i) - 1.8} width={HALFW * 2 + 2} height="3.6" rx="1.8" fill={lit ? `url(#${id}lit)` : `url(#${id}rung)`} />
      {lit ? <rect x={LX - HALFW + 1} y={yOf(i) - 1.3} width={HALFW * 1.2} height=".7" rx=".35" fill="#fff" opacity=".8" /> : null}
    </g>
  );

  return (
    <>
      <svg className="sc-layer sc-back" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`${id}rail`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".5" stopColor="#dfe5dc" />
            <stop offset="1" stopColor="#8f9b91" />
          </linearGradient>
          <linearGradient id={`${id}rung`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e9ede5" />
            <stop offset="1" stopColor="#9aa69c" />
          </linearGradient>
          <linearGradient id={`${id}lit`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f4cf86" />
            <stop offset=".55" stopColor="#e8a33a" />
            <stop offset="1" stopColor="#9a6418" />
          </linearGradient>
        </defs>
        <Floor id={id} cx={190} w={150} />
        <FloorShadow x={LX} rx={30} id={`${id}ls`} tint="#e8a33a" />
        <g ref={ladder}>
          {/* rails */}
          <rect x={LX - HALFW - 4} y={TOP - 12} width="5" height={FLOOR - TOP + 12} rx="2.5" fill={`url(#${id}rail)`} />
          <rect x={LX + HALFW - 1} y={TOP - 12} width="5" height={FLOOR - TOP + 12} rx="2.5" fill={`url(#${id}rail)`} />
          {/* the levels, and their prices */}
          {Array.from({ length: n }, (_, i) => rung(i, filled.has(i) && i !== at))}
          {inputs.levels.map((l, i) => (
            <text key={i} className={`sc-t sc-t--num ${filled.has(i) ? "" : "sc-t--dim"}`} x={LX - HALFW - 9} y={yOf(i) + 2.4} textAnchor="end">
              {priceText(l)}
            </text>
          ))}
        </g>
        {/* the level it just filled lights as it lands there */}
        <g ref={litNew} opacity="1">
          {filled.has(at) ? rung(at, true) : null}
        </g>
        {/* the price, hung on the ladder's side */}
        <g ref={marker}>
          {inputs.price !== null ? (
            <>
              <path d={`M${LX + HALFW + 4} ${markerY}l6 -4.4v8.8z`} fill="#f2f5ee" />
              <text className="sc-t sc-t--num sc-t--b" x={LX + HALFW + 13} y={markerY + 2.4}>
                <tspan className="sc-t--dim" style={{ fontWeight: 500 }}>
                  BNB{" "}
                </tspan>
                {priceText(inputs.price)}
              </text>
              {out && size === "lg" ? (
                <text className="sc-t sc-t--faint" x={LX + HALFW + 13} y={markerY + 10.5} style={{ fontSize: 5.2 }}>
                  {(priceAt as number) > 0 ? "above its grid" : "below its grid"}
                </text>
              ) : null}
            </>
          ) : (
            <text className="sc-t sc-t--dim" x={LX + HALFW + 9} y={yOf(n - 1) + 2.4}>
              price not read
            </text>
          )}
        </g>
      </svg>

      <svg className="sc-layer sc-actor" data-breath={breath} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false" style={{ transformOrigin: state === "asleep" ? `${((NAP_X / W) * 100).toFixed(2)}% ${((FLOOR / H) * 100).toFixed(2)}%` : `${((LX / W) * 100).toFixed(2)}% ${((yOf(at) / H) * 100).toFixed(2)}%` }}>
        <ellipse ref={shadow} rx="17" ry="2.6" fill="#000" opacity=".5" />
        <g ref={figure}>
          <Figure html={d.html} frame={d.rig.frame} box={d.box} svgRef={drawing} />
        </g>
        <g ref={slip} opacity="0">
          <Slip text="Needs you" lines={size === "lg" ? needLines : []} width={size === "lg" ? 92 : 64} />
        </g>
      </svg>
    </>
  );
}
