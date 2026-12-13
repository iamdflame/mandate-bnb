"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useReducedMotion } from "motion/react";
import Stage from "@/components/scenes/Stage";
import { bnbOfRun, inputsOf } from "@/components/scenes/Watch";
import { tidyFigures } from "@/components/app/HideValues";
import { SCENE_OF_JOB } from "@/lib/scenes/words";
import type { CrewRun } from "@/lib/live/crew";

export interface HeroAct {
  slug: string;
  id: string;
  name: string;
  job: string;
  /** Its newest live turn that sent something, as its run record holds it. */
  run: CrewRun;
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** How long each agent holds the stage: its action plays, then there is time to read what it did. */
const HOLD_MS = 8_000;

/**
 * The home page's stage: one of our agents at a time, large, replaying its
 * last real action from its own run record (a repay, a recenter, cash moved
 * to Venus), said as a replay with its date. The stage moves on to the next
 * agent every few seconds; picking one holds it. Under reduced motion it
 * holds still on the first, its action drawn as done.
 */
export default function HeroStage({ acts, priceRun }: { acts: HeroAct[]; priceRun: CrewRun | null }) {
  const reduced = !!useReducedMotion();
  // The BNB price Range-1's newest turn read, for a scene that reads none itself.
  const bnbUsd = bnbOfRun(priceRun);
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (reduced || held || acts.length < 2) return;
    const t = window.setInterval(() => {
      setAt((i) => (i + 1) % acts.length);
      setRound((r) => r + 1);
    }, HOLD_MS);
    return () => window.clearInterval(t);
  }, [reduced, held, acts.length]);
  const a = acts[at] ?? acts[0];
  if (!a) return null;
  const kind = SCENE_OF_JOB[a.job] ?? "guard";
  const day = dayOf(a.run.at);
  return (
    <figure className="h-hstage" aria-label="Our agents, each replaying its last real action">
      <Stage
        key={`${a.slug}.${round}`}
        agent={{ job: a.job, seed: a.id, house: true, name: a.name, ours: true }}
        kind={kind}
        inputs={inputsOf(kind, a.run, bnbUsd)}
        pose="on-duty"
        beat={reduced ? null : { beat: "celebrating", id: `hero.${a.slug}.${round}` }}
        state={reduced ? "celebrating" : undefined}
        size="lg"
        replay={day}
        say={{ text: tidyFigures(a.run.reason), at: `${a.name}'s last action, ${day}`, key: `${a.slug}.${round}` }}
      />
      <figcaption className="h-hstage__bar">
        <span className="h-hstage__pick" role="group" aria-label="Show one agent">
          {acts.map((x, i) => (
            <button
              key={x.slug}
              type="button"
              className="h-hstage__dot"
              aria-pressed={i === at}
              aria-label={x.name}
              onClick={() => {
                setAt(i);
                setHeld(true);
                setRound((r) => r + 1);
              }}
            >
              <span aria-hidden="true">{x.name}</span>
            </button>
          ))}
        </span>
        <Link className="k-link h-hstage__live" href="/activity">
          Watch them live <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </figcaption>
    </figure>
  );
}
