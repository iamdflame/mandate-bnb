import { describe, expect, it } from "vitest";
import { drawScene, layoutScene } from "../../components/lab/core/scene";
import type { Pulse } from "../view/pulse";

const NOW = Date.parse("2026-12-16T05:00:00Z") / 1000;
const pulse = {
  readAt: "2026-12-16T05:00:00.000Z",
  listed: 60,
  hireable: 5,
  round: null,
  agents: Array.from({ length: 60 }, (_, i) => [String(i + 1), i % 4, 0, NOW - 60, i % 3 ? NOW - 60 : null, 0, 200]),
} as unknown as Pulse;

/** A canvas that refuses what a browser's refuses: a circle with a negative radius. */
function strictCanvas() {
  const gradient = { addColorStop: () => undefined };
  let circles = 0;
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (held, key) => {
      if (key === "arc") return (_x: number, _y: number, r: number) => { if (!(r >= 0)) throw new Error(`The radius provided (${r}) is negative.`); circles += 1; };
      if (key === "createRadialGradient") return (_a: number, _b: number, r0: number, _c: number, _d: number, r1: number) => { if (!(r0 >= 0 && r1 >= 0)) throw new Error("negative gradient radius"); return gradient; };
      if (key === "createConicGradient" || key === "createLinearGradient") return () => gradient;
      return key in held ? held[key as string] : () => undefined;
    },
    set: (held, key, v) => ((held[key as string] = v), true),
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, circles: () => circles };
}

describe("the front page's ring", () => {
  // The browser measured it before its styles had arrived and the page lost its ring, or the whole page (16 Dec).
  for (const [w, h, phone] of [[1440, 12, false], [8, 600, false], [1440, 130, false], [390, 10, true], [1, 1, true], [560, 620, false], [350, 350, true]] as const) {
    it(`draws in a box of ${w} by ${h} without a circle of negative radius`, () => {
      const c = strictCanvas();
      const L = layoutScene(w, h, pulse, NOW, phone);
      expect(L.rIn - 12).toBeGreaterThan(0);
      for (const front of [true, false]) {
        drawScene(c.ctx, { ...L, seats: [], byId: new Map() }, { t: 1000, playAt: null, nowS: NOW, roundStartS: NOW - 60, reduce: true, heroes: [], hover: null, tint: "state", front, marks: [] });
      }
      expect(c.circles()).toBeGreaterThan(0);
    });
  }
});
