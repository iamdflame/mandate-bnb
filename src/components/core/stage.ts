/**
 * The wallet's core, drawn: the wallet at the centre as a sphere of light,
 * the places its money works either side (Venus with its health gauge,
 * PancakeSwap with BNB's price against each position's range), the market
 * below when the wallet hired from it, and every agent on the wallet at its
 * post, on a leash from the wallet.
 *
 * What moves, and why:
 *   ambient   the sphere turns and the leashes flow: the stage is on. Never an event.
 *   clocks    each agent's ring fills toward its next look, from its own cadence.
 *   events    only a recorded turn or hire plays: a look is a scan to the place
 *             it reads and the reading back; an action is money moving along
 *             the path it took; a failure flashes red. Each lasts a few seconds.
 *
 * Pure canvas 2D. The caller owns the clock, the canvas size and the events.
 */

import { drawBot, rgba, lighten, AMBER, COLOR, SEAL, type BotState } from "@/components/lab/core/bot";
import type { CoreAgent, CoreEvent, CoreNode } from "@/lib/core/wallet";
import { rng } from "@/lib/lab/kit";

export const RED = "#ff6b5e";
const BONE = "#d7e2e4";
const MONEY = "#7dffc8";

// ---------------------------------------------------------------- layout

export interface Spot {
  x: number;
  y: number;
  r: number;
}
export interface BotSpot {
  ref: string;
  x: number;
  y: number;
  size: number;
}
export interface StageLayout {
  w: number;
  h: number;
  phone: boolean;
  vault: Spot;
  nodes: Partial<Record<CoreNode, Spot>>;
  bots: BotSpot[];
  byRef: Map<string, BotSpot>;
  stars: [number, number, number][];
  sphere: [number, number, number][];
}

/** How many hired agents the market shows beside it; the rest are counted. */
export const MARKET_SHOWN = 4;

function spread(n: number, gap: number): number[] {
  return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);
}

export function layoutStage(w: number, h: number, agents: CoreAgent[], phone: boolean): StageLayout {
  const at = (n: CoreNode) => agents.filter((a) => a.node === n);
  const venus = at("venus");
  const pool = at("pool");
  const hired = at("market").slice(0, MARKET_SHOWN);
  const market = hired.length > 0;
  const nodes: StageLayout["nodes"] = {};
  const bots: BotSpot[] = [];
  let vault: Spot;
  if (!phone) {
    // With both places the wallet sits centred between them; with one, the three (wallet, agents, place) share
    // the width instead of leaving the empty side's half of the stage blank.
    const one = venus.length > 0 !== pool.length > 0;
    const vx = !one ? 0.5 : pool.length ? 0.32 : 0.68;
    const bx = { venus: one ? 0.44 : 0.31, pool: one ? 0.56 : 0.69 };
    const nx = { venus: one ? 0.2 : 0.13, pool: one ? 0.8 : 0.87 };
    vault = { x: w * vx, y: h * (market ? 0.42 : 0.5), r: Math.min(h * 0.17, w * 0.1) };
    const nr = Math.min(h * 0.1, 56);
    if (venus.length) nodes.venus = { x: w * nx.venus, y: h * 0.46, r: nr };
    if (pool.length) nodes.pool = { x: w * nx.pool, y: h * 0.46, r: nr };
    if (market) nodes.market = { x: w * vx, y: h * 0.86, r: nr * 0.62 };
    const size = Math.min(78, h * 0.14);
    const gap = Math.min(h * 0.42, 250);
    spread(venus.length, gap).forEach((dy, i) => bots.push({ ref: venus[i]!.ref, x: w * bx.venus, y: h * 0.45 + dy, size }));
    spread(pool.length, gap).forEach((dy, i) => bots.push({ ref: pool[i]!.ref, x: w * bx.pool, y: h * 0.45 + dy, size }));
    hired.forEach((a, i) => bots.push({ ref: a.ref, x: w * vx + (i % 2 ? 1 : -1) * w * (0.13 + Math.floor(i / 2) * 0.11), y: h * 0.84, size: size * 0.7 }));
  } else {
    vault = { x: w * 0.5, y: h * 0.25, r: Math.min(w * 0.15, 64) };
    const nr = Math.min(w * 0.085, 36);
    if (venus.length) nodes.venus = { x: w * 0.25, y: h * 0.8, r: nr };
    if (pool.length) nodes.pool = { x: w * 0.75, y: h * 0.8, r: nr };
    // Without the other place, the one place sits centred under its agents.
    if (venus.length && !pool.length) nodes.venus = { x: w * 0.5, y: h * 0.8, r: nr };
    if (pool.length && !venus.length) nodes.pool = { x: w * 0.5, y: h * 0.8, r: nr };
    if (market) nodes.market = { x: w * 0.5, y: h * 0.93, r: nr * 0.6 };
    const size = Math.min(52, w * 0.13);
    // Every agent of the wallet's own places on one row, at its own side; hired ones between the places.
    const row = [...venus, ...pool];
    const cols = row.length;
    row.forEach((a, i) => bots.push({ ref: a.ref, x: w * ((i + 0.5) / cols), y: h * 0.52, size }));
    hired.forEach((a, i) => bots.push({ ref: a.ref, x: w * 0.5 + (i % 2 ? 1 : -1) * w * (0.12 + Math.floor(i / 2) * 0.1), y: h * 0.68, size: size * 0.75 }));
  }
  const r = rng(`stars${Math.round(w)}x${Math.round(h)}`);
  const stars: [number, number, number][] = Array.from({ length: phone ? 70 : 160 }, () => [r() * w, r() * h, r()]);
  // The sphere's points, evenly over a ball (a Fibonacci lattice), unit radius.
  const n = phone ? 240 : 420;
  const sphere: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const rr = Math.sqrt(1 - y * y);
    const th = i * Math.PI * (3 - Math.sqrt(5));
    sphere.push([Math.cos(th) * rr, y, Math.sin(th) * rr]);
  }
  return { w, h, phone, vault, nodes, bots, byRef: new Map(bots.map((b) => [b.ref, b])), stars, sphere };
}

// ---------------------------------------------------------------- sprites

const sprites = new Map<string, HTMLCanvasElement>();
function sprite(kind: "g" | "d", color: string): HTMLCanvasElement {
  const key = kind + color;
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  const s = kind === "g" ? 64 : 32;
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  if (kind === "g") {
    gr.addColorStop(0, rgba(color, 0.85));
    gr.addColorStop(0.22, rgba(color, 0.32));
    gr.addColorStop(0.55, rgba(color, 0.08));
    gr.addColorStop(1, rgba(color, 0));
  } else {
    gr.addColorStop(0, rgba(color, 1));
    gr.addColorStop(0.55, rgba(color, 1));
    gr.addColorStop(0.75, rgba(color, 0.35));
    gr.addColorStop(1, rgba(color, 0));
  }
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
  sprites.set(key, c);
  return c;
}
const glow = (c: string) => sprite("g", c);
const dot = (c: string) => sprite("d", c);

// ---------------------------------------------------------------- state

/** One recorded event playing on the stage, from `start` on the stage clock. */
export interface Play {
  e: CoreEvent;
  start: number;
  /** How it came: as it landed, the newest turn shown on open, a replay asked for. */
  how: "live" | "intro" | "replay";
}

export const PLAY_MS: Record<CoreEvent["kind"], number> = { look: 2600, would: 2600, skip: 0, fail: 2800, act: 4600, hire: 4000 };

export interface Gauge {
  /** Venus: the loan's health factor (null: no loan) and the trigger its guard acts under. */
  venus: { hf: number | null; trigger: number | null; collateralUsd: number | null; borrowUsd: number | null; suppliedUsd?: number | null } | null;
  /** The pool: BNB's price now, the range of the position our agent keeps, and the wallet's other positions. */
  pool: { price: number | null; managed: { lo: number; hi: number } | null; others: { lo: number; hi: number }[] } | null;
}

export interface StageState {
  /** ms on the stage clock */
  t: number;
  /** ms since epoch, for the clocks (the replayed time during a replay) */
  now: number;
  still: boolean;
  agents: CoreAgent[];
  gauge: Gauge;
  plays: Play[];
  hover: string | null;
  /** A replay is running: the leashes stop flowing so nothing reads as live. */
  replaying: boolean;
}

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (p: number) => 1 - (1 - clamp(p)) ** 3;
const window01 = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

/** The colour an agent's work is drawn in. */
export const colorOf = (a: Pick<CoreAgent, "job" | "state">) => (a.state === "needs" ? AMBER : a.job ? COLOR[a.job] : "#9fb0b6");

// ---------------------------------------------------------------- the gauges

/** The gauges sweep 270 degrees, starting bottom-left. */
const G0 = Math.PI * 0.75;
const GS = Math.PI * 1.5;
/** Health factor on the gauge: log scale, 1 (liquidation) to 100. */
export const hfPos = (hf: number) => clamp(Math.log10(Math.max(1, hf)) / 2);

function arc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, p0: number, p1: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, G0 + GS * p0, G0 + GS * p1);
}

function planet(ctx: CanvasRenderingContext2D, s: Spot, tint: string, pulse: number) {
  const g = ctx.createRadialGradient(s.x - s.r * 0.35, s.y - s.r * 0.4, s.r * 0.1, s.x, s.y, s.r);
  g.addColorStop(0, "#1b2a30");
  g.addColorStop(0.7, "#0b1317");
  g.addColorStop(1, "#060a0c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(tint, 0.28 + pulse * 0.5);
  ctx.lineWidth = 1;
  ctx.stroke();
  if (pulse > 0) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = pulse * 0.8;
    const z = s.r * (2.4 + (1 - pulse) * 0.8);
    ctx.drawImage(glow(tint), s.x - z, s.y - z, z * 2, z * 2);
    ctx.restore();
  }
}

function drawVenus(ctx: CanvasRenderingContext2D, s: Spot, g: Gauge["venus"], pulse: number) {
  planet(ctx, s, BONE, pulse);
  const R = s.r + 12;
  ctx.lineCap = "round";
  // the track
  ctx.strokeStyle = "rgba(170,205,212,0.12)";
  ctx.lineWidth = 6;
  arc(ctx, s.x, s.y, R, 0, 1);
  ctx.stroke();
  // ticks: 1 (liquidation), 1.5, 2, 3, 5, 10, 20, 50, 100
  for (const v of [1, 1.5, 2, 3, 5, 10, 20, 50, 100]) {
    const a = G0 + GS * hfPos(v);
    const big = v === 1 || v === 10 || v === 100;
    ctx.strokeStyle = v === 1 ? rgba(RED, 0.9) : `rgba(170,205,212,${big ? 0.4 : 0.2})`;
    ctx.lineWidth = v === 1 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(s.x + (R + 6) * Math.cos(a), s.y + (R + 6) * Math.sin(a));
    ctx.lineTo(s.x + (R + (big ? 12 : 9)) * Math.cos(a), s.y + (R + (big ? 12 : 9)) * Math.sin(a));
    ctx.stroke();
  }
  if (!g) return;
  if (g.trigger !== null) {
    const a = G0 + GS * hfPos(g.trigger);
    ctx.strokeStyle = rgba(AMBER, 0.95);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x + (R - 7) * Math.cos(a), s.y + (R - 7) * Math.sin(a));
    ctx.lineTo(s.x + (R + 12) * Math.cos(a), s.y + (R + 12) * Math.sin(a));
    ctx.stroke();
  }
  if (g.hf === null) return;
  const p = hfPos(g.hf);
  const tone = g.trigger !== null && g.hf < g.trigger ? RED : g.trigger !== null && g.hf < g.trigger * 1.25 ? AMBER : SEAL;
  ctx.save();
  ctx.shadowColor = tone;
  ctx.shadowBlur = 10;
  ctx.strokeStyle = tone;
  ctx.lineWidth = 6;
  arc(ctx, s.x, s.y, R, 0, p);
  ctx.stroke();
  ctx.restore();
  const a = G0 + GS * p;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(glow(tone), s.x + R * Math.cos(a) - 14, s.y + R * Math.sin(a) - 14, 28, 28);
  ctx.restore();
  ctx.fillStyle = "#f2fffa";
  ctx.beginPath();
  ctx.arc(s.x + R * Math.cos(a), s.y + R * Math.sin(a), 3.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawPool(ctx: CanvasRenderingContext2D, s: Spot, g: Gauge["pool"], t: number, still: boolean, pulse: number) {
  planet(ctx, s, BONE, pulse);
  const R = s.r + 12;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(170,205,212,0.12)";
  ctx.lineWidth = 6;
  arc(ctx, s.x, s.y, R, 0, 1);
  ctx.stroke();
  if (!g || g.price === null) return;
  const all = [g.price, ...(g.managed ? [g.managed.lo, g.managed.hi] : []), ...g.others.flatMap((o) => [o.lo, o.hi])];
  const lo = Math.min(...all) * 0.96;
  const hi = Math.max(...all) * 1.04;
  const pos = (v: number) => clamp((v - lo) / (hi - lo));
  for (const o of g.others) {
    ctx.strokeStyle = "rgba(170,205,212,0.3)";
    ctx.lineWidth = 6;
    arc(ctx, s.x, s.y, R, pos(o.lo), Math.max(pos(o.hi), pos(o.lo) + 0.008));
    ctx.stroke();
  }
  const price = pos(g.price);
  if (g.managed) {
    const out = g.price < g.managed.lo || g.price > g.managed.hi;
    const color = COLOR.range;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    arc(ctx, s.x, s.y, R, pos(g.managed.lo), Math.max(pos(g.managed.hi), pos(g.managed.lo) + 0.01));
    ctx.stroke();
    ctx.restore();
    if (out) {
      // the distance the price is out of its range, dashed red, flowing toward the range
      ctx.save();
      ctx.setLineDash([3, 5]);
      ctx.lineDashOffset = still ? 0 : -t / 60;
      ctx.strokeStyle = rgba(RED, 0.75);
      ctx.lineWidth = 2;
      const edge = g.price < g.managed.lo ? pos(g.managed.lo) : pos(g.managed.hi);
      arc(ctx, s.x, s.y, R - 10, Math.min(price, edge), Math.max(price, edge));
      ctx.stroke();
      ctx.restore();
    }
  }
  const a = G0 + GS * price;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(glow("#ffffff"), s.x + R * Math.cos(a) - 14, s.y + R * Math.sin(a) - 14, 28, 28);
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(s.x + R * Math.cos(a), s.y + R * Math.sin(a), 3.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawMarket(ctx: CanvasRenderingContext2D, s: Spot, pulse: number) {
  planet(ctx, s, BONE, pulse);
  ctx.strokeStyle = "rgba(170,205,212,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    const x = s.x + s.r * 0.5 * Math.cos(a);
    const y = s.y + s.r * 0.5 * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
}

// ---------------------------------------------------------------- paths

/** A point on the curved path from a to b (p 0..1), bowed to one side. */
function along(ax: number, ay: number, bx: number, by: number, p: number, bow: number): [number, number] {
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const cx = mx + (-dy / len) * bow;
  const cy = my + (dx / len) * bow;
  const q = 1 - p;
  return [q * q * ax + 2 * q * p * cx + p * p * bx, q * q * ay + 2 * q * p * cy + p * p * by];
}

/** The two ends of the money's path between the wallet and a place, at their edges. */
function ends(L: StageLayout, node: Spot): [number, number, number, number] {
  const v = L.vault;
  const dx = node.x - v.x;
  const dy = node.y - v.y;
  const d = Math.hypot(dx, dy) || 1;
  return [v.x + (dx / d) * v.r * 0.9, v.y + (dy / d) * v.r * 0.9, node.x - (dx / d) * (node.r + 4), node.y - (dy / d) * (node.r + 4)];
}

/** Money moving: a stream of coins along the path, p 0..1 across the stream's life. */
function coins(ctx: CanvasRenderingContext2D, from: [number, number], to: [number, number], p: number, bow: number, color: string) {
  const n = 14;
  for (let i = 0; i < n; i++) {
    const q = p * 1.5 - i * 0.04;
    if (q < 0 || q > 1) continue;
    const [x, y] = along(from[0], from[1], to[0], to[1], ease(q), bow);
    const sz = i % 3 === 0 ? 7 : 5;
    ctx.globalAlpha = 0.9 * (1 - Math.abs(q - 0.5) * 0.6);
    ctx.drawImage(glow(color), x - sz * 1.6, y - sz * 1.6, sz * 3.2, sz * 3.2);
    ctx.drawImage(dot("#eafff6"), x - 2, y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
}

/** A pulse travelling a straight line, with a short tail. */
function comet(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, p: number, color: string, big = 7) {
  if (p <= 0 || p >= 1) return;
  for (let i = 5; i >= 0; i--) {
    const q = p - i * 0.04;
    if (q < 0) continue;
    const x = ax + (bx - ax) * q;
    const y = ay + (by - ay) * q;
    const sz = i === 0 ? big : big * 0.6 - i * 0.6;
    ctx.globalAlpha = i === 0 ? 0.95 : 0.5 - i * 0.07;
    ctx.drawImage(glow(color), x - sz, y - sz, sz * 2, sz * 2);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- the frame

/** How far one play has run on the stage clock (0..1), or null when it is not playing. */
export function progress(play: Play, t: number): number | null {
  const d = PLAY_MS[play.e.kind];
  if (!d) return null;
  const p = (t - play.start) / d;
  return p < 0 || p > 1 ? null : p;
}

/** How an agent is drawn now: at rest in its own state, or the play it is in. */
export function drawnState(a: CoreAgent, play: Play | null, p: number | null): BotState {
  if (play && p !== null) {
    if (play.e.kind === "fail" && p > 0.55) return "failed";
    if ((play.e.kind === "act" || play.e.kind === "hire") && p > 0.82) return "delivered";
    return "working";
  }
  return a.state === "ready" ? "awake" : a.state;
}

export function drawStage(ctx: CanvasRenderingContext2D, L: StageLayout, S: StageState) {
  const { w, h, vault } = L;
  const t = S.t;
  ctx.clearRect(0, 0, w, h);

  // ground
  const bg = ctx.createRadialGradient(vault.x, vault.y, 0, vault.x, vault.y, Math.max(w, h) * 0.8);
  bg.addColorStop(0, "#0c171a");
  bg.addColorStop(0.45, "#070c0e");
  bg.addColorStop(1, "#030506");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  for (const [x, y, s] of L.stars) {
    ctx.fillStyle = `rgba(200,225,230,${0.04 + s * 0.1})`;
    ctx.fillRect(x, y, s > 0.88 ? 1.5 : 1, s > 0.88 ? 1.5 : 1);
  }

  const playsOf = new Map<string, { play: Play; p: number }>();
  for (const play of S.plays) {
    const p = progress(play, t);
    if (p !== null) playsOf.set(play.e.ref, { play, p });
  }
  const pulseOf = (node: CoreNode) => {
    let best = 0;
    for (const { play, p } of playsOf.values()) {
      if (play.e.node !== node) continue;
      const k = play.e.kind;
      const hit = k === "act" || k === "hire" ? window01(p, 0.55, 0.75) * (1 - window01(p, 0.8, 1)) : window01(p, 0.28, 0.4) * (1 - window01(p, 0.45, 0.75));
      best = Math.max(best, hit);
    }
    return best;
  };

  // orbit guides from the wallet to each place
  ctx.lineWidth = 1;
  for (const n of Object.values(L.nodes)) {
    if (!n) continue;
    ctx.strokeStyle = "rgba(160,200,205,0.05)";
    ctx.beginPath();
    ctx.ellipse(vault.x, vault.y, Math.abs(n.x - vault.x) || 40, Math.max(30, Math.abs(n.y - vault.y) + 40), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const rr of [vault.r * 1.35, vault.r * 1.75]) {
    ctx.strokeStyle = "rgba(160,200,205,0.06)";
    ctx.beginPath();
    ctx.arc(vault.x, vault.y, rr, 0, Math.PI * 2);
    ctx.stroke();
  }

  // leashes: from the wallet to each agent on it; they flow while the agent is on duty
  for (const a of S.agents) {
    const b = L.byRef.get(a.ref);
    if (!b) continue;
    const dx = b.x - vault.x;
    const dy = b.y - vault.y;
    const d = Math.hypot(dx, dy) || 1;
    const sx = vault.x + (dx / d) * vault.r * 1.02;
    const sy = vault.y + (dy / d) * vault.r * 1.02;
    const ex = b.x - (dx / d) * b.size * 0.42;
    const ey = b.y - (dy / d) * b.size * 0.42;
    const on = a.state !== "paused" && a.state !== "dozing";
    const hire = a.kind === "hire";
    ctx.save();
    ctx.setLineDash(hire ? [2, 6] : [5, 6]);
    ctx.lineDashOffset = on && !S.still && !S.replaying ? -t / 45 : 0;
    ctx.strokeStyle = hire ? "rgba(170,205,212,0.18)" : on ? rgba(SEAL, 0.42) : "rgba(140,160,165,0.2)";
    ctx.lineWidth = hire ? 1 : 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();
    // its line to the place it works
    const node = L.nodes[a.node];
    if (node) {
      ctx.save();
      ctx.setLineDash([1, 4]);
      ctx.strokeStyle = rgba(colorOf(a), on ? 0.32 : 0.12);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(node.x, node.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  // the places
  if (L.nodes.venus) drawVenus(ctx, L.nodes.venus, S.gauge.venus, pulseOf("venus"));
  if (L.nodes.pool) drawPool(ctx, L.nodes.pool, S.gauge.pool, t, S.still, pulseOf("pool"));
  if (L.nodes.market) drawMarket(ctx, L.nodes.market, pulseOf("market"));

  // the wallet: a sphere of light that turns
  const spin = S.still ? 0.6 : t * 0.00011;
  const cosS = Math.cos(spin);
  const sinS = Math.sin(spin);
  const tilt = -0.32;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const out = [...playsOf.values()].some(({ play, p }) => (play.e.kind === "act" || play.e.kind === "hire") && p > 0.15 && p < 0.7);
  const halo = ctx.createRadialGradient(vault.x, vault.y, vault.r * 0.2, vault.x, vault.y, vault.r * 1.6);
  halo.addColorStop(0, "rgba(19,185,138,0.16)");
  halo.addColorStop(0.6, "rgba(19,185,138,0.05)");
  halo.addColorStop(1, "rgba(19,185,138,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(vault.x, vault.y, vault.r * 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const [px, py, pz] of L.sphere) {
    const x1 = px * cosS - pz * sinS;
    const z1 = px * sinS + pz * cosS;
    const y2 = py * cosT - z1 * sinT;
    const z2 = py * sinT + z1 * cosT;
    const depth = (z2 + 1) / 2;
    const sx = vault.x + x1 * vault.r;
    const sy = vault.y + y2 * vault.r;
    const sz = (0.9 + depth * 1.9) * (L.phone ? 0.85 : 1);
    ctx.globalAlpha = (0.12 + depth * 0.62) * (out ? 1.15 : 1);
    ctx.drawImage(dot(depth > 0.6 ? MONEY : SEAL), sx - sz, sy - sz, sz * 2, sz * 2);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // a dark core behind the figure the overlay writes there
  const core = ctx.createRadialGradient(vault.x, vault.y, 0, vault.x, vault.y, vault.r * 0.78);
  core.addColorStop(0, "rgba(3,6,7,0.86)");
  core.addColorStop(0.7, "rgba(3,6,7,0.55)");
  core.addColorStop(1, "rgba(3,6,7,0)");
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(vault.x, vault.y, vault.r * 0.8, 0, Math.PI * 2);
  ctx.fill();

  // events in flight
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const a of S.agents) {
    const b = L.byRef.get(a.ref);
    const on = playsOf.get(a.ref);
    if (!b || !on) continue;
    const { play, p } = on;
    const e = play.e;
    const node = L.nodes[e.node];
    const color = colorOf(a);
    if (!node) continue;
    const [vx, vy, nx, ny] = ends(L, node);
    const bow = (node.y > vault.y ? -1 : 1) * Math.min(80, Math.abs(node.x - vault.x) * 0.25) * (node.x < vault.x ? 1 : -1);
    if (e.kind === "look" || e.kind === "would" || e.kind === "fail") {
      // the scan out to the place it reads, and its reading back
      comet(ctx, b.x, b.y, node.x, node.y, window01(p, 0.02, 0.36), color);
      comet(ctx, node.x, node.y, b.x, b.y, window01(p, 0.42, 0.78), e.kind === "fail" ? RED : "#e9fff7", 6);
      if (e.kind === "fail" && p > 0.55) {
        const q = window01(p, 0.55, 1);
        ctx.globalAlpha = 0.9 * (1 - q);
        const z = b.size * (1.4 + q);
        ctx.drawImage(glow(RED), b.x - z, b.y - z, z * 2, z * 2);
        ctx.globalAlpha = 1;
      }
    } else if (e.kind === "act") {
      comet(ctx, b.x, b.y, node.x, node.y, window01(p, 0.0, 0.18), color);
      if (e.flow === "out") coins(ctx, [vx, vy], [nx, ny], window01(p, 0.16, 0.8), bow, MONEY);
      else if (e.flow === "in") coins(ctx, [nx, ny], [vx, vy], window01(p, 0.16, 0.8), -bow, MONEY);
      else {
        coins(ctx, [nx, ny], [vx, vy], window01(p, 0.14, 0.5), -bow, MONEY);
        coins(ctx, [vx, vy], [nx, ny], window01(p, 0.48, 0.86), bow, MONEY);
      }
      if (p > 0.82) {
        const q = window01(p, 0.82, 1);
        ctx.globalAlpha = 0.85 * (1 - q);
        const z = b.size * (1.2 + q);
        ctx.drawImage(glow(SEAL), b.x - z, b.y - z, z * 2, z * 2);
        ctx.globalAlpha = 1;
      }
    } else if (e.kind === "hire") {
      // the payment out to the market and on to the agent, then its answer back to the wallet
      coins(ctx, [vx, vy], [nx, ny], window01(p, 0.02, 0.36), bow, MONEY);
      comet(ctx, node.x, node.y, b.x, b.y, window01(p, 0.34, 0.5), MONEY);
      comet(ctx, b.x, b.y, vault.x, vault.y, window01(p, 0.58, 0.9), "#e9fff7", 6);
    }
  }
  ctx.restore();

  // the agents, each with its clock
  for (const a of S.agents) {
    const b = L.byRef.get(a.ref);
    if (!b) continue;
    const on = playsOf.get(a.ref) ?? null;
    const state = drawnState(a, on?.play ?? null, on?.p ?? null);
    const color = colorOf(a);
    // a soft light under it
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = a.state === "paused" || a.state === "dozing" ? 0.12 : on ? 0.5 : 0.28;
    const z = b.size * 1.05;
    ctx.drawImage(glow(color), b.x - z, b.y - z, z * 2, z * 2);
    ctx.restore();
    // its clock: the ring fills toward its next look
    // Not during a replay: its clock is now's, and the replayed day had its own.
    if (a.nextDue && a.cadenceMs && !L.phone && !S.replaying) {
      const left = Date.parse(a.nextDue) - S.now;
      const frac = clamp(1 - left / a.cadenceMs);
      const rr = b.size * 0.66;
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(170,205,212,0.1)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = left < 0 ? rgba(AMBER, 0.9) : rgba(color, 0.85);
      ctx.shadowColor = color;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(b.x, b.y, rr, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      const ea = -Math.PI / 2 + frac * Math.PI * 2;
      ctx.fillStyle = lighten(color, 0.5);
      ctx.beginPath();
      ctx.arc(b.x + rr * Math.cos(ea), b.y + rr * Math.sin(ea), 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const node = L.nodes[a.node];
    const lookX = node ? clamp((node.x - b.x) / 160, -1, 1) : 0;
    drawBot(ctx, b.x - b.size / 2, b.y - b.size / 2, b.size, {
      job: a.job ?? "grid",
      seed: a.tokenId ?? a.ref,
      state,
      ours: a.ours,
      t,
      lookX: state === "needs" ? 0 : lookX,
      reading: on?.play.e.figure?.split(" ").pop() ?? undefined,
      power: a.state === "paused" ? 0.5 : 1,
      still: S.still,
    });
    if (S.hover === a.ref) {
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size * 0.74, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

/** The agent under a point, for hover and tap. */
export function botAt(L: StageLayout, x: number, y: number): string | null {
  for (const b of L.bots) if ((b.x - x) ** 2 + (b.y - y) ** 2 < (b.size * 0.6) ** 2) return b.ref;
  return null;
}

/** Where an event's money label sits while it plays: the middle of its path. */
export function midOf(L: StageLayout, node: CoreNode): [number, number] | null {
  const n = L.nodes[node];
  if (!n) return null;
  const [vx, vy, nx, ny] = ends(L, n);
  return [(vx + nx) / 2, (vy + ny) / 2];
}
