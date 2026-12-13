/**
 * The agents, drawn: a small robot with an LED visor for a face.
 *
 * Each job has its own shell, readable as a silhouette at 32 px:
 *   guard  a shield helm (it watches a loan)
 *   range  a wide capsule between two bracket fins (its two bounds)
 *   yield  a droplet with a sprout (idle cash, put to work)
 *   grid   a hexagon with rungs (its levels)
 * The visor is an 11 x 5 LED matrix: eyes, expressions, and the agent's own
 * reading scrolled across it while it works. The token id seeds the details
 * (antenna, ears, visor width, chest lights, proportions), so 839 agents are
 * 839 individuals. Ours wear their job colour at full strength and the Seal
 * badge; outside agents wear a muted rim.
 *
 * Pure canvas 2D; the caller owns the context, its transform and the clock.
 */

import { rng, type JobId } from "@/lib/lab/kit";

export type BotJob = "guard" | "range" | "yield" | "grid";
export type BotState =
  | "awake" // on duty, answered recently
  | "working" // a turn running: narrowed eyes, its reading scrolling
  | "delivered" // a real action landed
  | "failed" // an answer that did not match the chain
  | "dozing" // not answering
  | "paused" // paused by us
  | "needs" // needs its owner
  | "graveyard" // took payment and did not deliver
  | "ready" // hireable now
  | "leashed"; // on a buyer's leash

export const JOB_OF: Record<JobId, BotJob> = {
  "health-factor": "guard",
  rebalancing: "range",
  "yield-optimisation": "yield",
  "grid-trading": "grid",
};
export const COLOR: Record<BotJob, string> = { guard: "#ef7a6a", range: "#3cc4b4", yield: "#6fcf6a", grid: "#e8a33a" };
export const SEAL = "#13b98a";
export const AMBER = "#ffb547";

export interface BotOpts {
  job: BotJob;
  seed: string;
  state: BotState;
  ours?: boolean;
  /** ms, the page clock */
  t: number;
  /** -1..1, where the eyes look */
  lookX?: number;
  /** text scrolled on the visor while working, e.g. "51.19" */
  reading?: string;
  /** 0..1, how bright its lights are (freshness); default 1 */
  power?: number;
  /** no ambient motion (reduced motion or a still) */
  still?: boolean;
}

interface Traits {
  antenna: 0 | 1 | 2 | 3;
  ears: 0 | 1 | 2;
  visorW: number;
  chest: number;
  aspect: number;
  blinkEvery: number;
  phase: number;
  eye: 0 | 1 | 2;
}
const traitCache = new Map<string, Traits>();
function traitsOf(seed: string): Traits {
  let t = traitCache.get(seed);
  if (t) return t;
  const r = rng(`bot:${seed}`);
  t = {
    antenna: Math.floor(r() * 4) as Traits["antenna"],
    ears: Math.floor(r() * 3) as Traits["ears"],
    visorW: (r() - 0.5) * 8,
    chest: 2 + Math.floor(r() * 3),
    aspect: 0.94 + r() * 0.12,
    blinkEvery: 3200 + r() * 3600,
    phase: r() * 10_000,
    eye: Math.floor(r() * 3) as Traits["eye"],
  };
  traitCache.set(seed, t);
  return t;
}

// ---------- the LED face ----------
const COLS = 11;
const ROWS = 5;
type Bitmap = string[];
const EYES: Record<0 | 1 | 2, Bitmap> = {
  0: ["...........", ".###...###.", ".###...###.", ".###...###.", "..........."],
  1: ["...........", "..#.....#..", ".###...###.", "..#.....#..", "..........."],
  2: ["...........", "...........", "####...####", "####...####", "..........."],
};
const FACES: Record<string, Bitmap> = {
  blink: ["...........", "...........", ".###...###.", "...........", "..........."],
  happy: ["...........", "..#.....#..", ".#.#...#.#.", "#...#.#...#", "..........."],
  focus: ["...........", "...........", "####...####", "####...####", "..........."],
  closed: ["...........", "...........", "...........", ".###...###.", "..........."],
  failed: ["...........", ".#.#...#.#.", "..#.....#..", ".#.#...#.#.", "..........."],
  wide: [".###...###.", ".#.#...#.#.", ".###...###.", "...........", "....###...."],
};
// a 3 x 5 pixel font for readings
const FONT: Record<string, string[]> = {
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", ".##", "..#", "###"],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "###", "..#", "###"],
  "6": ["###", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", ".#.", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "###"],
  ".": ["...", "...", "...", "...", ".#."],
  "%": ["#.#", "..#", ".#.", "#..", "#.#"],
  "-": ["...", "...", "###", "...", "..."],
  " ": ["...", "...", "...", "...", "..."],
  "!": [".#.", ".#.", ".#.", "...", ".#."],
  O: ["###", "#.#", "#.#", "#.#", "###"],
  K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  F: ["###", "#..", "##.", "#..", "#.."],
  C: ["###", "#..", "#..", "#..", "###"],
  A: ["###", "#.#", "###", "#.#", "#.#"],
  P: ["###", "#.#", "###", "#..", "#.."],
  X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
};
function textColumns(text: string): boolean[][] {
  const cols: boolean[][] = [];
  for (const ch of text.toUpperCase()) {
    const g = FONT[ch] ?? FONT[" "];
    for (let c = 0; c < 3; c++) cols.push(g.map((row) => row[c] === "#"));
    cols.push([false, false, false, false, false]);
  }
  return cols;
}
const colsCache = new Map<string, boolean[][]>();

function faceOf(o: BotOpts, tr: Traits, t: number): { lit: (c: number, r: number) => boolean; color: string } {
  const color = o.state === "needs" ? AMBER : o.state === "failed" ? "#ff6b5e" : o.ours ? lighten(COLOR[o.job], 0.35) : lighten(COLOR[o.job], 0.15);
  const blinking = !o.still && (t + tr.phase) % tr.blinkEvery < 130;
  const bm = (b: Bitmap, dx = 0) => (c: number, r: number) => b[r]?.[c - dx] === "#";
  switch (o.state) {
    case "working": {
      if (o.reading) {
        let cols = colsCache.get(o.reading);
        if (!cols) colsCache.set(o.reading, (cols = textColumns(`${o.reading}   `)));
        const total = cols.length;
        const shift = o.still ? 0 : Math.floor(t / 110) % total;
        const c0 = cols;
        return { color, lit: (c, r) => c0[(c + shift) % total][r] };
      }
      return { color, lit: bm(FACES.focus, Math.round((o.lookX ?? 0) * 1)) };
    }
    case "delivered":
      return { color, lit: bm(FACES.happy) };
    case "failed":
      return { color, lit: bm(FACES.failed) };
    case "dozing":
    case "paused":
      return { color, lit: bm(FACES.closed) };
    case "needs":
      return { color, lit: bm(FACES.wide) };
    case "graveyard":
      return { color, lit: () => false };
    default: {
      if (blinking) return { color, lit: bm(FACES.blink) };
      const dx = Math.max(-1, Math.min(1, Math.round(o.lookX ?? 0)));
      return { color, lit: bm(EYES[tr.eye], dx) };
    }
  }
}

// ---------- colour helpers ----------
function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
export function lighten(hex: string, k: number): string {
  const [r, g, b] = hexRgb(hex);
  const m = (v: number) => Math.round(v + (255 - v) * k);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
function mute(hex: string, k: number): string {
  const [r, g, b] = hexRgb(hex);
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  const m = (v: number) => Math.round(v * (1 - k) + grey * k);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

// ---------- shells (unit box 100 x 100) ----------
function shell(ctx: CanvasRenderingContext2D, job: BotJob, a: number) {
  ctx.beginPath();
  if (job === "guard") {
    ctx.moveTo(22, 28);
    ctx.quadraticCurveTo(22, 16, 34, 16);
    ctx.lineTo(66, 16);
    ctx.quadraticCurveTo(78, 16, 78, 28);
    ctx.lineTo(78, 54);
    ctx.quadraticCurveTo(78, 76, 50, 90);
    ctx.quadraticCurveTo(22, 76, 22, 54);
    ctx.closePath();
  } else if (job === "range") {
    const x = 18, y = 24, w = 64, h = 60 * a, r = 24;
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  } else if (job === "yield") {
    ctx.moveTo(50, 16);
    ctx.bezierCurveTo(64, 32, 80, 44, 80, 61);
    ctx.bezierCurveTo(80, 78, 67, 90, 50, 90);
    ctx.bezierCurveTo(33, 90, 20, 78, 20, 61);
    ctx.bezierCurveTo(20, 44, 36, 32, 50, 16);
    ctx.closePath();
  } else {
    const cx = 50, cy = 55, R = 36;
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i;
      const px = cx + R * Math.cos(ang) * 1.02, py = cy + R * Math.sin(ang) * 0.92;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
}
const VISOR: Record<BotJob, [number, number, number, number]> = {
  guard: [29, 32, 42, 20],
  range: [27, 38, 46, 22],
  yield: [31, 50, 38, 19],
  grid: [28, 40, 44, 21],
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Draws one agent with its top-left at (x, y) in a box of `size` px.
 * Detail drops with size: under 40 px no antenna, ears or chest lights.
 */
export function drawBot(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, o: BotOpts) {
  const tr = traitsOf(o.seed);
  const t = o.t;
  const s = size / 100;
  const small = size < 40;
  const power = o.power ?? 1;
  const off = o.state === "graveyard";
  const dim = off ? 0.25 : o.state === "paused" || o.state === "dozing" ? 0.45 : 0.55 + 0.45 * power;
  const base = COLOR[o.job];
  const rim = off ? "#3a4146" : o.ours ? base : mute(base, 0.22);
  const bob = o.still || off || o.state === "paused" || o.state === "dozing" ? 0 : Math.sin((t + tr.phase) / 900) * 1.4;
  const a = tr.aspect;

  ctx.save();
  ctx.translate(x, y + bob * s);
  ctx.scale(s, s);

  // ground shadow
  ctx.save();
  ctx.translate(0, -bob);
  const sh = ctx.createRadialGradient(50, 95, 2, 50, 95, 30);
  sh.addColorStop(0, "rgba(0,0,0,0.55)");
  sh.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = sh;
  ctx.fillRect(18, 88, 64, 14);
  ctx.restore();

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // antenna and ears behind the shell
  if (!small) {
    ctx.strokeStyle = rgba(o.ours ? base : "#9aa6ad", off ? 0.25 : 0.8);
    ctx.fillStyle = off ? "#3a4146" : o.ours ? lighten(base, 0.2) : "#c9d2d7";
    ctx.lineWidth = 2.4;
    const topY = o.job === "yield" ? 18 : o.job === "grid" ? 22 : o.job === "range" ? 24 : 16;
    if (o.job === "yield") {
      // the sprout
      ctx.beginPath();
      ctx.moveTo(50, topY);
      ctx.quadraticCurveTo(50, topY - 8, 54, topY - 12);
      ctx.stroke();
      ctx.save();
      ctx.translate(58, topY - 13);
      ctx.rotate(-0.5);
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 3.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = off ? "#3a4146" : rgba(base, 0.9);
      ctx.fill();
      ctx.restore();
    } else if (tr.antenna === 1) {
      ctx.beginPath();
      ctx.moveTo(50, topY);
      ctx.lineTo(50, topY - 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(50, topY - 12, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (tr.antenna === 2) {
      for (const dx of [-9, 9]) {
        ctx.beginPath();
        ctx.moveTo(50 + dx * 0.6, topY + 1);
        ctx.lineTo(50 + dx, topY - 8);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(50 + dx, topY - 9.5, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tr.antenna === 3) {
      ctx.beginPath();
      ctx.moveTo(50, topY);
      ctx.lineTo(50, topY - 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(50, topY - 6, 7, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    if (o.job === "range") {
      // the two bounds, as bracket fins
      ctx.strokeStyle = off ? "#3a4146" : rgba(base, 0.95);
      ctx.lineWidth = 3;
      for (const side of [-1, 1]) {
        const fx = 50 + side * 41;
        ctx.beginPath();
        ctx.moveTo(fx - side * 4, 34);
        ctx.lineTo(fx, 34);
        ctx.lineTo(fx, 74);
        ctx.lineTo(fx - side * 4, 74);
        ctx.stroke();
      }
    } else if (tr.ears > 0) {
      ctx.fillStyle = off ? "#2b3135" : o.ours ? rgba(base, 0.85) : "#5d676d";
      for (const side of [-1, 1]) {
        const ex = o.job === "grid" ? 50 + side * 39 : 50 + side * 30;
        const ey = o.job === "yield" ? 62 : 44;
        if (tr.ears === 1) {
          ctx.beginPath();
          ctx.arc(ex, ey, 4.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          roundRect(ctx, ex - 3, ey - 6, 6, 12, 2);
          ctx.fill();
        }
      }
    }
  }

  // the shell: dark glass body, job-colour rim, outer glow
  ctx.save();
  if (!off) {
    ctx.shadowColor = rgba(base, (o.ours ? 0.6 : 0.42) * dim);
    ctx.shadowBlur = 16;
  }
  shell(ctx, o.job, a);
  const body = ctx.createLinearGradient(0, 16, 0, 90);
  body.addColorStop(0, off ? "#1a1e21" : "#1d252b");
  body.addColorStop(1, off ? "#0d0f11" : "#0a0e11");
  ctx.fillStyle = body;
  ctx.fill();
  ctx.restore();
  shell(ctx, o.job, a);
  ctx.lineWidth = o.ours ? 2.6 : 2;
  ctx.strokeStyle = off ? "#30373b" : rgba(rim, 0.55 + 0.45 * dim);
  ctx.stroke();
  // an inner bevel for depth
  ctx.save();
  ctx.translate(50, 55);
  ctx.scale(0.88, 0.88);
  ctx.translate(-50, -55);
  shell(ctx, o.job, a);
  ctx.restore();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.045)";
  ctx.stroke();
  // a specular arc on the upper left
  if (!off) {
    ctx.save();
    shell(ctx, o.job, a);
    ctx.clip();
    const hl = ctx.createLinearGradient(20, 16, 60, 60);
    hl.addColorStop(0, "rgba(255,255,255,0.16)");
    hl.addColorStop(0.45, "rgba(255,255,255,0.02)");
    hl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hl;
    ctx.fillRect(0, 0, 100, 100);
    ctx.restore();
  }
  if (o.job === "grid" && !small) {
    // rungs: its levels
    ctx.strokeStyle = rgba(base, off ? 0.15 : 0.55 * dim);
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(40, 69 + i * 5);
      ctx.lineTo(60, 69 + i * 5);
      ctx.stroke();
    }
  }

  // the visor
  const [vx0, vy, vw0, vh] = VISOR[o.job];
  const vw = vw0 + (small ? 0 : tr.visorW);
  const vx = vx0 - (small ? 0 : tr.visorW / 2);
  roundRect(ctx, vx, vy, vw, vh, vh * 0.42);
  ctx.fillStyle = "#020405";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.stroke();

  // the LEDs
  const face = faceOf(o, tr, t);
  const padX = vw * 0.09, padY = vh * 0.12;
  const cw = (vw - padX * 2) / COLS, chh = (vh - padY * 2) / ROWS;
  const rad = Math.min(cw, chh) * (small ? 0.46 : 0.42);
  const ledA = off ? 0 : o.state === "paused" || o.state === "dozing" ? 0.45 : 0.6 + 0.4 * power;
  const lit: [number, number][] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const px = vx + padX + cw * (c + 0.5), py = vy + padY + chh * (r + 0.5);
      if (face.lit(c, r)) lit.push([px, py]);
      else if (!small) {
        ctx.fillStyle = "rgba(255,255,255,0.045)";
        ctx.beginPath();
        ctx.arc(px, py, rad * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (lit.length && ledA > 0) {
    ctx.save();
    ctx.shadowColor = face.color;
    ctx.shadowBlur = small ? 4 : 7;
    ctx.globalAlpha = ledA;
    ctx.fillStyle = face.color;
    for (const [px, py] of lit) {
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // visor glass sheen
  ctx.save();
  roundRect(ctx, vx, vy, vw, vh, vh * 0.42);
  ctx.clip();
  const gl = ctx.createLinearGradient(0, vy, 0, vy + vh);
  gl.addColorStop(0, "rgba(255,255,255,0.10)");
  gl.addColorStop(0.5, "rgba(255,255,255,0)");
  ctx.fillStyle = gl;
  ctx.fillRect(vx, vy, vw, vh / 2);
  ctx.restore();

  // chest lights: status, and the Seal badge on ours
  if (!small) {
    const cy = o.job === "yield" ? 78 : o.job === "guard" ? 66 : o.job === "range" ? 71 : 64;
    const status = off ? "#30373b" : o.state === "needs" ? AMBER : o.state === "failed" ? "#ff6b5e" : o.state === "paused" || o.state === "dozing" ? "#4a5357" : SEAL;
    const n = tr.chest;
    const blinkOn = o.state !== "needs" || o.still || Math.floor(t / 500) % 2 === 0;
    for (let i = 0; i < n; i++) {
      const px = 50 + (i - (n - 1) / 2) * 5.2;
      ctx.beginPath();
      ctx.arc(px, cy, 1.6, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 && blinkOn ? status : "rgba(255,255,255,0.12)";
      ctx.fill();
    }
    if (o.ours) {
      // the Seal: a scalloped ring
      const bx = o.job === "range" ? 72 : o.job === "grid" ? 70 : 66, by = o.job === "yield" ? 70 : o.job === "guard" ? 26 : 32;
      ctx.save();
      if (!off) {
        ctx.shadowColor = rgba(SEAL, 0.8);
        ctx.shadowBlur = 5;
      }
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const ang = (i / 96) * Math.PI * 2;
        const rr = 4.4 + 0.28 * Math.cos(ang * 24);
        const px = bx + rr * Math.cos(ang), py = by + rr * Math.sin(ang);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = off ? "#30373b" : SEAL;
      ctx.fill();
      ctx.restore();
      // the M, as a single stroke
      ctx.beginPath();
      ctx.moveTo(bx - 2.2, by + 1.6);
      ctx.lineTo(bx - 2.2, by - 1.6);
      ctx.lineTo(bx, by + 0.6);
      ctx.lineTo(bx + 2.2, by - 1.6);
      ctx.lineTo(bx + 2.2, by + 1.6);
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = "#04110c";
      ctx.stroke();
    }
  }
  if (o.state === "paused" && !small && !o.still) {
    // zz, drifting
    const k = (t % 3000) / 3000;
    ctx.fillStyle = rgba("#c9d2d7", 0.6 * (1 - k));
    ctx.font = "600 9px ui-sans-serif, system-ui";
    ctx.fillText("z", 74 + k * 6, 22 - k * 10);
    ctx.fillText("z", 80 + k * 6, 14 - k * 10);
  }
  if (off) {
    // a crack across the visor
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(vx + vw * 0.3, vy);
    ctx.lineTo(vx + vw * 0.42, vy + vh * 0.5);
    ctx.lineTo(vx + vw * 0.36, vy + vh);
    ctx.stroke();
  }
  ctx.restore();
}
