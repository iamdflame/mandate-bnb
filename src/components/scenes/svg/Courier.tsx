"use client";

/**
 * Courier: the agent that takes idle cash out to where it earns, and comes
 * back with the receipt.
 *
 * Home is beside the account's cash; across the floor stands the door to
 * where it supplies, with that place's rate over it. On a supply it lifts a
 * coin onto its head, hops to the door and through it, and comes back with a
 * receipt card: what it moved, where, at what rate, and the transaction.
 * The card then stands on the floor until a newer run says otherwise.
 *
 * Every figure is the run's: the idle amount, the rate, the receipt's lines.
 */

import { useRef } from "react";
import { animate } from "motion/react";
import type { SceneProps, SceneState } from "../contract";
import type { CharacterState } from "@/components/characters/Agent";
import { pctText, shortTx, usdtText } from "@/lib/scenes/words";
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

const HOME = 118;
const DOOR = 266;
const AT = { x: HOME, y: FLOOR, side: 112 };
const CASH = 46;
const CARD = { x: 192, w: 66, h: 46 };

type K = "walk" | "stride" | "gone" | "coinT" | "coinOn" | "slipOn" | "card" | "cardOn" | "squash" | "hop" | "burst" | "slip" | "dim" | "read";
const BASE: Record<K, number> = { walk: 0, stride: 0, gone: 0, coinT: 0, coinOn: 0, slipOn: 0, card: 1, cardOn: 1, squash: 0, hop: 0, burst: 0, slip: 0, dim: 0, read: 0 };

function pose(s: SceneState): Partial<Record<K, number>> {
  if (s === "asleep") return { dim: 1, squash: 0.25 };
  if (s === "needs-you") return { slip: 1 };
  return {};
}

const sec = (ms: number) => ms / 1000;

function beat(s: SceneState) {
  if (s === "acting")
    return (ch: Channels<K>) => {
      ch.card.jump(0);
      ch.cardOn.jump(0);
      ch.slipOn.jump(0);
      ch.coinT.jump(0);
      ch.stride.jump(0);
      return animate([
        // a coin from the account's cash onto its head
        [ch.coinOn, [0, 1], { duration: sec(120), at: 0 }],
        [ch.coinT, [0, 1], { duration: sec(380), ease: [0.3, 0, 0.3, 1], at: 0 }],
        [ch.squash, [0, 0.5, 0], { duration: sec(300), ease: "easeOut", at: 0.3 }],
        // three hops to the door, and through it
        [ch.walk, [0, 1], { duration: sec(960), ease: [0.45, 0, 0.55, 1], at: 0.48 }],
        [ch.stride, [0, 3], { duration: sec(960), ease: "linear", at: 0.48 }],
        [ch.gone, [0, 1], { duration: sec(200), ease: "easeIn", at: 1.3 }],
        // back with the receipt in place of the coin
        [ch.coinOn, [1, 0], { duration: 0.01, at: 1.52 }],
        [ch.slipOn, [0, 1], { duration: 0.01, at: 1.52 }],
        [ch.gone, [1, 0], { duration: sec(200), ease: "easeOut", at: 1.84 }],
        [ch.walk, [1, 0.72], { duration: sec(420), ease: [0.3, 0, 0.3, 1], at: 1.9 }],
        [ch.stride, [3, 4], { duration: sec(420), ease: "linear", at: 1.9 }],
      ]);
    };
  if (s === "celebrating")
    return (ch: Channels<K>) => {
      ch.slipOn.jump(1);
      ch.card.jump(0);
      ch.cardOn.jump(0);
      return animate([
        [ch.walk, [ch.walk.get(), 0], { duration: sec(520), ease: [0.3, 0, 0.3, 1], at: 0 }],
        [ch.stride, [4, 5], { duration: sec(520), ease: "linear", at: 0 }],
        // the receipt goes up where it can be read
        [ch.cardOn, [0, 1], { duration: 0.01, at: 0.56 }],
        [ch.slipOn, [1, 0], { duration: 0.01, at: 0.56 }],
        [ch.card, [0, 1], { type: "spring", stiffness: 210, damping: 19, at: 0.56 }],
        [ch.squash, [0, 0.45], { duration: sec(110), ease: "easeOut", at: 0.62 }],
        [ch.squash, [0.45, -0.4], { duration: sec(200), ease: "easeOut", at: 0.73 }],
        [ch.hop, [0, 7], { duration: sec(230), ease: [0.2, 0.8, 0.4, 1], at: 0.73 }],
        [ch.hop, [7, 0], { duration: sec(210), ease: [0.6, 0, 0.8, 0.4], at: 0.96 }],
        [ch.squash, [-0.4, 0.4], { duration: sec(100), ease: "easeIn", at: 1.06 }],
        [ch.squash, [0.4, 0], { type: "spring", stiffness: 260, damping: 14, at: 1.16 }],
      ]);
    };
  if (s === "checking")
    return (ch: Channels<K>) =>
      animate([
        [ch.read, [0, 1], { duration: sec(220), ease: "easeOut", at: 0.15 }],
        [ch.read, [1, 0], { duration: sec(500), ease: "easeIn", at: 0.7 }],
      ]);
  if (s === "failing")
    return (ch: Channels<K>) =>
      animate([
        [ch.squash, [0, 0.8], { duration: sec(140), ease: "easeOut", at: 0 }],
        [ch.burst, [0, 1], { duration: sec(280), ease: [0.15, 0.9, 0.3, 1], at: 0.08 }],
        [ch.squash, [0.8, -0.25], { duration: sec(200), ease: "easeOut", at: 0.14 }],
        [ch.burst, [1, 0], { type: "spring", stiffness: 160, damping: 13, at: 0.56 }],
        [ch.squash, [-0.25, 0], { type: "spring", stiffness: 220, damping: 15, at: 0.56 }],
      ]);
  return null;
}

function faceOf(s: SceneState): { face: CharacterState; look: [number, number] | null } {
  if (s === "asleep") return { face: "dozing", look: null };
  if (s === "failing") return { face: "failed", look: null };
  if (s === "celebrating") return { face: "delivered", look: null };
  if (s === "acting") return { face: "working", look: [1.6, -0.6] };
  if (s === "checking") return { face: "awake", look: [1.8, -1.2] };
  if (s === "alarmed") return { face: "working", look: [1.8, -1.2] };
  if (s === "needs-you") return { face: "awake", look: [0, 0.5] };
  return { face: "awake", look: [-0.9, 0.3] };
}

export default function Courier({ agent, state, inputs, play, moving, reduced, size, need }: SceneProps<"courier">) {
  // In the app, hidden values hide the cash it carries too.
  const mask = useMask();
  const id = useSceneId("c");
  const active = moving && !reduced;
  const { face, look } = faceOf(state);
  const d = useDrawing(agent, { state: face, size, at: AT, omit: ["ground", "coin", "spot"], look });
  const sprout = d.rig.props.sprout!;
  const ch = useChannels(BASE);
  useStates({ ch, state, play, active, pose, beat, base: BASE });

  const hasReceipt = !!(inputs.amount && inputs.receiptTx) && state !== "failing";

  const figure = useRef<SVGGElement>(null);
  const drawing = useRef<SVGSVGElement>(null);
  const shadow = useRef<SVGGElement>(null);
  const coin = useRef<SVGGElement>(null);
  const carried = useRef<SVGGElement>(null);
  const card = useRef<SVGGElement>(null);
  const slip = useRef<SVGGElement>(null);
  const sign = useRef<SVGGElement>(null);
  const rate = useRef<SVGTextElement>(null);

  const render = () => {
    const v = Object.fromEntries(Object.entries(ch).map(([k, mv]) => [k, (mv as { get(): number }).get()])) as Record<K, number>;
    const x = lerp(HOME, DOOR, v.walk);
    const hopH = Math.abs(Math.sin(Math.PI * v.stride)) * 6.5;
    const land = Math.max(0, 1 - Math.abs(Math.sin(Math.PI * v.stride)) * 3) * (v.stride > 0 && v.stride % 1 !== 0 ? 0.35 : 0);
    const sq = v.squash + land;
    const F: M = chain(tr(x - HOME, -v.hop - hopH), scl(1 + 0.045 * sq, 1 - 0.065 * sq, x, FLOOR), tr(0, 0));
    figure.current?.setAttribute("transform", css(F));
    figure.current?.setAttribute("opacity", (1 - v.gone).toFixed(3));
    shadow.current?.setAttribute("transform", css(chain(tr(x - HOME, 0), scl(1 - (v.hop + hopH) * 0.03, 1, x, FLOOR + 1))));
    shadow.current?.setAttribute("opacity", (1 - v.gone).toFixed(3));

    // Its sprout pops loose on a failure, and settles back.
    const parts = partsRef.current;
    parts.sprout?.setAttribute("transform", css(chain(tr(6 * v.burst, -12 * v.burst), rot(28 * v.burst, sprout.x, sprout.y))));
    parts.face?.setAttribute("transform", css(tr(0, -4 * v.burst)));

    // What it carries rides on its head, beside the sprout.
    const head = apply(chain(F, d.toStage), [sprout.x + 13, sprout.y + 4]);
    const from: [number, number] = [CASH, FLOOR - 26];
    const onHead: [number, number] = [head[0], head[1] - 5];
    const c = v.coinT < 1 ? quad(v.coinT, from, [lerp(from[0], onHead[0], 0.5), Math.min(from[1], onHead[1]) - 28], onHead) : onHead;
    coin.current?.setAttribute("transform", css(chain(tr(c[0], c[1]), scl(0.35 + 0.65 * Math.abs(Math.cos(v.coinT * Math.PI * 2)), 1))));
    coin.current?.setAttribute("opacity", (v.coinOn * (1 - v.gone)).toFixed(3));
    carried.current?.setAttribute("transform", css(chain(tr(onHead[0], onHead[1] + 2), rot(-8), scl(0.42, 0.42))));
    carried.current?.setAttribute("opacity", (v.slipOn * (1 - v.gone)).toFixed(3));

    // The receipt, up where it can be read: grows from its head to its spot.
    const k = clamp01(v.card);
    const at: [number, number] = [lerp(onHead[0], CARD.x, k), lerp(onHead[1], FLOOR - 4, k)];
    card.current?.setAttribute("transform", css(chain(tr(at[0], at[1]), rot(lerp(-8, -3, k)), scl(lerp(0.42, 1, k), lerp(0.42, 1, k)))));
    card.current?.setAttribute("opacity", (hasReceipt ? v.cardOn : 0).toFixed(3));

    // Asleep, the door's sign dims; a look reads its rate again.
    sign.current?.setAttribute("opacity", (1 - v.dim * 0.45).toFixed(3));
    rate.current?.setAttribute("opacity", (1 - 0.65 * Math.sin(Math.PI * clamp01(v.read))).toFixed(3));

    // A limit stops it: the slip on its sprout, like a flag.
    const tip = apply(chain(F, d.toStage), [sprout.x, sprout.tip]);
    slip.current?.setAttribute("transform", css(chain(tr(tip[0] + 8, tip[1] - 1 + (1 - v.slip) * 6), rot(-4 + (1 - v.slip) * 4), scl(0.92 + 0.08 * v.slip, 0.92 + 0.08 * v.slip))));
    slip.current?.setAttribute("opacity", v.slip.toFixed(3));
  };

  const partsRef = useParts(drawing, d.html, ["sprout", "face"] as const, render);
  useRender(Object.values(ch), render);

  const idleText = inputs.idle === null || inputs.idle === undefined ? null : mask(usdtText(inputs.idle));
  const rateText = inputs.apr === null ? "" : pctText(inputs.apr);
  const needLines = need ? wrapText(need, 22, 2) : [];
  const breath = state === "asleep" ? "doze" : state === "idle" || state === "alarmed" || state === "needs-you" ? "calm" : "none";
  // Coins only for cash that is there: none for an amount the run did not read, none for nothing idle.
  const idleAmount = inputs.idle === null || inputs.idle === undefined ? null : Number(inputs.idle);
  const coinStack = idleAmount !== null && Number.isFinite(idleAmount) && idleAmount > 0 ? [0, 1, 2] : [];

  // The door: two pillars and an arch; the agent goes in between them.
  const arch = (w: number, top: number) => `M${DOOR - w} ${FLOOR}V${top + w}A${w} ${w} 0 0 1 ${DOOR + w} ${top + w}V${FLOOR}`;

  return (
    <>
      <svg className="sc-layer sc-back" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <defs>
          <CoinDefs id={id} />
          <linearGradient id={`${id}bone`} x1=".1" y1="0" x2=".7" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".4" stopColor="#e9ede5" />
            <stop offset="1" stopColor="#8f9b91" />
          </linearGradient>
          <linearGradient id={`${id}in`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#02090a" />
            <stop offset=".75" stopColor="#06150f" />
            <stop offset="1" stopColor="#0d2a20" />
          </linearGradient>
          <linearGradient id={`${id}edge`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b07a24" />
            <stop offset="1" stopColor="#7a5418" />
          </linearGradient>
        </defs>
        <Floor id={id} cx={170} w={170} />

        {/* the account's cash */}
        <FloorShadow x={CASH} rx={22} id={`${id}cs`} tint="#f4cf86" />
        <rect x={CASH - 21} y={FLOOR - 13} width="42" height="13" rx="3.5" fill={`url(#${id}bone)`} />
        <rect x={CASH - 19} y={FLOOR - 12} width="38" height=".8" rx=".4" fill="#fff" opacity=".9" />
        {/* the cash only when the run read some: unknown or none is drawn as an empty plinth, never as money */}
        {coinStack.map((i) => (
          <g key={i} transform={`translate(${CASH} ${FLOOR - 16 - i * 4.2})`}>
            <ellipse cx="0" cy="1.6" rx="11.5" ry="3.8" fill={`url(#${id}edge)`} />
            <ellipse cx="0" cy="0" rx="11.5" ry="3.8" fill={`url(#${id}k)`} />
            <ellipse cx="0" cy="0" rx="7.5" ry="2.3" fill="none" stroke="#b07a24" strokeOpacity=".6" strokeWidth=".7" />
          </g>
        ))}
        {idleText !== null ? (
          <text className="sc-t sc-t--num sc-t--dim" x={CASH} y={FLOOR + 13} textAnchor="middle">
            {size === "lg" ? `idle ${idleText}` : idleText}
          </text>
        ) : null}

        {/* the way in: the dark inside of the door */}
        <path d={`${arch(17, 78)}Z`} fill={`url(#${id}in)`} />
      </svg>

      <svg className="sc-layer sc-actor" data-breath={breath} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false" style={{ transformOrigin: `${((HOME / W) * 100).toFixed(2)}% ${((FLOOR / H) * 100).toFixed(2)}%`, ["--sc-spark-delay" as string]: "0.56s" }}>
        <defs>
          <CoinDefs id={`${id}a`} />
        </defs>
        <g ref={shadow}>
          <FloorShadow x={HOME} rx={28} id={`${id}as`} tint="#6fcf6a" />
        </g>
        <g ref={figure}>
          <Figure html={d.html} frame={d.rig.frame} box={d.box} svgRef={drawing} />
        </g>
        <g ref={coin} opacity="0">
          <Coin id={`${id}a`} />
        </g>
        {/* the receipt it carries home, folded small */}
        <g ref={carried} opacity="0">
          <Receipt amount={inputs.amount} to={inputs.destination} apr={inputs.apr} tx={inputs.receiptTx ?? null} lg={false} />
        </g>
        <g ref={slip} opacity="0">
          <Slip text="Needs you" lines={size === "lg" ? needLines : []} width={size === "lg" ? 96 : 64} />
        </g>
      </svg>

      <svg className="sc-layer sc-front" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`${id}pil`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset=".45" stopColor="#dfe5dc" />
            <stop offset="1" stopColor="#8f9b91" />
          </linearGradient>
        </defs>
        <FloorShadow x={DOOR} rx={30} id={`${id}ds`} tint="#f2f5ee" />
        {/* the door's frame, in front of whoever goes through it */}
        <path d={arch(21.5, 74)} fill="none" stroke={`url(#${id}pil)`} strokeWidth="9" />
        <path d={arch(17, 78)} fill="none" stroke="#000" strokeOpacity=".35" strokeWidth="1.2" />
        <rect x={DOOR - 29} y={FLOOR - 4} width="58" height="5" rx="2" fill="#c9d0c5" />
        <g ref={sign}>
          <text className="sc-t sc-t--dim" x={DOOR} y={size === "lg" ? 50 : 46} textAnchor="middle">
            {inputs.destination}
          </text>
          <text ref={rate} className="sc-t sc-t--num sc-t--big" x={DOOR} y={size === "lg" ? 64 : 64} textAnchor="middle" style={{ fontSize: size === "lg" ? 11 : 13 }}>
            {rateText}
          </text>
          {size === "lg" && inputs.elsewhere ? (
            <text className="sc-t sc-t--faint sc-t--num" x={DOOR} y={FLOOR + 13} textAnchor="middle" style={{ fontSize: 5.4 }}>
              {inputs.elsewhere.name} {pctText(inputs.elsewhere.apr)}, which it may not use
            </text>
          ) : null}
        </g>
        {/* the receipt it brought back, standing where it can be read */}
        <g ref={card} opacity="0">
          <Receipt amount={inputs.amount} to={inputs.destination} apr={inputs.apr} tx={inputs.receiptTx ?? null} lg={size === "lg"} />
        </g>
      </svg>
    </>
  );
}

/** A receipt card, drawn about its bottom centre: what moved, where, at what rate, and the transaction. */
function Receipt({ amount, to, apr, tx, lg }: { amount: string | null; to: string; apr: number | null; tx: string | null; lg: boolean }) {
  const mask = useMask();
  const w = CARD.w;
  const h = lg ? CARD.h : 30;
  return (
    <g>
      <rect x={-w / 2 + 1.6} y={-h + 2.6} width={w} height={h} rx="3.5" fill="#000" opacity=".3" />
      <rect x={-w / 2} y={-h} width={w} height={h} rx="3.5" fill="#f2f5ee" />
      <path d={`M${-w / 2 + 6} ${-h + 14.5}H${w / 2 - 6}`} stroke="#0b0d0e" strokeOpacity=".12" strokeWidth=".6" strokeDasharray="1.6 1.4" />
      <text className="sc-t sc-t--ink sc-t--b sc-t--num" x={-w / 2 + 6} y={-h + 10} style={{ fontSize: lg ? 6.6 : 8.4 }}>
        {amount ? mask(usdtText(amount)) : ""}
      </text>
      <text className="sc-t sc-t--ink" x={-w / 2 + 6} y={-h + (lg ? 22 : 25)} style={{ fontSize: lg ? 5.2 : 7.4 }}>
        to {to}
        {apr !== null && lg ? ` at ${pctText(apr)}` : ""}
      </text>
      {lg ? (
        <>
          <text className="sc-t sc-t--ink" x={-w / 2 + 6} y={-h + 30} style={{ fontSize: 5.2, opacity: 0.7 }}>
            a year
          </text>
          <text className="sc-t sc-t--ink" x={-w / 2 + 6} y={-h + 40} style={{ fontSize: 5, fontFamily: "var(--f-mono, monospace)", opacity: 0.8 }}>
            {tx ? shortTx(tx) : ""}
          </text>
        </>
      ) : null}
      <circle cx={w / 2 - 8} cy={-h + 8} r="3.2" fill="#13b98a" />
      <path d={`M${w / 2 - 9.6} ${-h + 8}l1.2 1.2 2.2 -2.4`} fill="none" stroke="#0b0d0e" strokeWidth=".9" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}
