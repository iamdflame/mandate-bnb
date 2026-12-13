"use client";

import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import Stage from "@/components/scenes/Stage";
import Watch, { type WatchRun } from "@/components/scenes/Watch";
import type { SceneInputs, SceneKind, SceneState } from "@/components/scenes/contract";
import { SCENE_STATES, ONE_SHOT, needOf, type SceneNeed } from "@/lib/scenes/state";
import { guardInputsOf } from "@/lib/scenes/inputs";
import { crewState, type CrewBeat, type CrewRun } from "@/lib/live/crew";

/* Our four, as their stages draw them: each by its own token id, labelled ours. */
const AGENTS: Record<SceneKind, { job: string; seed: string; house: true; name: string; ours: true; slug: string }> = {
  guard: { job: "health-factor", seed: "344123", house: true, name: "Guard-1", ours: true, slug: "guard-1" },
  courier: { job: "yield-optimisation", seed: "344122", house: true, name: "Yield-1", ours: true, slug: "yield-1" },
  keeper: { job: "rebalancing", seed: "344119", house: true, name: "Range-1", ours: true, slug: "range-1" },
  grid: { job: "grid-trading", seed: "344121", house: true, name: "Grid-1", ours: true, slug: "grid-1" },
};

/*
  Sample inputs, one small story per state, for design review only. None of
  these figures is live; the section at the end reads the real ones.
*/
type Sample<K extends SceneKind> = { inputs: SceneInputs[K]; need?: SceneNeed; say: string };
const G = (hf: number | null | undefined, extra: Partial<SceneInputs["guard"]> = {}): SceneInputs["guard"] => ({ hf, trigger: 3, liquidation: 1, ...extra });
const SAMPLES: { [K in SceneKind]: Record<SceneState, Sample<K>> } = {
  guard: {
    idle: { inputs: G(6.42), say: "Health factor 6.42 is above its 3.00 trigger, so there is nothing to do." },
    asleep: { inputs: G(5.1), say: "Its leash lapsed on 15 Dec, so it cannot act." },
    alarmed: { inputs: G(2.31), say: "Health factor 2.31 is under its 3.00 trigger." },
    failing: { inputs: G(2.62), say: "A transaction did not land: repayBorrow reverted." },
    checking: { inputs: G(3.62), say: "Health factor 3.62 is above its 3.00 trigger, so there is nothing to do." },
    acting: { inputs: G(2.62, { hfAfter: 3.18, repaid: "0.02" }), say: "Health factor 2.62 is under its 3.00 trigger: repay 0.02 USDT of the account's own debt." },
    celebrating: { inputs: G(2.62, { hfAfter: 3.18, repaid: "0.02" }), say: "Repaid 0.02 USDT. Health factor after: 3.18." },
    "needs-you": { inputs: G(2.18), need: { limit: "Its 0.05 USDT daily repay cap is used" }, say: "Health factor 2.18 is under its 3.00 trigger, but it has already repaid its 0.05 USDT for today." },
  },
  courier: {
    idle: { inputs: { amount: null, apr: 0.0273, destination: "Venus", idle: "0", elsewhere: { name: "Aave", apr: 0.0148 } }, say: "Only 0 USDT is idle above the 0.1 it keeps for Guard-1's repayments." },
    asleep: { inputs: { amount: null, apr: 0.0273, destination: "Venus", idle: "0.15" }, say: "Its leash lapsed, so it cannot act." },
    alarmed: { inputs: { amount: null, apr: 0.0273, destination: "Venus", idle: "0.15" }, say: "Venus's rate could not be confirmed." },
    failing: { inputs: { amount: "0.1", apr: 0.0273, destination: "Venus", idle: "0.15" }, say: "The supply landed but the account's vUSDT balance did not rise." },
    checking: { inputs: { amount: null, apr: 0.0268, destination: "Venus", idle: "0", elsewhere: { name: "Aave", apr: 0.0151 } }, say: "Only 0 USDT is idle above the 0.1 it keeps." },
    acting: { inputs: { amount: "0.1", apr: 0.0273, destination: "Venus", idle: "0.15", receiptTx: "0xa3f0eebb41c27d9e0a6b3f8c5d2e1f00112233445566778899aabbccddeeff00" }, say: "Supply 0.1 idle USDT to Venus at 2.73% a year." },
    celebrating: { inputs: { amount: "0.1", apr: 0.0273, destination: "Venus", idle: "0.05", receiptTx: "0xa3f0eebb41c27d9e0a6b3f8c5d2e1f00112233445566778899aabbccddeeff00" }, say: "Supplied 0.1 USDT to Venus at 2.73% a year." },
    "needs-you": { inputs: { amount: null, apr: 0.0273, destination: "Venus", idle: "0.3" }, need: { limit: "Its 0.1 USDT daily cap is used" }, say: "It supplied 0.1 USDT in the last 24 hours and moves at most once a day." },
  },
  keeper: {
    idle: { inputs: { price: 612.4, lower: 598.2, upper: 631.5, pair: "BNB/USDT" }, say: "The pool is inside the position's range, so it is earning." },
    asleep: { inputs: { price: 612.4, lower: 598.2, upper: 631.5, pair: "BNB/USDT" }, say: "Its leash lapsed, so it cannot act." },
    alarmed: { inputs: { price: 589.7, lower: 598.2, upper: 631.5, pair: "BNB/USDT" }, say: "The position is out of range: the price is below it." },
    failing: { inputs: { price: 589.7, lower: 598.2, upper: 631.5, pair: "BNB/USDT" }, say: "A transaction did not land: decreaseLiquidity reverted." },
    checking: { inputs: { price: 627.9, lower: 598.2, upper: 631.5, pair: "BNB/USDT" }, say: "The pool is inside the range, near its top." },
    acting: { inputs: { price: 589.7, lower: 598.2, upper: 631.5, recenterTo: [581.3, 600.4], pair: "BNB/USDT" }, say: "Out of range: withdraw, collect, and open a new range around the price." },
    celebrating: { inputs: { price: 589.7, lower: 598.2, upper: 631.5, recenterTo: [581.3, 600.4], pair: "BNB/USDT" }, say: "Recentered: the new position is in range." },
    "needs-you": { inputs: { price: 456.1, lower: 776.4, upper: 792.9, pair: "BNB/USDT" }, need: { limit: "RecipientBound's lifetime USDT cap is spent (0.05 of 0.05)" }, say: "Out of range, but a new range could not be opened." },
  },
  grid: {
    idle: { inputs: { price: 611.8, levels: [596, 602, 608, 614, 620, 626], filled: [2] }, say: "No level crossed since its last look." },
    asleep: { inputs: { price: 611.8, levels: [596, 602, 608, 614, 620, 626], filled: [2] }, say: "Paused by us: it lost to holding." },
    alarmed: { inputs: { price: 629.4, levels: [596, 602, 608, 614, 620, 626], filled: [2, 3, 4] }, say: "The price left the top of its grid." },
    failing: { inputs: { price: 614.2, levels: [596, 602, 608, 614, 620, 626], filled: [2] }, say: "A fill did not land: the swap reverted." },
    checking: { inputs: { price: 612.9, levels: [596, 602, 608, 614, 620, 626], filled: [2] }, say: "Looked: no level crossed." },
    acting: { inputs: { price: 614.6, levels: [596, 602, 608, 614, 620, 626], filled: [2, 3] }, say: "Sold at the 614 level." },
    celebrating: { inputs: { price: 614.6, levels: [596, 602, 608, 614, 620, 626], filled: [2, 3] }, say: "The fill landed at 614." },
    "needs-you": { inputs: { price: 603.1, levels: [596, 602, 608, 614, 620, 626], filled: [2, 1] }, need: { limit: "Its WBNB allowance is used up" }, say: "A buy is due, but its allowance is used up." },
  },
};

const KINDS: SceneKind[] = ["guard", "courier", "keeper", "grid"];
const TITLE: Record<SceneKind, string> = { guard: "Guard: the health-factor gauge", courier: "Courier: idle cash out, a receipt back", keeper: "Keeper: the price between its posts", grid: "Grid: the ladder of levels" };

function Cell({ kind, state, size, auto = false }: { kind: SceneKind; state: SceneState; size: "sm" | "lg"; auto?: boolean }) {
  const [n, setN] = useState(0);
  const s = SAMPLES[kind][state] as Sample<SceneKind>;
  const box = useRef<HTMLDivElement>(null);
  const oneShot = ONE_SHOT.has(state);
  // On a page of one, play once as soon as the stage may move.
  useEffect(() => {
    if (!auto || !oneShot) return;
    const el = box.current?.querySelector(".sc-scene");
    if (!el) return;
    const go = () => el.hasAttribute("data-moving") && (setN(1), true);
    if (go()) return;
    const mo = new MutationObserver(() => go() && mo.disconnect());
    mo.observe(el, { attributes: true, attributeFilter: ["data-moving"] });
    return () => mo.disconnect();
  }, [auto, oneShot]);
  return (
    <figure className="sc-lab__cell" ref={box} data-cell={`${kind}:${state}:${size}`}>
      <figcaption className="sc-lab__cap">
        <span>
          <code>{state}</code> <span>{size === "lg" ? "large" : "card"}</span>
        </span>
        {oneShot ? (
          <button type="button" className="sc-narr__btn" data-play-button="" onClick={() => setN((x) => x + 1)}>
            <Play aria-hidden="true" /> Play
          </button>
        ) : null}
      </figcaption>
      <Stage
        agent={AGENTS[kind]}
        kind={kind}
        inputs={s.inputs}
        pose="on-duty"
        need={s.need ?? null}
        state={state}
        play={oneShot && n > 0 ? `${kind}${state}${size}${n}` : null}
        size={size}
        say={{ text: s.say, at: "Sample", key: n }}
      />
    </figure>
  );
}

/**
 * A stage fed a beat, as the live stream feeds one: an acted run plays acting,
 * then celebrating, then settles into its pose. Play sends the beat again.
 */
function BeatCell({ kind, beat, size }: { kind: SceneKind; beat: CrewBeat; size: "sm" | "lg" }) {
  const [n, setN] = useState(0);
  const story: SceneState = beat === "celebrating" ? "celebrating" : beat === "failing" ? "failing" : beat;
  const s = SAMPLES[kind][story] as Sample<SceneKind>;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector(".sc-scene");
    if (!el) return;
    const go = () => el.hasAttribute("data-moving") && (setN(1), true);
    if (go()) return;
    const mo = new MutationObserver(() => go() && mo.disconnect());
    mo.observe(el, { attributes: true, attributeFilter: ["data-moving"] });
    return () => mo.disconnect();
  }, []);
  return (
    <figure className="sc-lab__cell" ref={box} data-cell={`${kind}:${beat}:${size}`}>
      <figcaption className="sc-lab__cap">
        <span>
          beat <code>{beat}</code>
        </span>
        <button type="button" className="sc-narr__btn" data-play-button="" onClick={() => setN((x) => x + 1)}>
          <Play aria-hidden="true" /> Play
        </button>
      </figcaption>
      <Stage agent={AGENTS[kind]} kind={kind} inputs={s.inputs} pose={beat === "failing" ? "failed" : "on-duty"} beat={n > 0 ? { beat, id: `lab${n}` } : null} size={size} say={{ text: s.say, at: "Sample", key: n }} />
    </figure>
  );
}

/* ------------------------------------------------------------------ real data */

interface ApiRun {
  at: string;
  mode: "live" | "dry";
  outcome: CrewRun["outcome"];
  reason: string;
  txs: { step: string; tx: string }[];
  readings: Record<string, unknown>;
}
interface ApiRuns {
  cadenceMinutes: number | null;
  paused: { reason: string } | null;
  runs: ApiRun[];
}

function useRuns(slug: string, limit: number) {
  const [res, setRes] = useState<{ data: ApiRuns; readAt: string } | "error" | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/v1/agents/${slug}/runs?limit=${limit}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { ok: boolean; data: ApiRuns }) => live && setRes(j.ok ? { data: j.data, readAt: new Date().toISOString() } : "error"))
      .catch(() => live && setRes("error"));
    return () => {
      live = false;
    };
  }, [slug, limit]);
  return res;
}

const hhmm = (iso: string) => new Date(iso).toISOString().slice(11, 16);

function RealGuard() {
  const res = useRuns("guard-1", 1);
  if (res === null) return <p className="sc-lab__src">Reading Guard-1&apos;s latest run…</p>;
  if (res === "error") return <p className="sc-lab__src">Guard-1&apos;s run record could not be read just now. Nothing is shown in its place.</p>;
  const run = res.data.runs[0] ?? null;
  const now = Date.now();
  const crew = crewState({ slug: "guard-1", cadenceMin: res.data.cadenceMinutes, paused: res.data.paused, runs: run ? [run] : [], now });
  return (
    <div className="sc-lab__real">
      <Stage agent={AGENTS.guard} kind="guard" inputs={guardInputsOf(run)} pose={crew.pose} need={run ? needOf(run) : null} size="lg" live say={run ? { text: run.reason, at: `${Math.max(0, Math.round((now - Date.parse(run.at)) / 60_000))} min ago` } : null} />
      <p className="sc-lab__src">
        Live: Guard-1&apos;s latest run from /api/v1/agents/guard-1/runs?limit=1{run ? `, recorded ${hhmm(run.at)} UTC` : ", which holds no run yet"}, read {hhmm(res.readAt)} UTC.
      </p>
    </div>
  );
}

function RealWatch({ kind }: { kind: SceneKind }) {
  const a = AGENTS[kind];
  const res = useRuns(a.slug, 12);
  if (res === null) return <p className="sc-lab__src">Reading {a.name}&apos;s runs…</p>;
  if (res === "error") return <p className="sc-lab__src">{a.name}&apos;s run record could not be read just now.</p>;
  const runs: WatchRun[] = res.data.runs.map((r, i) => ({ ...r, id: `${a.slug}${i}${r.at}` }));
  const crew = crewState({ slug: a.slug, cadenceMin: res.data.cadenceMinutes, paused: res.data.paused, runs, now: Date.now() });
  return (
    <div className="sc-lab__real">
      <Watch agent={a} runs={runs} pose={crew.pose} size="lg" live />
      <p className="sc-lab__src">
        Live: {a.name}&apos;s last {runs.length} runs from /api/v1/agents/{a.slug}/runs, read {hhmm(res.readAt)} UTC.
        {res.data.paused ? ` ${res.data.paused.reason}` : ""}
      </p>
    </div>
  );
}

export default function LabScenes({ only, still = false, beat = null }: { only: string | null; still?: boolean; beat?: string | null }) {
  if (beat) {
    const [kind, b, size] = beat.split(":") as [SceneKind, CrewBeat, "sm" | "lg"];
    if (KINDS.includes(kind) && ["checking", "acting", "celebrating", "failing"].includes(b)) {
      return (
        <main className="sc-lab" style={{ maxWidth: size === "sm" ? 420 : 900 }}>
          <p className="sc-lab__note">Sample inputs for design review, not live data.</p>
          <BeatCell kind={kind} beat={b} size={size === "sm" ? "sm" : "lg"} />
        </main>
      );
    }
  }
  if (only) {
    const [kind, state, size] = only.split(":") as [SceneKind, SceneState, "sm" | "lg"];
    if (KINDS.includes(kind) && SCENE_STATES.includes(state)) {
      return (
        <main className="sc-lab" style={{ maxWidth: size === "sm" ? 420 : 900 }}>
          <p className="sc-lab__note">Sample inputs for design review, not live data.</p>
          <Cell kind={kind} state={state} size={size === "sm" ? "sm" : "lg"} auto={!still} />
        </main>
      );
    }
  }
  return (
    <main className="sc-lab">
      <header className="sc-lab__head">
        <h1>Scene lab</h1>
        <p className="sc-lab__note">These are sample inputs for design review, not live data. The last section reads our agents&apos; real runs.</p>
        <p className="sc-lab__src">Each one-off plays on Play; without it every state shows its end frame, the still reduced motion shows. Only a few stages move at once (four on a desktop), so most here hold still.</p>
      </header>
      {KINDS.map((kind) => (
        <section key={kind} className="sc-lab__sec" aria-labelledby={`lab-${kind}`}>
          <h2 id={`lab-${kind}`}>{TITLE[kind]}</h2>
          <div className="sc-lab__grid sc-lab__grid--lg">
            {SCENE_STATES.map((state) => (
              <Cell key={`lg${state}`} kind={kind} state={state} size="lg" />
            ))}
          </div>
          <div className="sc-lab__grid">
            {SCENE_STATES.map((state) => (
              <Cell key={`sm${state}`} kind={kind} state={state} size="sm" />
            ))}
          </div>
        </section>
      ))}
      <section className="sc-lab__sec" aria-labelledby="lab-real">
        <h2 id="lab-real">Real: Guard-1&apos;s latest run</h2>
        <RealGuard />
        <h2>Real: our agents&apos; last runs, with narration and replay</h2>
        <RealWatch kind="guard" />
        <RealWatch kind="keeper" />
        <RealWatch kind="courier" />
      </section>
    </main>
  );
}
