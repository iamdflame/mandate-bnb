"use client";

import { BotCanvas } from "./BotCanvas";
import type { BotJob, BotState } from "./bot";

const OURS: { job: BotJob; seed: string; name: string; reading: string }[] = [
  { job: "guard", seed: "344123", name: "Guard-1", reading: "HF 51.19" },
  { job: "range", seed: "344119", name: "Range-1", reading: "451.6" },
  { job: "yield", seed: "344122", name: "Yield-1", reading: "2.68%" },
  { job: "grid", seed: "344121", name: "Grid-1", reading: "PAUSED" },
];
const STATES: BotState[] = ["awake", "working", "delivered", "needs", "failed", "dozing", "paused", "graveyard"];
const JOBS: BotJob[] = ["guard", "range", "yield", "grid"];

export function Cast({ outside }: { outside: { id: string; job: number; answered: boolean }[] }) {
  return (
    <main className="lab-core lab-core--cast">
      <section className="lab-core__castrow">
        {OURS.map((o) => (
          <figure key={o.seed} className="lab-core__fig">
            <BotCanvas job={o.job} seed={o.seed} state={o.job === "range" ? "needs" : o.job === "grid" ? "paused" : "awake"} ours size={220} label={o.name} />
            <figcaption>{o.name}</figcaption>
          </figure>
        ))}
      </section>
      {OURS.map((o) => (
        <section key={o.seed} className="lab-core__castrow">
          {STATES.map((s) => (
            <figure key={s} className="lab-core__fig">
              <BotCanvas job={o.job} seed={o.seed} state={s} ours size={96} reading={o.reading} />
              <figcaption>{s}</figcaption>
            </figure>
          ))}
          {STATES.slice(0, 4).map((s) => (
            <BotCanvas key={`s${s}`} job={o.job} seed={o.seed} state={s} ours size={32} />
          ))}
        </section>
      ))}
      <section className="lab-core__castrow">
        {outside.map((a) => (
          <figure key={a.id} className="lab-core__fig">
            <BotCanvas job={JOBS[a.job]} seed={a.id} state={a.answered ? "awake" : "dozing"} size={64} />
            <figcaption>#{a.id}</figcaption>
          </figure>
        ))}
      </section>
    </main>
  );
}
