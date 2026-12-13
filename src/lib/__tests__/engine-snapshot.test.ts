import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { character, STATES, VIEWS } from "@/components/characters/engine";

/**
 * The character engine, frozen: every drawing `character()` makes today, as a
 * hash of its exact bytes. The scenes (components/scenes) grew the engine new
 * options (`inner`, more `omit` parts, `rig()`); none of them may change a
 * single byte of what every page already draws. A failure here means a
 * drawing changed: look at it before updating the snapshot.
 *
 * Ids are fixed the way Agent.tsx fixes them (`uid`), so the output does not
 * depend on how many characters were drawn before.
 */

const OURS = [
  { job: "rebalancing", seed: "344119" },
  { job: "grid-trading", seed: "344121" },
  { job: "yield-optimisation", seed: "344122" },
  { job: "health-factor", seed: "344123" },
] as const;

// Seeded strangers too: they carry the accessories and patterns our own four never wear.
const STRANGERS = [
  { job: "rebalancing", seed: "out-of-range" },
  { job: "grid-trading", seed: "7" },
  { job: "yield-optimisation", seed: "342379" },
  { job: "health-factor", seed: "0xa27d5991" },
] as const;

const SIZES = [44, 92] as const;

const uidOf = (seed: string, state: string, size: number, view: string, slot = "") => `a${seed}${state.slice(0, 2)}${size}${view.slice(0, 1)}${slot}`.replace(/[^a-zA-Z0-9]/g, "");
const digest = (svg: string) => `${createHash("sha256").update(svg).digest("hex").slice(0, 20)}:${svg.length}`;

function sweep(agents: readonly { job: string; seed: string }[], house: boolean) {
  const out: Record<string, string> = {};
  for (const a of agents)
    for (const state of STATES as string[])
      for (const size of SIZES)
        for (const view of VIEWS as string[]) {
          const uid = uidOf(a.seed, state, size, view);
          out[`${a.job}|${a.seed}|${state}|${size}|${view}`] = digest(character({ job: a.job, seed: a.seed, state, size, house, view, uid }));
        }
  return out;
}

describe("character() is byte-identical to what every page draws today", () => {
  it("draws our four the same, in every state, view and size", () => {
    expect(sweep(OURS, true)).toMatchSnapshot();
  });

  it("draws seeded strangers the same", () => {
    expect(sweep(STRANGERS, false)).toMatchSnapshot();
  });

  it("draws the parts pages already leave out the same (the leash, the ball)", () => {
    const out: Record<string, string> = {};
    for (const a of [...OURS.map((o) => ({ ...o, house: true })), ...STRANGERS.map((s) => ({ ...s, house: false }))])
      for (const state of STATES as string[])
        for (const size of [44, 92, 264]) {
          for (const omit of [["leash"], ["ball"]]) {
            const uid = uidOf(a.seed, state, size, "front", omit[0]);
            out[`${a.job}|${a.seed}|${state}|${size}|-${omit[0]}`] = digest(character({ job: a.job, seed: a.seed, state, size, house: a.house, uid, omit }));
          }
        }
    expect(out).toMatchSnapshot();
  });

  it("keeps the default title and the counter-based ids when no uid is given", () => {
    const svg = character({ job: "health-factor", seed: "344123", state: "ready", size: 92, house: true });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" class="mc mc-guard mc-ready"')).toBe(true);
    expect(svg).toContain('aria-label="Guard-1, health factor, ready"');
    expect(svg).toMatch(/id="mc[0-9a-z]+b"/);
  });
});
