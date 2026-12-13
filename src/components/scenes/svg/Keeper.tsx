"use client";

/**
 * Keeper: the agent balancing the price on a beam, between two posts.
 *
 * The beam on its head is a stretch of the price line; its two posts are the
 * position's range (the marks it wears on its head, made big); the pearl
 * marble is the price, where the last run read it. Near a post it leans the
 * other way, as if to keep the marble in; out of range the marble has rolled
 * off the end and lies on the floor, and it looks at it. A recenter: it lifts
 * the posts, carries them to the price (the beam's marks run past), and sets
 * them down around the marble. Asleep, the beam rests on the floor.
 *
 * Every figure on it is the run's own: the price, and the range's two ends.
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
  rot,
  scl,
  tr,
  useChannels,
  useDrawing,
  useFollow,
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

const AT = { x: 160, y: FLOOR, side: 124 };
/** The beam, in the stage's units, before the agent's lean. */
const HALF = 104;
const POST_H = 28;
const R = 6.6;
/** How far past the range the beam reaches, as a multiple of the range's half width. */
const REACH = 2.3;

type K = "lift" | "cam" | "squash" | "hop" | "tilt" | "burst" | "slip" | "rest" | "scroll";
const BASE: Record<K, number> = { lift: 0, cam: 1, squash: 0, hop: 0, tilt: 0, burst: 0, slip: 0, rest: 0, scroll: 0 };

function pose(s: SceneState): Partial<Record<K, number>> {
  if (s === "asleep") return { rest: 1, squash: 0.25 };
  if (s === "needs-you") return { slip: 1 };
  return {};
}

const sec = (ms: number) => ms / 1000;

function beat(s: SceneState) {
  if (s === "acting")
    return (ch: Channels<K>) => {
      ch.cam.jump(0);
      ch.scroll.jump(0);
      return animate([
        [ch.squash, [0, 0.8], { duration: sec(260), ease: [0.4, 0, 0.6, 1], at: 0 }],
        [ch.lift, [0, 1], { duration: sec(300), ease: [0.2, 0.9, 0.3, 1], at: 0.18 }],
        [ch.squash, [0.8, -0.35], { duration: sec(260), ease: "easeOut", at: 0.26 }],
        [ch.cam, [0, 1], { duration: sec(1000), ease: [0.45, 0, 0.25, 1], at: 0.5 }],
        [ch.scroll, [0, 1], { duration: sec(1000), ease: [0.45, 0, 0.25, 1], at: 0.5 }],
        [ch.squash, [-0.35, 0], { duration: sec(400), ease: "easeInOut", at: 0.55 }],
        [ch.lift, [1, 0], { type: "spring", stiffness: 260, damping: 15, at: 1.6 }],
        [ch.squash, [0, 0.55, 0], { duration: sec(380), ease: "easeOut", at: 1.66 }],
      ]);
    };
  if (s === "celebrating")
    return (ch: Channels<K>) =>
      animate([
        [ch.squash, [0, 0.5], { duration: sec(120), ease: "easeOut", at: 0 }],
        [ch.squash, [0.5, -0.4], { duration: sec(220), ease: "easeOut", at: 0.12 }],
        [ch.hop, [0, 7], { duration: sec(250), ease: [0.2, 0.8, 0.4, 1], at: 0.12 }],
        [ch.hop, [7, 0], { duration: sec(220), ease: [0.6, 0, 0.8, 0.4], at: 0.37 }],
        [ch.squash, [-0.4, 0.45], { duration: sec(110), ease: "easeIn", at: 0.48 }],
        [ch.squash, [0.45, 0], { type: "spring", stiffness: 260, damping: 14, at: 0.6 }],
      ]);
  if (s === "checking")
    return (ch: Channels<K>) =>
      animate([
        [ch.tilt, [0, 2.2, -1.6, 0.9, -0.3, 0], { duration: sec(1000), ease: "easeOut", at: 0.05 }],
      ]);
  if (s === "failing")
    return (ch: Channels<K>) =>
      animate([
        [ch.squash, [0, 0.8], { duration: sec(140), ease: "easeOut", at: 0 }],
        [ch.burst, [0, 1], { duration: sec(300), ease: [0.15, 0.9, 0.3, 1], at: 0.08 }],
        [ch.squash, [0.8, -0.25], { duration: sec(200), ease: "easeOut", at: 0.14 }],
        [ch.burst, [1, 0], { type: "spring", stiffness: 150, damping: 14, at: 0.62 }],
        [ch.squash, [-0.25, 0], { type: "spring", stiffness: 220, damping: 15, at: 0.62 }],
      ]);
  return null;
}

function faceOf(s: SceneState, u: number | null): { face: CharacterState; look: [number, number] | null } {
  const side = u === null ? 0 : Math.max(-1, Math.min(1, u));
  const off = u !== null && Math.abs(u) > 1;
  if (s === "asleep") return { face: "dozing", look: null };
  if (s === "failing") return { face: "failed", look: null };
  if (s === "celebrating") return { face: "delivered", look: null };
  if (s === "acting") return { face: "working", look: [0, -1.5] };
  if (s === "needs-you") return { face: "awake", look: [0, 0.5] };
  if (s === "alarmed" || off) return { face: "working", look: [Math.sign(side || 1) * 1.9, 0.8] };
  if (u !== null && Math.abs(u) > 0.3) return { face: "working", look: [+(side * 1.6).toFixed(1), -1.2] };
  if (s === "checking") return { face: "awake", look: [+(side * 1.4).toFixed(1), -1.4] };
  return { face: "awake", look: u === null ? null : [+(side * 1.2).toFixed(1), -1] };
}

export default function Keeper({ agent, state, inputs, play, moving, reduced, size, need }: SceneProps<"keeper">) {
  const id = useSceneId("k");
  const active = moving && !reduced;

  // The window the beam shows: the range, then (after a recenter) the new one.
  const known = inputs.price !== null && inputs.lower !== null && inputs.upper !== null;
  const lo0 = inputs.lower ?? 0;
  const hi0 = inputs.upper ?? 1;
  const [lo1, hi1] = inputs.recenterTo ?? [lo0, hi0];
  const mid0 = useFollow((lo0 + hi0) / 2, active);
  const half0 = useFollow(Math.max(1e-9, ((hi0 - lo0) / 2) * REACH), active);
  const mid1 = useFollow((lo1 + hi1) / 2, active);
  const half1 = useFollow(Math.max(1e-9, ((hi1 - lo1) / 2) * REACH), active);
  const price = useFollow(inputs.price ?? (lo1 + hi1) / 2, active, { stiffness: 70, damping: 14, mass: 1 });
  // Where the price sits for the face: against the range it now holds.
  const uNow = known ? ((inputs.price as number) - (lo1 + hi1) / 2) / Math.max(1e-9, ((hi1 - lo1) / 2) * REACH) : null;

  const { face, look } = faceOf(state, uNow);
  const d = useDrawing(agent, { state: face, size, at: AT, omit: ["ground", "ball", "brackets"], look });
  const headY = apply(d.toStage, [d.rig.head[0], d.rig.body.top])[1];
  const BEAM_Y = headY - 3.2;

  const ch = useChannels(BASE);
  useStates({ ch, state, play, active, pose, beat, base: BASE });

  const figure = useRef<SVGGElement>(null);
  const drawing = useRef<SVGSVGElement>(null);
  const shadow = useRef<SVGGElement>(null);
  const rig = useRef<SVGGElement>(null);
  const ticks = useRef<SVGGElement>(null);
  const postL = useRef<SVGGElement>(null);
  const postR = useRef<SVGGElement>(null);
  const labL = useRef<SVGTextElement>(null);
  const labR = useRef<SVGTextElement>(null);
  const marble = useRef<SVGGElement>(null);
  const marbleShade = useRef<SVGEllipseElement>(null);
  const tag = useRef<SVGGElement>(null);
  const slip = useRef<SVGGElement>(null);
  const shownRange = useRef("");

  const footX = AT.x;
  const footY = AT.y;

  const render = () => {
    const v = Object.fromEntries(Object.entries(ch).map(([k, mv]) => [k, (mv as { get(): number }).get()])) as Record<K, number>;
    const mid = lerp(mid0.get(), mid1.get(), clamp01(v.cam));
    const half = lerp(half0.get(), half1.get(), clamp01(v.cam));
    const u = known ? (price.get() - mid) / half : 0;
    const uc = Math.max(-1.38, Math.min(1.38, u));
    const off = Math.abs(uc) > 1;

    // Leaning against the marble's side to keep it in; looking down at it once it fell.
    const near = state === "asleep" || !known ? 0 : off ? 0 : Math.sign(uc) * clamp01((Math.abs(uc) - 0.26) / 0.18);
    const lean = -near * 3.2 + v.tilt + (off && state !== "asleep" ? Math.sign(uc) * 2.2 : 0);
    const F: M = chain(tr(0, -v.hop), rot(lean, footX, footY), scl(1 + 0.045 * v.squash, 1 - 0.065 * v.squash, footX, footY));
    figure.current?.setAttribute("transform", css(F));
    shadow.current?.setAttribute("transform", css(scl(1 - v.hop * 0.03, 1, footX, FLOOR + 1)));

    // The beam rides on its head; asleep it stays there, still and dimmed.
    const B: M = F;
    rig.current?.setAttribute("transform", css(chain(B, rot(v.burst * -4, footX, BEAM_Y))));
    rig.current?.setAttribute("opacity", (1 - v.rest * 0.45).toFixed(3));
    marble.current?.setAttribute("opacity", known ? (1 - v.rest * 0.45).toFixed(3) : "0");
    // Its marks run past while it carries the posts.
    ticks.current?.setAttribute("transform", css(tr(-((v.scroll * 3) % 1) * 12, 0)));

    // The posts: the range's two ends, lifted and carried on a recenter, knocked over on a failure.
    const xL = footX - HALF / REACH;
    const xR = footX + HALF / REACH;
    const up = -10 * v.lift;
    postL.current?.setAttribute("transform", css(chain(tr(-7 * v.burst, up + 4 * v.burst), rot(-58 * v.burst, xL, BEAM_Y))));
    postR.current?.setAttribute("transform", css(chain(tr(7 * v.burst, up + 4 * v.burst), rot(58 * v.burst, xR, BEAM_Y))));
    // The figures under them: the old range until the posts come down on the new one.
    const showNew = v.cam > 0.5;
    const text = known ? `${priceText(showNew ? lo1 : lo0)}|${priceText(showNew ? hi1 : hi0)}` : "|";
    if (labL.current && labR.current && shownRange.current !== text) {
      const [a, b] = text.split("|");
      labL.current.textContent = a;
      labR.current.textContent = b;
      shownRange.current = text;
    }

    // The marble: on the beam where the price is; past either end it drops to the floor.
    const x = off ? footX + Math.sign(uc) * (HALF + 4 + (Math.abs(uc) - 1) * 24) : footX + uc * HALF;
    const drop = off ? clamp01((Math.abs(uc) - 1) / 0.14) : 0;
    const onBeam: [number, number] = [x, BEAM_Y - 2.4 - R];
    const beamPt = apply(B, onBeam);
    const floorPt: [number, number] = [x + Math.sign(uc) * 6, FLOOR - R];
    const fall = v.burst > 0 ? clamp01(v.burst * 1.4) : 0;
    const m = drop > 0 || fall > 0 ? [lerp(beamPt[0], floorPt[0], Math.max(drop, fall)), lerp(beamPt[1], floorPt[1], Math.max(drop, fall) ** 0.8)] : beamPt;
    // A lit pearl looks the same as it rolls: it moves, its highlight stays to the light.
    marble.current?.setAttribute("transform", css(tr(m[0], m[1])));
    marbleShade.current?.setAttribute("transform", css(tr(m[0] + 1, (drop > 0.5 || fall > 0.5 ? FLOOR : beamPt[1] + R + 1.2) + 0.4)));
    marbleShade.current?.setAttribute("opacity", known ? "1" : "0");
    const nudge = off ? 0 : Math.abs(m[0] - (footX - HALF / REACH)) < 14 ? 9 : Math.abs(m[0] - (footX + HALF / REACH)) < 14 ? -9 : 0;
    // On the beam the price rides above the posts' tops, so a range's bracket never runs through it (13 Dec jury).
    const tagY = drop > 0 || fall > 0 ? m[1] - R - 6.5 : Math.min(m[1] - R - 6.5, BEAM_Y - 2.5 - POST_H - 5);
    tag.current?.setAttribute("transform", css(tr(m[0] + nudge, tagY)));

    // A limit stops it: a slip on a pole planted in the beam, up over the posts.
    const top = apply(B, [footX, BEAM_Y - 2.5 - POST_H - 3]);
    slip.current?.setAttribute("transform", css(chain(tr(top[0], top[1] + (1 - v.slip) * 6), rot(lean * 0.6), scl(0.92 + 0.08 * v.slip, 0.92 + 0.08 * v.slip))));
    slip.current?.setAttribute("opacity", v.slip.toFixed(3));
  };

  useParts(drawing, d.html, [] as const, render);
  useRender([...Object.values(ch), mid0, half0, mid1, half1, price], render);

  const tickPath = useMemo(() => {
    let p = "";
    for (let x = footX - HALF - 12; x <= footX + HALF + 12; x += 12) p += `M${x.toFixed(1)} ${(BEAM_Y - 1.5).toFixed(1)}v3`;
    return p;
  }, [footX, BEAM_Y]);

  const post = (x: number, dir: 1 | -1) => {
    const top = BEAM_Y - 2.5 - POST_H;
    return `M${x + dir * 6.5} ${top}L${x} ${top}L${x} ${BEAM_Y - 2.5}L${x + dir * 6.5} ${BEAM_Y - 2.5}`;
  };
  const xL = footX - HALF / REACH;
  const xR = footX + HALF / REACH;
  const needLines = need ? wrapText(need, 30, 2) : [];
  const breath = state === "asleep" ? "doze" : state === "idle" || state === "alarmed" || state === "needs-you" ? "calm" : "none";

  return (
    <>
      <svg className="sc-layer sc-back" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <Floor id={id} cx={160} w={170} />
        <text className="sc-t sc-t--faint sc-lg-only" x={W - 16} y={FLOOR + 17} textAnchor="end">
          BNB in USDT, against its range
        </text>
      </svg>

      <svg className="sc-layer sc-actor" data-breath={breath} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false" style={{ transformOrigin: `${((footX / W) * 100).toFixed(2)}% ${((footY / H) * 100).toFixed(2)}%` }}>
        <defs>
          <linearGradient id={`${id}beam`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".45" stopColor="#e9ede5" />
            <stop offset="1" stopColor="#9aa69c" />
          </linearGradient>
          <linearGradient id={`${id}post`} x1="0" y1="0" x2=".5" y2="1">
            <stop offset="0" stopColor="#c8f1ea" />
            <stop offset=".45" stopColor="#86e3d6" />
            <stop offset="1" stopColor="#2b8a80" />
          </linearGradient>
          <radialGradient id={`${id}pearl`} cx=".36" cy=".3" r=".75">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".45" stopColor="#eef8f5" />
            <stop offset="1" stopColor="#7fcfc3" />
          </radialGradient>
          <radialGradient id={`${id}ms`}>
            <stop offset="0" stopColor="#000" stopOpacity=".5" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${id}bc`}>
            <rect x={footX - HALF - 8} y={BEAM_Y - 3} width={HALF * 2 + 16} height="6" rx="3" />
          </clipPath>
        </defs>
        <g ref={shadow}>
          <FloorShadow x={footX} rx={36} id={`${id}as`} tint="#3cc4b4" />
        </g>
        <g ref={figure}>
          <Figure html={d.html} frame={d.rig.frame} box={d.box} svgRef={drawing} />
        </g>
        <ellipse ref={marbleShade} rx={R * 0.9} ry="1.5" fill={`url(#${id}ms)`} opacity="0" />
        {/* the beam, its marks, the posts and their figures */}
        <g ref={rig}>
          <rect x={footX - HALF - 8} y={BEAM_Y + 2.6} width={HALF * 2 + 16} height="2.4" rx="1.2" fill="#000" opacity=".28" />
          <rect x={footX - HALF - 8} y={BEAM_Y - 3} width={HALF * 2 + 16} height="6" rx="3" fill={`url(#${id}beam)`} />
          <g clipPath={`url(#${id}bc)`}>
            <g ref={ticks}>
              <path d={tickPath} stroke="#7d8a80" strokeWidth=".8" strokeLinecap="round" opacity=".7" />
            </g>
          </g>
          <rect x={footX - HALF - 6} y={BEAM_Y - 2.4} width={HALF * 2 + 12} height=".8" rx=".4" fill="#fff" opacity=".9" />
          <g ref={postL}>
            <ellipse cx={xL + 3} cy={BEAM_Y - 2.2} rx="6" ry="1.4" fill="#000" opacity=".25" />
            <path d={post(xL, 1)} fill="none" stroke={`url(#${id}post)`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d={`M${xL - 1.1} ${BEAM_Y - POST_H}V${BEAM_Y - 6}`} stroke="#fff" strokeOpacity=".65" strokeWidth=".9" strokeLinecap="round" />
          </g>
          <g ref={postR}>
            <ellipse cx={xR - 3} cy={BEAM_Y - 2.2} rx="6" ry="1.4" fill="#000" opacity=".25" />
            <path d={post(xR, -1)} fill="none" stroke={`url(#${id}post)`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d={`M${xR - 1.1} ${BEAM_Y - POST_H}V${BEAM_Y - 6}`} stroke="#fff" strokeOpacity=".65" strokeWidth=".9" strokeLinecap="round" />
          </g>
          <text ref={labL} className="sc-t sc-t--num sc-t--dim" x={xL - 5} y={BEAM_Y - 12} textAnchor="end">
            {known ? priceText(lo0) : ""}
          </text>
          <text ref={labR} className="sc-t sc-t--num sc-t--dim" x={xR + 5} y={BEAM_Y - 12} textAnchor="start">
            {known ? priceText(hi0) : ""}
          </text>
        </g>
        {/* the marble: the price */}
        <g ref={marble} opacity="0">
          <circle r={R} fill={`url(#${id}pearl)`} />
          <circle r={R} fill="none" stroke="#3cc4b4" strokeOpacity=".55" strokeWidth=".8" />
          <ellipse cx={-R * 0.34} cy={-R * 0.4} rx={R * 0.3} ry={R * 0.2} fill="#fff" transform={`rotate(-30 ${-R * 0.34} ${-R * 0.4})`} />
        </g>
        <g ref={tag}>
          <text className="sc-t sc-t--num sc-t--b" textAnchor="middle">
            {inputs.price !== null ? (
              <>
                <tspan className="sc-t--dim" style={{ fontWeight: 500 }}>
                  BNB{" "}
                </tspan>
                {priceText(inputs.price)}
              </>
            ) : null}
          </text>
        </g>
        <g ref={slip} opacity="0">
          <rect x="-1.1" y="-2" width="2.2" height={POST_H + 4} rx="1.1" fill="#c9d0c5" />
          <Slip text="Needs you" lines={size === "lg" ? needLines : []} width={size === "lg" ? 124 : 64} />
        </g>
      </svg>
    </>
  );
}
