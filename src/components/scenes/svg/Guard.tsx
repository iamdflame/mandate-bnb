"use client";

/**
 * Guard: the agent beside the loan's health-factor gauge.
 *
 * One value moves three things together: the needle's angle, the gauge's
 * colour (bone, then amber near its trigger, red under it) and the agent's
 * pose (calm, then leaning in and bracing). On a repay it tosses a coin from
 * its shield into the gauge and the needle eases back up. Asleep, it dozes
 * by a dimmed gauge; a failure knocks its shield loose and it reassembles;
 * when a limit stops it, it holds up a slip naming the limit.
 *
 * The dial: liquidation (1.0) at the left end, its trigger at the top, and
 * every health factor above it ever closer to the right end, never past it:
 * t = (hf - 1) / (hf - 1 + (trigger - 1)), so 51.19 reads as nearly full.
 */

import { useMemo, useRef } from "react";
import { animate } from "motion/react";
import type { SceneProps, SceneState } from "../contract";
import type { CharacterState } from "@/components/characters/Agent";
import { guardBand, hfText, usdtText } from "@/lib/scenes/words";
import { useMask } from "@/components/app/HideValues";
import {
  FLOOR,
  H,
  W,
  apply,
  chain,
  clamp01,
  css,
  lerp,
  quad,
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
  Coin,
  CoinDefs,
  Figure,
  Floor,
  FloorShadow,
  Slip,
  type Channels,
  type M,
} from "./kit";

/* ------------------------------------------------------------- the dial */

const C: [number, number] = [232, 110];
const R_HOUSE = 55;
const R_FACE = 46.5;
const R_OUT = 43;
const R_IN = 37;
const T_MIN = -0.1;

const gaugeT = (hf: number, trigger: number) => (hf >= 1 ? (hf - 1) / (hf - 1 + Math.max(0.05, trigger - 1)) : Math.max(T_MIN, (hf - 1) * 0.6));
const angleOf = (t: number) => 180 + ((Math.min(1, t) - T_MIN) / (1 - T_MIN)) * 180;
const A_LIQ = angleOf(0);
const pt = (deg: number, r: number): [number, number] => [C[0] + r * Math.cos((deg * Math.PI) / 180), C[1] + r * Math.sin((deg * Math.PI) / 180)];
const P = (p: [number, number]) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
const ring = (a0: number, a1: number, rIn: number, rOut: number) => {
  const big = a1 - a0 > 180 ? 1 : 0;
  return `M${P(pt(a0, rOut))}A${rOut} ${rOut} 0 ${big} 1 ${P(pt(a1, rOut))}L${P(pt(a1, rIn))}A${rIn} ${rIn} 0 ${big} 0 ${P(pt(a0, rIn))}Z`;
};
/** Where the coin goes in: a slot in the housing, facing the agent. */
const SLOT_A = 221;
const SLOT = pt(SLOT_A, 51);

/* ------------------------------------------------------------- the agent */

const AT = { x: 100, y: FLOOR, side: 122 };
const LOOK_GAUGE: [number, number] = [1.7, -0.5];
const LOOK_SLOT: [number, number] = [1.5, -1.3];
const LOOK_YOU: [number, number] = [0, 0.5];

type K = "paid" | "lift" | "hold" | "coinOn" | "coinT" | "coinIn" | "squash" | "hop" | "lean" | "slip" | "dim" | "burst" | "tap" | "gain";
const BASE: Record<K, number> = { paid: 0, lift: 0, hold: 0, coinOn: 0, coinT: 0, coinIn: 0, squash: 0, hop: 0, lean: 0, slip: 0, dim: 0, burst: 0, tap: 0, gain: 1 };

/** Each held state's end frame. */
function pose(s: SceneState): Partial<Record<K, number>> {
  if (s === "asleep") return { dim: 1, lean: -2.5, squash: 0.35 };
  if (s === "needs-you") return { hold: 1, slip: 1 };
  if (s === "checking") return {};
  return {};
}

const sec = (ms: number) => ms / 1000;

/** The one-offs. Each ends on its state's pose, inside its beat (lib/live/crew BEAT_MS). */
function beat(s: SceneState) {
  if (s === "acting")
    return (ch: Channels<K>) => {
      ch.gain.jump(0);
      ch.coinT.jump(0);
      ch.coinIn.jump(0);
      return animate([
        [ch.coinOn, [0, 1], { duration: sec(220), ease: "easeOut", at: 0 }],
        [ch.squash, [0, 0.9], { duration: sec(360), ease: [0.4, 0, 0.6, 1], at: 0.12 }],
        [ch.lift, [0, -0.12], { duration: sec(360), ease: [0.4, 0, 0.6, 1], at: 0.12 }],
        [ch.squash, [0.9, -0.75], { duration: sec(260), ease: [0.2, 0.9, 0.3, 1], at: 0.5 }],
        [ch.lift, [-0.12, 1], { duration: sec(300), ease: [0.2, 0.9, 0.3, 1], at: 0.5 }],
        [ch.coinT, [0, 1], { duration: sec(560), ease: [0.45, 0, 0.55, 1], at: 0.74 }],
        [ch.coinIn, [0, 1], { duration: sec(180), ease: "easeIn", at: 1.28 }],
        [ch.gain, [0, 1], { type: "spring", stiffness: 70, damping: 11, mass: 1, at: 1.38 }],
        [ch.lift, [1, 0], { type: "spring", stiffness: 150, damping: 17, at: 1.3 }],
        [ch.squash, [-0.75, 0], { type: "spring", stiffness: 200, damping: 12, at: 1.3 }],
        [ch.coinOn, [1, 0], { duration: 0.01, at: 1.47 }],
        [ch.paid, [0, 1], { duration: sec(260), ease: "easeOut", at: 1.42 }],
        [ch.paid, [1, 2], { duration: sec(560), ease: "easeIn", at: 1.82 }],
      ]);
    };
  if (s === "celebrating")
    return (ch: Channels<K>) =>
      animate([
        [ch.squash, [0, 0.55], { duration: sec(120), ease: "easeOut", at: 0 }],
        [ch.squash, [0.55, -0.45], { duration: sec(220), ease: "easeOut", at: 0.12 }],
        [ch.hop, [0, 9], { duration: sec(260), ease: [0.2, 0.8, 0.4, 1], at: 0.12 }],
        [ch.hop, [9, 0], { duration: sec(230), ease: [0.6, 0, 0.8, 0.4], at: 0.38 }],
        [ch.squash, [-0.45, 0.5], { duration: sec(110), ease: "easeIn", at: 0.5 }],
        [ch.squash, [0.5, 0], { type: "spring", stiffness: 260, damping: 14, at: 0.62 }],
      ]);
  if (s === "checking")
    return (ch: Channels<K>) =>
      animate([
        [ch.lean, [0, 2.6], { duration: sec(320), ease: [0.2, 0.8, 0.3, 1], at: 0 }],
        [ch.tap, [0, 3.2, -2.2, 1.1, -0.4, 0], { duration: sec(700), ease: "easeOut", at: 0.3 }],
        [ch.lean, [2.6, 0], { type: "spring", stiffness: 120, damping: 18, at: 0.85 }],
      ]);
  if (s === "failing")
    return (ch: Channels<K>) =>
      animate([
        [ch.squash, [0, 0.8], { duration: sec(140), ease: "easeOut", at: 0 }],
        [ch.burst, [0, 1], { duration: sec(260), ease: [0.15, 0.9, 0.3, 1], at: 0.08 }],
        [ch.squash, [0.8, -0.3], { duration: sec(200), ease: "easeOut", at: 0.14 }],
        [ch.burst, [1, 0], { type: "spring", stiffness: 160, damping: 13, at: 0.52 }],
        [ch.squash, [-0.3, 0], { type: "spring", stiffness: 220, damping: 15, at: 0.52 }],
      ]);
  return null;
}

/** The face its state wears, and where it looks. The face itself never changes: it is seeded. */
function faceOf(s: SceneState, band: ReturnType<typeof guardBand>): { face: CharacterState; look: [number, number] | null } {
  if (s === "asleep") return { face: "dozing", look: null };
  if (s === "failing") return { face: "failed", look: null };
  if (s === "celebrating") return { face: "delivered", look: null };
  if (s === "acting") return { face: "working", look: LOOK_SLOT };
  if (s === "checking") return { face: "awake", look: LOOK_GAUGE };
  if (s === "needs-you") return { face: "awake", look: LOOK_YOU };
  if (s === "alarmed" || band === "under" || band === "liquidation") return { face: "working", look: LOOK_GAUGE };
  if (band === "near") return { face: "working", look: LOOK_GAUGE };
  return { face: "awake", look: null };
}

export default function Guard({ agent, state, inputs, play, moving, reduced, size, need }: SceneProps<"guard">) {
  // In the app, hidden values hide what it repaid too.
  const mask = useMask();
  const id = useSceneId("g");
  const active = moving && !reduced;
  const band = guardBand(inputs);
  const { face, look } = faceOf(state, band);
  const d = useDrawing(agent, { state: face, size, at: AT, omit: ["ground"], look });
  const shield = d.rig.props.shield!;

  // The data: where the needle stands before and after the run's own work.
  const trig = inputs.trigger ?? 3;
  const hfNow = inputs.hf;
  const hfThen = typeof inputs.hfAfter === "number" ? inputs.hfAfter : hfNow;
  const known = typeof hfNow === "number";
  const tOf = (hf: number | null | undefined) => (typeof hf === "number" ? gaugeT(hf, trig) : hf === null ? 1 : T_MIN);
  const tBefore = useFollow(tOf(hfNow), active, { stiffness: 60, damping: 13, mass: 1 });
  const tAfter = useFollow(tOf(hfThen), active, { stiffness: 60, damping: 13, mass: 1 });

  const ch = useChannels(BASE);
  useStates({ ch, state, play, active, pose, beat, base: BASE });

  // Elements the render writes to.
  const figure = useRef<SVGGElement>(null);
  const drawing = useRef<SVGSVGElement>(null);
  const shadow = useRef<SVGGElement>(null);
  const needle = useRef<SVGGElement>(null);
  const needleShade = useRef<SVGPathElement>(null);
  const bands = useRef<SVGGElement>(null);
  const bone = useRef<SVGGElement>(null);
  const amber = useRef<SVGGElement>(null);
  const red = useRef<SVGGElement>(null);
  const glow = useRef<SVGCircleElement>(null);
  const dial = useRef<SVGGElement>(null);
  const readout = useRef<SVGTextElement>(null);
  const coin = useRef<SVGGElement>(null);
  const paid = useRef<SVGTextElement>(null);
  const slip = useRef<SVGGElement>(null);
  const shown = useRef<string>("");

  const calmT = gaugeT(trig * 1.5, trig);
  const hotT = gaugeT(Math.max(1.02, trig * 0.8), trig);
  const footX = AT.x;
  const footY = AT.y;
  const shieldTop: [number, number] = [shield.x, shield.top];
  // The coin rides on the shield's outer shoulder, clear of the face.
  const shoulder: [number, number] = [shield.x + 7, shield.top + 2];
  const lift = shield.lift;

  const render = () => {
    const v = Object.fromEntries(Object.entries(ch).map(([k, mv]) => [k, (mv as { get(): number }).get()])) as Record<K, number>;
    const t = lerp(tBefore.get(), tAfter.get(), clamp01(v.gain));
    // The gauge: needle, the filled band (a half ring turned into view), its colour, its glow.
    const a = angleOf(t);
    needle.current?.setAttribute("transform", css(rot(a + v.tap, C[0], C[1])));
    needleShade.current?.setAttribute("transform", css(chain(tr(1.1, 1.7), rot(a + v.tap, C[0], C[1]))));
    bands.current?.setAttribute("transform", css(rot(Math.max(0, a - A_LIQ), C[0], C[1])));
    const warm = known ? clamp01((calmT - t) / Math.max(0.01, calmT - 0.5)) : 0;
    const hot = known ? clamp01((0.5 - t) / Math.max(0.01, 0.5 - hotT)) : 0;
    bone.current?.setAttribute("opacity", (1 - warm).toFixed(3));
    amber.current?.setAttribute("opacity", (warm * (1 - hot)).toFixed(3));
    red.current?.setAttribute("opacity", hot.toFixed(3));
    glow.current?.setAttribute("opacity", (hot * 0.55 + warm * 0.12).toFixed(3));
    dial.current?.setAttribute("opacity", (1 - v.dim * 0.42).toFixed(3));
    // The readout changes when the needle has mostly travelled, never through made-up values.
    const val = v.gain < 0.5 ? hfNow : hfThen;
    const text = typeof val === "number" ? hfText(val) : val === null ? "No debt" : "Not read";
    if (readout.current && shown.current !== text) {
      readout.current.textContent = text;
      shown.current = text;
    }

    // The agent: leaning in as the factor falls toward its trigger, bracing under it.
    const lean = v.lean + (state === "asleep" ? 0 : warm * 1.6 + hot * 2.2);
    const sq = v.squash + (state === "asleep" ? 0 : hot * 0.25);
    const F: M = chain(tr(0, -v.hop), rot(lean, footX, footY), scl(1 + 0.045 * sq, 1 - 0.065 * sq, footX, footY));
    figure.current?.setAttribute("transform", css(F));
    shadow.current?.setAttribute("transform", css(scl(1 - v.hop * 0.025, 1 - v.hop * 0.02, footX, FLOOR + 1)));
    shadow.current?.setAttribute("opacity", (1 - v.hop * 0.035).toFixed(3));

    // Its shield, its hand: raised toward the gauge, or knocked loose and back.
    const S: M = chain(tr(5 * v.lift + 11 * v.burst + 9 * v.hold, -25 * v.lift - 16 * v.burst - 33 * v.hold), rot(15 * v.lift + 42 * v.burst + 7 * v.hold, lift[0], lift[1]));
    const parts = partsRef.current;
    parts.shield?.setAttribute("transform", css(S));
    // The gauge on its own shield reads what the big one reads.
    parts.needle?.setAttribute("transform", css(rot(known || hfNow === null ? a + v.tap - 270 - 38 : 0, 0, 3.2)));
    parts.face?.setAttribute("transform", css(tr(0, -5 * v.burst)));
    parts.body?.setAttribute("transform", css(scl(1 + 0.03 * v.burst, 1 - 0.05 * v.burst, 60, 102)));

    // The coin: on the shield, then through the air into the slot.
    const toStage = chain(F, d.toStage, S);
    const onShield = apply(toStage, shieldTop);
    const rest = apply(toStage, shoulder);
    const start: [number, number] = [rest[0] + 1.5, rest[1] - 6.4];
    const ctrl: [number, number] = [lerp(start[0], SLOT[0], 0.35), Math.min(start[1], SLOT[1]) - 34];
    const at = v.coinT > 0 ? quad(v.coinT, start, ctrl, SLOT) : start;
    const spin = Math.cos(v.coinT * Math.PI * 3);
    const k = 1 - v.coinIn * 0.55;
    coin.current?.setAttribute("transform", css(chain(tr(at[0], at[1]), rot(v.coinT * 40 + (v.coinIn > 0 ? SLOT_A + 90 - 40 : 0) * v.coinIn), scl(k * (0.35 + 0.65 * Math.abs(spin)), k))));
    coin.current?.setAttribute("opacity", (v.coinOn * (1 - v.coinIn)).toFixed(3));

    // What it repaid, rising from the slot as the needle eases back.
    if (paid.current) {
      const p = v.paid;
      paid.current.setAttribute("transform", css(tr(SLOT[0] - 4, SLOT[1] - 8 - p * 6)));
      paid.current.setAttribute("opacity", (p <= 1 ? p : Math.max(0, 2 - p)).toFixed(3));
    }

    // The slip it holds up when a limit stops it.
    slip.current?.setAttribute("transform", css(chain(tr(onShield[0] - (size === "lg" ? 30 : 20), onShield[1] + 2 + (1 - v.slip) * 6), rot(-4 + (1 - v.slip) * 4), scl(0.92 + 0.08 * v.slip, 0.92 + 0.08 * v.slip))));
    slip.current?.setAttribute("opacity", v.slip.toFixed(3));
  };

  const partsRef = useParts(drawing, d.html, ["shield", "needle", "face", "body"] as const, render);
  useRender([...Object.values(ch), tBefore, tAfter], render);

  // The dial's fixed marks: liquidation, its trigger, the owner's own line, minor ticks.
  const marks = useMemo(() => {
    const trigA = angleOf(0.5);
    const mine = typeof inputs.userTrigger === "number" ? angleOf(gaugeT(inputs.userTrigger, trig)) : null;
    const minor = [1.5, 2, 2.5, 4, 5, 7, 10, 20].filter((h) => Math.abs(h - trig) > 0.2).map((h) => angleOf(gaugeT(h, trig)));
    return { trigA, mine, minor };
  }, [trig, inputs.userTrigger]);

  const needLines = need ? wrapText(need, 22, 2) : [];
  const breath = state === "asleep" ? "doze" : state === "idle" || state === "alarmed" || state === "needs-you" ? "calm" : "none";
  const half = (a0: number, rIn: number, rOut: number) => ring(a0 - 180, a0, rIn, rOut);
  const house = `M${C[0] - R_HOUSE} ${C[1]}A${R_HOUSE} ${R_HOUSE} 0 0 1 ${C[0] + R_HOUSE} ${C[1]}V${C[1] + 17}Q${C[0] + R_HOUSE} ${C[1] + 25} ${C[0] + R_HOUSE - 8} ${C[1] + 25}H${C[0] - R_HOUSE + 8}Q${C[0] - R_HOUSE} ${C[1] + 25} ${C[0] - R_HOUSE} ${C[1] + 17}Z`;
  // A slender needle drawn pointing right from the pivot; `tip` draws only its last units, in Guard-1's colour.
  const needleD = (tip: number) => {
    const x0 = tip ? C[0] + R_IN - 1 - tip : C[0] - 8;
    const w0 = tip ? 0.62 : 1.4;
    return `M${x0} ${C[1] - w0}L${C[0] + R_IN - 1} ${C[1] - 0.4}L${C[0] + R_IN + 0.6} ${C[1]}L${C[0] + R_IN - 1} ${C[1] + 0.4}L${x0} ${C[1] + w0}Z`;
  };

  return (
    <>
      {/* ------------------------------------------------ the world, behind */}
      <svg className="sc-layer sc-back" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`${id}hs`} x1=".12" y1="0" x2=".78" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".32" stopColor="#eef1ea" />
            <stop offset=".72" stopColor="#c9d0c5" />
            <stop offset="1" stopColor="#7f8a80" />
          </linearGradient>
          <linearGradient id={`${id}rim`} x1="0" y1="0" x2="1" y2="1">
            <stop offset=".5" stopColor="#f6b0a3" stopOpacity="0" />
            <stop offset="1" stopColor="#f6b0a3" stopOpacity=".85" />
          </linearGradient>
          <radialGradient id={`${id}face`} cx=".42" cy=".2" r=".95">
            <stop offset="0" stopColor="#163a30" />
            <stop offset=".55" stopColor="#0a1c17" />
            <stop offset="1" stopColor="#040b09" />
          </radialGradient>
          <radialGradient id={`${id}glass`} cx=".28" cy=".1" r=".62">
            <stop offset="0" stopColor="#fff" stopOpacity=".17" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}col`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#3b4a45" />
            <stop offset=".35" stopColor="#1d2a26" />
            <stop offset="1" stopColor="#0a110f" />
          </linearGradient>
          <radialGradient id={`${id}cap`} cx=".35" cy=".3" r=".8">
            <stop offset="0" stopColor="#fbd3ca" />
            <stop offset=".5" stopColor="#ef7a6a" />
            <stop offset="1" stopColor="#8a463f" />
          </radialGradient>
          <radialGradient id={`${id}hot`}>
            <stop offset="0" stopColor="#f6465d" stopOpacity=".5" />
            <stop offset="1" stopColor="#f6465d" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${id}clip`}>
            <path d={`M${P(C)}L${P(pt(A_LIQ, 70))}A70 70 0 0 1 ${P(pt(360, 70))}Z`} />
          </clipPath>
        </defs>

        <Floor id={id} cx={168} w={158} />
        <circle ref={glow} cx={C[0]} cy={C[1] - 8} r="80" fill={`url(#${id}hot)`} opacity="0" />
        <FloorShadow x={C[0]} rx={32} id={`${id}gs`} tint="#f2f5ee" />

        <g ref={dial}>
          {/* the stand */}
          <path d={`M${C[0] - 6} ${C[1] + 24}H${C[0] + 6}V${FLOOR - 5}H${C[0] - 6}Z`} fill={`url(#${id}col)`} />
          <path d={`M${C[0] - 4.6} ${C[1] + 26}V${FLOOR - 6}`} stroke="#f2f5ee" strokeOpacity=".16" strokeWidth=".9" />
          <ellipse cx={C[0]} cy={FLOOR - 2.6} rx="23" ry="4.8" fill="#0b1411" />
          <ellipse cx={C[0]} cy={FLOOR - 3.8} rx="22" ry="4" fill={`url(#${id}col)`} />
          <path d={`M${C[0] - 18} ${FLOOR - 5.4}Q${C[0]} ${FLOOR - 8.6} ${C[0] + 18} ${FLOOR - 5.4}`} fill="none" stroke="#f2f5ee" strokeOpacity=".14" strokeWidth=".8" />

          {/* the housing: a bone instrument */}
          <path d={house} fill={`url(#${id}hs)`} />
          <path d={house} fill="none" stroke={`url(#${id}rim)`} strokeWidth="1.2" />
          <path d={`M${P(pt(194, R_HOUSE - 2.2))}A${R_HOUSE - 2.2} ${R_HOUSE - 2.2} 0 0 1 ${P(pt(246, R_HOUSE - 2.2))}`} fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />

          {/* the slot the coin goes into */}
          <g transform={`translate(${SLOT[0].toFixed(2)} ${SLOT[1].toFixed(2)}) rotate(${SLOT_A + 90})`}>
            <rect x="-7" y="-2.3" width="14" height="4.6" rx="2.3" fill="#9aa59b" />
            <rect x="-6" y="-1.25" width="12" height="2.3" rx="1.15" fill="#0b100e" />
            <path d="M-5.4 2.9H5.4" stroke="#fff" strokeOpacity=".8" strokeWidth=".7" strokeLinecap="round" />
          </g>

          {/* the face of the dial, ringed in Guard-1's own colour */}
          <path d={`M${C[0] - R_FACE - 1.6} ${C[1]}A${R_FACE + 1.6} ${R_FACE + 1.6} 0 0 1 ${C[0] + R_FACE + 1.6} ${C[1]}Z`} fill="#ef7a6a" />
          <path d={`M${C[0] - R_FACE} ${C[1]}A${R_FACE} ${R_FACE} 0 0 1 ${C[0] + R_FACE} ${C[1]}Z`} fill={`url(#${id}face)`} />
          <path d={`M${C[0] - R_FACE} ${C[1]}A${R_FACE} ${R_FACE} 0 0 1 ${C[0] + R_FACE} ${C[1]}`} fill="none" stroke="#000" strokeOpacity=".5" strokeWidth="1.6" />

          {/* below liquidation */}
          <path d={ring(180, A_LIQ, R_IN, R_OUT)} fill="#f6465d" opacity=".92" />
          {/* the filled band, turned into view by the needle's angle */}
          <g clipPath={`url(#${id}clip)`}>
            <g ref={bands}>
              <g ref={bone}>
                <path d={half(A_LIQ, R_IN, R_OUT)} fill="#f2f5ee" opacity=".9" />
              </g>
              <g ref={amber} opacity="0">
                <path d={half(A_LIQ, R_IN, R_OUT)} fill="#e8a33a" />
              </g>
              <g ref={red} opacity="0">
                <path d={half(A_LIQ, R_IN, R_OUT)} fill="#f6465d" />
              </g>
            </g>
          </g>
          {/* the empty track, faint */}
          <path d={ring(A_LIQ, 360, R_IN, R_OUT)} fill="#f2f5ee" opacity=".07" />

          {/* ticks: minor, then liquidation, its trigger, and the owner's own line */}
          {marks.minor.map((a, i) => (
            <path key={i} d={`M${P(pt(a, R_IN - 2))}L${P(pt(a, R_IN - 5))}`} stroke="#f2f5ee" strokeOpacity=".3" strokeWidth=".9" strokeLinecap="round" />
          ))}
          <path d={`M${P(pt(A_LIQ, R_OUT + 1))}L${P(pt(A_LIQ, R_IN - 5.5))}`} stroke="#f6465d" strokeWidth="1.6" strokeLinecap="round" />
          <path d={`M${P(pt(marks.trigA, R_OUT + 1))}L${P(pt(marks.trigA, R_IN - 6.5))}`} stroke="#f2f5ee" strokeWidth="1.7" strokeLinecap="round" />
          {marks.mine !== null ? <path d={`M${P(pt(marks.mine, R_OUT + 1))}L${P(pt(marks.mine, R_IN - 5.5))}`} stroke="#f6b0a3" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 1.5" /> : null}

          {/* the needle and its shadow */}
          <path ref={needleShade} d={needleD(0)} fill="#000" opacity={known || hfNow === null ? 0.42 : 0} />
          <g ref={needle} opacity={known || hfNow === null ? 1 : 0}>
            <path d={needleD(0)} fill="#f2f5ee" />
            <path d={needleD(8)} fill="#ef7a6a" />
          </g>
          <circle cx={C[0]} cy={C[1]} r="5" fill={`url(#${id}cap)`} />
          <circle cx={C[0]} cy={C[1]} r="1.6" fill="#2a1311" />
          <circle cx={C[0] - 1.5} cy={C[1] - 1.8} r="1" fill="#fff" opacity=".75" />

          {/* the glass */}
          <path d={`M${C[0] - R_FACE} ${C[1]}A${R_FACE} ${R_FACE} 0 0 1 ${C[0] + R_FACE} ${C[1]}Z`} fill={`url(#${id}glass)`} />

          {/* the readout window under the dial */}
          <rect x={C[0] - 25} y={C[1] + 5.5} width="50" height="15" rx="4.5" fill="#06100c" />
          <rect x={C[0] - 25} y={C[1] + 5.5} width="50" height="15" rx="4.5" fill="none" stroke="#000" strokeOpacity=".35" strokeWidth=".8" />
          <rect x={C[0] - 22} y={C[1] + 6.4} width="44" height=".7" rx=".35" fill="#fff" opacity=".06" />
          <text className="sc-t sc-t--num sc-t--b" x={C[0] - 39} y={C[1] + (size === "lg" ? 14.6 : 16.4)} textAnchor="middle" style={{ fill: "#b3263a", fontSize: size === "lg" ? 6.6 : 8 }}>
            1.00
          </text>
          {size === "lg" ? (
            <text className="sc-t" x={C[0] - 39} y={C[1] + 20.6} textAnchor="middle" style={{ fill: "#5d6b63", fontSize: 4.6 }}>
              liquidation
            </text>
          ) : null}
          <text ref={readout} className="sc-t sc-t--num sc-t--big" x={C[0]} y={C[1] + (typeof hfNow === "number" ? 17.2 : 15.6)} textAnchor="middle" style={{ fontSize: typeof hfNow === "number" ? (size === "lg" ? 11.5 : 12.5) : 7.5 }}>
            {typeof hfNow === "number" ? hfText(hfNow) : hfNow === null ? "No debt" : "Not read"}
          </text>
        </g>

        {/* the marks' figures, off the dial so the needle never crosses them */}
        <g className="sc-gauge-labels">
          {inputs.trigger !== null ? (
            <text className="sc-t sc-t--num sc-t--b" x={pt(marks.trigA, R_HOUSE + 7)[0]} y={pt(marks.trigA, R_HOUSE + 7)[1]} textAnchor="middle">
              <tspan className="sc-t--dim" style={{ fontWeight: 500 }}>{size === "lg" ? "its trigger " : "trigger "}</tspan>
              {hfText(inputs.trigger)}
            </text>
          ) : null}
          {marks.mine !== null ? (
            <text className="sc-t sc-t--num" x={pt(marks.mine, R_HOUSE + 6)[0]} y={pt(marks.mine, R_HOUSE + 6)[1] + 2} textAnchor="end" style={{ fill: "#f6b0a3" }}>
              yours {hfText(inputs.userTrigger as number)}
            </text>
          ) : null}
        </g>
        {/* its plaque */}
        <text className="sc-t sc-t--faint sc-lg-only" x={C[0]} y={FLOOR + 17} textAnchor="middle">
          Health factor
        </text>
      </svg>

      {/* ------------------------------------------------ the agent */}
      <svg className="sc-layer sc-actor" data-breath={breath} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false" style={{ transformOrigin: `${((footX / W) * 100).toFixed(2)}% ${((footY / H) * 100).toFixed(2)}%` }}>
        <defs>
          <CoinDefs id={id} />
        </defs>
        <g ref={shadow}>
          <FloorShadow x={footX} rx={30} id={`${id}as`} tint="#ef7a6a" />
        </g>
        <g ref={figure}>
          <Figure html={d.html} frame={d.rig.frame} box={d.box} svgRef={drawing} />
        </g>
        <g ref={slip} opacity="0">
          <Slip text="Needs you" lines={size === "lg" ? needLines : []} width={size === "lg" ? 96 : 64} />
        </g>
        <g ref={coin} opacity="0">
          <Coin id={id} />
        </g>
        {inputs.repaid ? (
          <text ref={paid} className="sc-t sc-t--num sc-t--b" textAnchor="end" opacity="0">
            repaid {mask(usdtText(inputs.repaid))}
          </text>
        ) : null}
      </svg>
    </>
  );
}
