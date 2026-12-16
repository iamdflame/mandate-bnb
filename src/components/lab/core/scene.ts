/**
 * The core: every listed agent seated round Mandate's seal, as a field of
 * lights.
 *
 * Outer two rows: the agents that answered us in the last day, seated in the
 * order the newest census round called them, so the round sweeps once round
 * the seal. Inner rows: the agents that went quiet this week, then the ones
 * that never answered, grouped by job. Brightness is freshness (time since the
 * agent's last answer).
 *
 * In a replay each call flies out from the seal to its agent's seat at the
 * moment it was made; the seat waits for exactly that agent's recorded answer
 * time, then lights and sends its answer back. A call that was never answered
 * turns red at the round's recorded close. Our four stand inside, tethered to
 * their own seats; the halo round each of them is decoration and the page says
 * so.
 */

import { freshness, hash, PULSE_JOBS, rng, roundSchedule, type Pulse } from "@/lib/lab/kit";
import { AMBER, COLOR, JOB_OF, SEAL, rgba, type BotJob, type BotState } from "./bot";

export type SeatKind = "recent" | "quiet" | "never";
export interface Seat {
  id: string;
  job: BotJob | null;
  kind: SeatKind;
  ours: boolean;
  x: number;
  y: number;
  ang: number;
  rad: number;
  /** seeded size factor, 0.8 to 1.25 */
  sz: number;
  lastAns: number | null;
  /** playback ms when the call was made, if it was in the newest round */
  land: number | null;
  /** playback ms when its answer came back (land plus its recorded answer time); null if it missed */
  ans: number | null;
  answered: boolean;
  latencyMs: number | null;
}
export interface Layout {
  w: number;
  h: number;
  cx: number;
  cy: number;
  R: number;
  rIn: number;
  seats: Seat[];
  byId: Map<string, Seat>;
  /** ms from the first call to the last call made */
  roundSpan: number;
  /** ms from the first call to the round's recorded close */
  closeAt: number;
  /** ms until the last answer came back */
  playEnd: number;
  stars: [number, number, number][];
  phone: boolean;
}

const SCALLOPS = 24;
const scallop = (ang: number, amp: number) => amp * Math.cos(ang * SCALLOPS);
/** the shortest an answer's return is shown, so a 30 ms answer is still seen */
const MIN_SHOW_MS = 160;
const OUT_MS = 560;
const BACK_MS = 700;
const SWIRL = 0.55;

export function layoutScene(w: number, h: number, pulse: Pulse, nowS: number, phone: boolean): Layout {
  const cx = w / 2;
  const cy = h / 2 + (phone ? 4 : 6);
  /*
    Never smaller than its own rows of lights need. A box measured before the
    page's styles arrive is a few pixels tall; the inner ring's radius then came
    out negative, the canvas refused to draw it, and the page lost its ring
    (16 Dec). Drawn too big for a moment, it is cut off by its canvas instead.
  */
  const R = Math.max(phone ? 66 : 86, Math.min(h * (phone ? 0.47 : 0.465), w * (phone ? 0.47 : 0.3)));
  const rowGap = phone ? 6.5 : 9.5;
  const start = pulse.round ? Date.parse(pulse.round.start) / 1000 : null;
  const end = pulse.round ? Date.parse(pulse.round.end) / 1000 : null;
  const sched = new Map(roundSchedule(pulse).map((c) => [c.id, c]));

  type Row = { id: string; job: number; flags: number; at: number | null; la: number | null; lat: number | null };
  const rows: Row[] = pulse.agents.map(([id, job, flags, at, la, , lat]) => ({ id, job, flags, at, la, lat: lat ?? null }));
  const inRound = (r: Row) => sched.has(r.id);
  const recent = rows.filter((r) => inRound(r) || (r.la !== null && nowS - r.la < 86_400));
  recent.sort((a, b) => {
    const ia = inRound(a), ib = inRound(b);
    if (ia !== ib) return ia ? -1 : 1;
    if (ia && ib) return sched.get(a.id)!.showMs - sched.get(b.id)!.showMs;
    return (b.la ?? 0) - (a.la ?? 0);
  });
  const recentIds = new Set(recent.map((r) => r.id));
  const quietIds = new Set(rows.filter((r) => !recentIds.has(r.id) && r.la !== null && nowS - r.la < 7 * 86_400).map((r) => r.id));
  const quiet = rows.filter((r) => quietIds.has(r.id));
  const never = rows.filter((r) => !recentIds.has(r.id) && !quietIds.has(r.id));
  const byJob = (a: Row, b: Row) => a.job - b.job || a.id.localeCompare(b.id);
  quiet.sort(byJob);
  never.sort(byJob);

  const seats: Seat[] = [];
  const place = (list: Row[], rowsN: number, r0: number, gap: number, amp: number, jit: number) => {
    const perRow = Math.ceil(list.length / rowsN);
    list.forEach((r, i) => {
      const row = i % rowsN;
      const k = Math.floor(i / rowsN);
      const rand = rng(r.id);
      const ang = -Math.PI / 2 + ((k + (row % 2) * 0.5 + (rand() - 0.5) * 0.35) / perRow) * Math.PI * 2;
      const rad = r0 - row * gap + scallop(ang, amp) + (rand() - 0.5) * jit;
      const c = sched.get(r.id);
      const land = c ? c.showMs : null;
      const lat = c?.latencyMs ?? null;
      seats.push({
        id: r.id,
        job: r.job >= 0 ? JOB_OF[PULSE_JOBS[r.job] as keyof typeof JOB_OF] : null,
        kind: quietIds.has(r.id) ? "quiet" : recentIds.has(r.id) ? "recent" : "never",
        ours: Boolean(r.flags & 1),
        x: cx + rad * Math.cos(ang),
        y: cy + rad * Math.sin(ang),
        ang,
        rad,
        sz: 0.8 + (hash(r.id + "sz") % 1000) / 1000 * 0.45,
        lastAns: r.la,
        land,
        ans: c && c.answered && land !== null ? land + Math.max(MIN_SHOW_MS, lat ?? MIN_SHOW_MS) : null,
        answered: Boolean(r.flags & 4),
        latencyMs: r.lat,
      });
    });
  };
  const amp = phone ? 3 : 4.5;
  place(recent, 2, R, rowGap, amp, phone ? 2.2 : 3.2);
  const innerStart = R - rowGap * 2 - (phone ? 6 : 10);
  place([...quiet, ...never], 4, innerStart, rowGap * 0.82, amp * 0.8, phone ? 3 : 4.5);
  const rIn = innerStart - rowGap * 0.82 * 4;

  // a fixed field of faint stars, seeded so it does not shimmer on resize
  const stars: [number, number, number][] = [];
  let a = 7;
  const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < (phone ? 90 : 220); i++) stars.push([rnd() * w, rnd() * h, rnd()]);

  const lands = seats.map((s) => s.land ?? 0);
  const anss = seats.map((s) => s.ans ?? 0);
  const roundSpan = Math.max(0, ...lands);
  const closeAt = start !== null && end !== null ? Math.max(roundSpan, (end - start) * 1000 + 999) : roundSpan;
  return { w, h, cx, cy, R, rIn, seats, byId: new Map(seats.map((s) => [s.id, s])), roundSpan, closeAt, playEnd: Math.max(closeAt, ...anss) + BACK_MS, stars, phone };
}

// sprites: a soft glow and a crisp dot, one per colour
const sprites = new Map<string, HTMLCanvasElement>();
function glow(color: string): HTMLCanvasElement {
  const key = "g" + color;
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, rgba(color, 0.85));
  gr.addColorStop(0.22, rgba(color, 0.32));
  gr.addColorStop(0.55, rgba(color, 0.08));
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  sprites.set(key, c);
  return c;
}
function dot(color: string): HTMLCanvasElement {
  const key = "d" + color;
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, rgba(color, 1));
  gr.addColorStop(0.55, rgba(color, 1));
  gr.addColorStop(0.75, rgba(color, 0.35));
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  sprites.set(key, c);
  return c;
}

export interface Hero {
  id: string;
  x: number;
  y: number;
  job: BotJob;
  size: number;
  state: BotState;
}
export interface SceneState {
  /** ms on the page clock */
  t: number;
  /** page-clock ms at which the newest round starts playing; null for no playback */
  playAt: number | null;
  nowS: number;
  /** the round's start, unix seconds */
  roundStartS: number | null;
  reduce: boolean;
  /** our four: where they stand and how they are, for tethers, beams and halos */
  heroes: Hero[];
  hover: string | null;
  /**
   * What a light's colour says. "job" (the lab's default): each agent's job.
   * "state" (the front door): answered lately in the seal's green, the rest
   * grey, so the lights say what the page's key says (detail review, 16 Dec).
   */
  tint?: "job" | "state";
  /**
   * The front door's quieter ring (round 3 of the 16 Dec review): no countdown
   * circle, which no one could read; the sweep kept to the band of lights, off
   * the words in the middle; an answer's flash kept small and crisp.
   */
  front?: boolean;
  /** Lights the page has labelled: each gets a white ring, so its label's line ends on something. */
  marks?: string[];
}

const CALL = "#9dffd9";
const QUIET = "#9aa6ad";
const lightOf = (s: Seat, S: SceneState) => (S.tint === "state" ? (s.kind === "recent" ? "#2dd4a4" : QUIET) : s.job ? COLOR[s.job] : QUIET);
const easeOut = (p: number) => 1 - (1 - p) ** 3;

/** where a call is on its way out (p 0 to 1), from the seal to the seat */
function outAt(L: Layout, s: Seat, p: number): [number, number] {
  const r0 = L.rIn * 0.42;
  const e = easeOut(p);
  const r = r0 + (s.rad - r0) * e;
  const a = s.ang - SWIRL * (1 - e);
  return [L.cx + r * Math.cos(a), L.cy + r * Math.sin(a)];
}
/** where an answer is on its way back (p 0 to 1), from the seat to the seal */
function backAt(L: Layout, s: Seat, p: number): [number, number] {
  const r0 = L.rIn * 0.42;
  const e = p * p;
  const r = s.rad + (r0 - s.rad) * e;
  const a = s.ang + SWIRL * 0.6 * e;
  return [L.cx + r * Math.cos(a), L.cy + r * Math.sin(a)];
}

export function drawScene(ctx: CanvasRenderingContext2D, L: Layout, S: SceneState) {
  const { w, h, cx, cy, R } = L;
  const k = L.phone ? 0.78 : 1;
  ctx.clearRect(0, 0, w, h);

  // ground: a deep radial wash and a faint star field
  const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.75);
  bg.addColorStop(0, "#0b1519");
  bg.addColorStop(0.45, "#070c0f");
  bg.addColorStop(1, "#040607");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  for (const [x, y, s] of L.stars) {
    ctx.fillStyle = `rgba(200,225,230,${0.05 + s * 0.12})`;
    ctx.fillRect(x, y, s > 0.85 ? 1.5 : 1, s > 0.85 ? 1.5 : 1);
  }

  // the dial: guide rings and sixty ticks
  ctx.lineWidth = 1;
  for (const rr of [R + 22, L.rIn - 10, L.rIn * 0.42]) {
    ctx.strokeStyle = "rgba(160,200,205,0.06)";
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 60; i++) {
    const ang = -Math.PI / 2 + (i / 60) * Math.PI * 2;
    const r0 = R + 16, r1 = R + (i % 5 === 0 ? 28 : 21);
    ctx.strokeStyle = i % 5 === 0 ? "rgba(170,210,215,0.22)" : "rgba(170,210,215,0.09)";
    ctx.beginPath();
    ctx.moveTo(cx + r0 * Math.cos(ang), cy + r0 * Math.sin(ang));
    ctx.lineTo(cx + r1 * Math.cos(ang), cy + r1 * Math.sin(ang));
    ctx.stroke();
  }

  const playing = S.playAt !== null && !S.reduce ? S.t - S.playAt : null; // ms into the round's playback
  const live = playing !== null && playing >= -OUT_MS && playing <= L.playEnd + 400;

  // the sweep: a beam that follows the newest call made
  if (live && playing! >= 0) {
    let lead: Seat | null = null;
    for (const s of L.seats) if (s.land !== null && s.land <= playing! && (!lead || s.land >= lead.land!)) lead = s;
    if (lead) {
      const fade = playing! > L.roundSpan ? Math.max(0, 1 - (playing! - L.roundSpan) / 1600) : 1;
      if (fade > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const cg = ctx.createConicGradient(lead.ang - Math.PI * 0.32, cx, cy);
        cg.addColorStop(0, "rgba(19,185,138,0)");
        cg.addColorStop(0.155, `rgba(19,185,138,${0.13 * fade})`);
        cg.addColorStop(0.16, `rgba(120,255,200,${0.26 * fade})`);
        cg.addColorStop(0.161, "rgba(19,185,138,0)");
        cg.addColorStop(1, "rgba(19,185,138,0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(cx, cy, R + 30, 0, Math.PI * 2);
        if (S.front) {
          ctx.moveTo(cx + L.rIn - 12, cy);
          ctx.arc(cx, cy, L.rIn - 12, 0, Math.PI * 2, true);
        }
        ctx.fill(S.front ? "evenodd" : "nonzero");
        ctx.restore();
      }
    }
  }

  // tethers: each of our four to its own seat among the rest
  for (const hero of S.heroes) {
    const seat = L.byId.get(hero.id);
    if (!seat) continue;
    ctx.save();
    ctx.setLineDash([2, 5]);
    ctx.strokeStyle = rgba(COLOR[hero.job], 0.16);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(seat.x, seat.y);
    ctx.lineTo(hero.x, hero.y);
    ctx.stroke();
    ctx.restore();
  }

  // the seats: one light per agent
  const gone = (s: Seat) => playing !== null && s.land !== null && !s.ans && playing >= L.closeAt;
  for (const s of L.seats) {
    const color = lightOf(s, S);
    let b: number;
    if (s.kind === "never") b = 0;
    else if (s.kind === "quiet") b = 0.1;
    else {
      b = freshness(s.lastAns, S.nowS) ?? 0;
      if (live && s.land !== null) {
        if (s.ans === null) b = playing! >= s.land ? 0.05 : Math.min(b, 0.2);
        else if (playing! < s.ans) b = Math.min(b, 0.2); // not answered yet in this playback
      }
    }
    const r = (s.kind === "recent" ? 2.3 : s.kind === "quiet" ? 1.6 : 1.25) * s.sz * k;
    const alpha = s.kind === "never" ? 0.24 : 0.22 + 0.78 * b;
    ctx.globalAlpha = alpha;
    ctx.drawImage(dot(color), s.x - r * 1.6, s.y - r * 1.6, r * 3.2, r * 3.2);
    ctx.globalAlpha = 1;
    if (gone(s)) {
      // never answered by the round's close: a red tick outside its seat
      ctx.strokeStyle = "rgba(255,107,94,0.9)";
      ctx.lineWidth = 1.6;
      const r0 = s.rad + 6;
      ctx.beginPath();
      ctx.moveTo(cx + r0 * Math.cos(s.ang), cy + r0 * Math.sin(s.ang));
      ctx.lineTo(cx + (r0 + 8) * Math.cos(s.ang), cy + (r0 + 8) * Math.sin(s.ang));
      ctx.stroke();
    }
    if (s.ours && s.kind !== "never") {
      ctx.strokeStyle = rgba(SEAL, 0.95);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (S.marks?.includes(s.id)) {
      ctx.strokeStyle = "rgba(255,255,255,0.92)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (s.id === S.hover) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // light: freshness glow, waiting rings, answers landing, calls in flight
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const s of L.seats) {
    if (s.kind !== "recent") continue;
    const color = lightOf(s, S);
    let b = freshness(s.lastAns, S.nowS) ?? 0;
    let flash = 0;
    if (live && s.land !== null) {
      if (s.ans === null || playing! < s.ans) b = 0;
      else flash = Math.max(0, 1 - (playing! - s.ans) / 1200);
    }
    const g = 0.2 * b * b + flash * (S.front ? 0.4 : 0.55);
    if (g >= 0.03) {
      const size = (S.front ? 12 + flash * 9 : 16 + flash * 20) * k;
      ctx.globalAlpha = Math.min(1, g);
      ctx.drawImage(glow(color), s.x - size / 2, s.y - size / 2, size, size);
    }
    if (flash > 0) {
      // the answer's core flash, white for a moment, kept small
      const r = (2.3 + flash * (S.front ? 1 : 2.2)) * s.sz * k;
      ctx.globalAlpha = 0.8 * flash;
      ctx.drawImage(dot("#eafff6"), s.x - r * 1.6, s.y - r * 1.6, r * 3.2, r * 3.2);
    }
  }
  if (live) {
    const t = playing!;
    for (const s of L.seats) {
      if (s.land === null) continue;
      const color = lightOf(s, S);
      // the call, on its way out
      const pOut = (t - (s.land - OUT_MS)) / OUT_MS;
      if (pOut >= 0 && pOut <= 1) {
        for (let i = 5; i >= 0; i--) {
          const p = pOut - i * 0.045;
          if (p < 0) continue;
          const [x, y] = outAt(L, s, p);
          const sz = (i === 0 ? 7 : 4.2 - i * 0.5) * k;
          ctx.globalAlpha = i === 0 ? 0.95 : 0.5 - i * 0.07;
          ctx.drawImage(glow(CALL), x - sz, y - sz, sz * 2, sz * 2);
        }
      }
      // waiting on the agent: a ring that breathes until its answer comes back, or the round closes
      const until = s.ans ?? L.closeAt;
      if (t >= s.land && t < until) {
        const ph = ((t - s.land) % 700) / 700;
        ctx.globalAlpha = 0.55 * (1 - ph);
        ctx.strokeStyle = s.ans ? CALL : "#ff8a7e";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, (3 + ph * 7) * k, 0, Math.PI * 2);
        ctx.stroke();
      }
      // the answer, on its way back
      if (s.ans !== null) {
        const pBack = (t - s.ans) / BACK_MS;
        if (pBack >= 0 && pBack <= 1) {
          for (let i = 4; i >= 0; i--) {
            const p = pBack - i * 0.05;
            if (p < 0) continue;
            const [x, y] = backAt(L, s, p);
            const sz = (i === 0 ? 6 : 3.8 - i * 0.5) * k;
            ctx.globalAlpha = (i === 0 ? 0.9 : 0.45 - i * 0.08) * (1 - p * 0.6);
            ctx.drawImage(glow(color), x - sz, y - sz, sz * 2, sz * 2);
          }
        }
      }
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // census beams to our four, when their own answer lands in the playback
  if (live) {
    for (const hero of S.heroes) {
      const seat = L.byId.get(hero.id);
      if (!seat || seat.ans === null || playing! < seat.ans) continue;
      const q = (playing! - seat.ans) / 1400;
      if (q > 1) continue;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createLinearGradient(seat.x, seat.y, hero.x, hero.y);
      g.addColorStop(0, `rgba(216,255,240,${0.8 * (1 - q)})`);
      g.addColorStop(1, rgba(COLOR[hero.job], 0.5 * (1 - q)));
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(seat.x, seat.y);
      ctx.lineTo(hero.x, hero.y);
      ctx.stroke();
      const p = Math.min(1, q * 1.6);
      ctx.globalAlpha = 1 - q;
      ctx.drawImage(glow("#d8fff0"), seat.x + (hero.x - seat.x) * p - 8, seat.y + (hero.y - seat.y) * p - 8, 16, 16);
      ctx.restore();
    }
  }

  // the countdown to the next round, on the inner ring
  if (S.roundStartS !== null && !S.front) {
    const el = Math.max(0, S.nowS - S.roundStartS);
    const frac = Math.min(1, el / 300);
    const rr = L.rIn - 10;
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(19,185,138,0.85)";
    ctx.shadowColor = "rgba(19,185,138,0.8)";
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    const ea = -Math.PI / 2 + frac * Math.PI * 2;
    ctx.fillStyle = "#b9ffe6";
    ctx.beginPath();
    ctx.arc(cx + rr * Math.cos(ea), cy + rr * Math.sin(ea), 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const hero of S.heroes) drawHalo(ctx, hero, S.t, false, S.reduce);
}

/**
 * The halo round one of our four: two tilted orbits of light, drawn in two
 * halves so the near half passes in front of the bot. Decoration: its speed
 * follows the bot's state (fast while it works, stopped while paused, warm when
 * it needs its owner), never a figure.
 */
export function drawHalo(ctx: CanvasRenderingContext2D, hero: Hero, t: number, front: boolean, still: boolean) {
  const { x, y, size, job, state } = hero;
  const rand = rng(hero.id + "halo");
  const tilt = (rand() - 0.5) * 0.5;
  const speed = state === "working" ? 3.2 : state === "paused" || state === "dozing" ? 0 : state === "needs" ? 1.6 : 1;
  const color = state === "needs" ? AMBER : COLOR[job];
  const dim = state === "paused" ? 0.35 : 1;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let o = 0; o < 2; o++) {
    const rx = size * (0.66 + o * 0.1);
    const ry = size * (0.17 + o * 0.05);
    const rot = tilt + (o ? -0.42 : 0.32);
    const n = 9 + o * 5;
    const base = still ? 0 : (t / 1000) * speed * (o ? -0.42 : 0.55);
    // the orbit's own faint line, back half only
    if (!front) {
      ctx.globalAlpha = 0.1 * dim;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rot, Math.PI, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.globalAlpha = 0.14 * dim;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI);
      ctx.stroke();
    }
    for (let i = 0; i < n; i++) {
      const a = base + (i / n) * Math.PI * 2 + rand() * 0.25;
      const sy = Math.sin(a);
      if (front !== sy > 0) continue;
      const ex = rx * Math.cos(a), ey = ry * sy;
      const px = x + ex * Math.cos(rot) - ey * Math.sin(rot);
      const py = y + ex * Math.sin(rot) + ey * Math.cos(rot);
      const depth = 0.55 + 0.45 * sy;
      const sz = (2.2 + depth * 3.2) * (i % 4 === 0 ? 1.5 : 1);
      ctx.globalAlpha = (0.35 + 0.55 * depth) * dim;
      ctx.drawImage(glow(color), px - sz, py - sz, sz * 2, sz * 2);
    }
  }
  ctx.restore();
}

/** The seat under a point, for hover and tap. */
export function seatAt(L: Layout, x: number, y: number): Seat | null {
  let best: Seat | null = null;
  let bd = 81;
  for (const s of L.seats) {
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}
