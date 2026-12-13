import { describe, expect, it } from "vitest";
import { character, frame } from "@/components/characters/engine";
import { rig, toScene } from "@/components/characters/rig";

/**
 * What the scenes asked of the engine: the drawing without its outer svg,
 * more parts a scene can leave out to move itself, and a rig that says where
 * those parts sit. The rig must agree with the drawing to the hundredth.
 */

const OURS = {
  range: { job: "rebalancing", seed: "344119" },
  grid: { job: "grid-trading", seed: "344121" },
  yield: { job: "yield-optimisation", seed: "344122" },
  guard: { job: "health-factor", seed: "344123" },
} as const;

const draw = (o: Record<string, unknown>) => character({ house: true, size: 160, uid: "t", ...o }) as string;
const unwrap = (svg: string) => svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");

/** The drawing with its named-part groups taken out (each opening tag and its own closing tag). */
function unnamed(s: string): string {
  const stack: boolean[] = [];
  return s.replace(/<g\b[^>]*>|<\/g>/g, (tag) => {
    if (tag === "</g>") return stack.pop() ? "" : tag;
    const named = tag.startsWith("<g data-part=");
    stack.push(named);
    return named ? "" : tag;
  });
}

describe("inner: the drawing a scene places in its own svg", () => {
  it("is exactly the svg's content, with its parts named, inside one group that keeps its motion classes", () => {
    for (const a of Object.values(OURS))
      for (const state of ["ready", "working", "dozing", "failed", "delivered", "leashed"]) {
        const svg = draw({ ...a, state });
        const g = draw({ ...a, state, inner: true });
        expect(g.startsWith(`<g class="mc mc-`)).toBe(true);
        expect(g).not.toContain("<svg");
        expect(g).toContain('<g data-part="body">');
        expect(g).toContain('<g data-part="face">');
        expect(unnamed(g.replace(/^<g[^>]*>/, "").replace(/<\/g>$/, ""))).toBe(unwrap(svg));
      }
  });

  it("names the parts a scene moves", () => {
    expect(draw({ ...OURS.guard, state: "ready", inner: true })).toMatch(/<g data-part="shield">[\s\S]*<g data-part="needle">/);
    expect(draw({ ...OURS.yield, state: "ready", inner: true })).toContain('<g data-part="sprout">');
    expect(draw({ ...OURS.range, state: "ready", inner: true })).toMatch(/<g data-part="brackets">[\s\S]*<g data-part="ball">/);
    expect(draw({ ...OURS.grid, state: "working", inner: true })).toMatch(/<g data-part="ladder">[\s\S]*<g data-part="inlay">/);
    expect(draw({ ...OURS.guard, state: "ready" })).not.toContain("data-part");
  });
});

describe("omit: the parts a scene moves itself", () => {
  it("leaves out Guard-1's shield whole, or only its needle", () => {
    const whole = draw({ ...OURS.guard, state: "ready" });
    expect(whole).toContain('stroke="#e4553f"');
    expect(draw({ ...OURS.guard, state: "ready", omit: ["shield"] })).not.toContain('stroke="#e4553f"');
    const noNeedle = draw({ ...OURS.guard, state: "ready", omit: ["needle"] });
    expect(noNeedle).toContain('stroke="#e4553f"');
    expect(noNeedle).not.toContain("rotate(38 0 3.2)");
    expect(whole).toContain("rotate(38 0 3.2)");
  });

  it("leaves out Range-1's marks and ball", () => {
    const both = draw({ ...OURS.range, state: "ready", omit: ["brackets", "ball"] });
    expect(both).not.toMatch(/gradientUnits="userSpaceOnUse"/);
    expect(both).not.toMatch(/<circle[^>]*fill="url\(#tp\)"/);
    expect(draw({ ...OURS.range, state: "ready" })).toMatch(/<circle[^>]*fill="url\(#tp\)"/);
  });

  it("leaves out Yield-1's sprout, coin and spot, and Grid-1's ladder", () => {
    expect(draw({ ...OURS.yield, state: "ready" })).toContain("rotate(-38)");
    expect(draw({ ...OURS.yield, state: "ready", omit: ["sprout"] })).not.toContain("rotate(-38)");
    const working = draw({ ...OURS.yield, state: "working", omit: ["coin", "spot"] });
    expect(working).not.toContain("a-ycoin");
    expect(working).not.toContain("a-yspot");
    expect(draw({ ...OURS.grid, state: "working" })).toContain('stroke-width="3" stroke-linecap="round"');
    expect(draw({ ...OURS.grid, state: "working", omit: ["ladder"] })).not.toContain('stroke-width="3" stroke-linecap="round"');
  });

  it("leaves out the cast shadow under it", () => {
    expect(draw({ ...OURS.guard, state: "ready" })).toContain('fill="url(#th)"');
    expect(draw({ ...OURS.guard, state: "ready", omit: ["ground"] })).not.toContain('fill="url(#th)"');
  });
});

describe("rig: where the parts sit, as the drawing draws them", () => {
  it("puts the ball, the marks, the shield, the sprout and the ladder where the engine draws them", () => {
    const r = rig({ ...OURS.range, house: true, size: 160 });
    const svg = draw({ ...OURS.range, state: "ready" });
    expect(svg).toContain(`<circle cx="${r.props.ball!.x}" cy="${r.props.ball!.y}" r="${r.props.ball!.r}" fill="url(#tp)"/>`);
    expect(r.props.brackets).toHaveLength(2);
    for (const b of r.props.brackets!) expect(svg).toContain(`L${b.x} ${b.top}L${b.x} ${b.foot}L`);

    const g = rig({ ...OURS.guard, house: true, size: 160 });
    expect(draw({ ...OURS.guard, state: "ready" })).toContain(`translate(${g.props.shield!.x} ${g.props.shield!.y}) scale(1 1)`);

    const y = rig({ ...OURS.yield, house: true, size: 160 });
    expect(draw({ ...OURS.yield, state: "ready" })).toContain(`<ellipse cx="${y.props.sprout!.x}" cy="${+(y.props.sprout!.y + 1.5).toFixed(2)}" rx="4" ry="1.4"`);

    const l = rig({ ...OURS.grid, house: true, size: 160 });
    expect(l.props.ladder!.rungs).toBe(3);
    expect(l.ground).toEqual([60, 102]);
  });

  it("gives the frame, the ground and a head line that falls away from the crown", () => {
    for (const a of Object.values(OURS)) {
      const r = rig({ ...a, house: true, size: 160 });
      expect(r.frame).toEqual(frame(160));
      expect(r.ground[1]).toBe(102);
      const ys = r.headLine.map((p) => p[1]);
      expect(Math.min(...ys)).toBe(ys[4]);
      expect(ys[0]).toBeGreaterThan(ys[4]);
      expect(r.head[1]).toBe(r.body.top);
    }
    expect(rig({ ...OURS.guard, house: true, size: 44 }).frame).toEqual([18, 22, 84]);
  });

  it("maps a point of the drawing into a scene", () => {
    const r = rig({ ...OURS.guard, house: true, size: 160 });
    expect(toScene(r, [8, 10], { x: 40, y: 50, side: 104 })).toEqual([40, 50]);
    expect(toScene(r, [60, 102], { x: 0, y: 0, side: 52 })).toEqual([26, 46]);
  });
});
