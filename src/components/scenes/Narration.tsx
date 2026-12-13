"use client";

import { Pause, Play, RotateCcw } from "lucide-react";

export interface NarrationRun {
  id: string | number;
  at: string;
  outcome: string;
  /** Its own recorded reason: a plain sentence. */
  reason: string;
}

const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

/**
 * What the agent did, as plain lines from its own runs, newest first, beside
 * its stage. Pause holds the stage still (it keeps listening). The scrubber
 * and the lines replay older runs: the stage is a pure function of a run, so
 * replay is the stage fed that run. Under reduced motion a new run is a
 * highlighted line instead of a beat.
 */
export default function Narration({
  runs,
  selected,
  onSelect,
  paused,
  onPause,
  fresh,
  now,
  title = "What it did",
  max = 5,
}: {
  /** Newest first. */
  runs: NarrationRun[];
  /** The run on the stage, by index; null when the stage is live. */
  selected: number | null;
  onSelect: (i: number | null) => void;
  paused: boolean;
  onPause: (paused: boolean) => void;
  /** The id of a run that just landed. */
  fresh?: string | number | null;
  now: number;
  title?: string;
  max?: number;
}) {
  const at = selected ?? 0;
  const shown = runs.slice(0, Math.max(max, at + 1));
  const span = runs.length - 1;
  return (
    <section className="sc-narr" aria-label={title}>
      <div className="sc-narr__head">
        <h3 className="sc-narr__title">{title}</h3>
        <div className="sc-narr__ctl">
          {selected !== null ? (
            <button type="button" className="sc-narr__btn" onClick={() => onSelect(null)}>
              <RotateCcw aria-hidden="true" /> Back to now
            </button>
          ) : null}
          <button type="button" className="sc-narr__btn" aria-pressed={paused} onClick={() => onPause(!paused)}>
            {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
            {paused ? "Resume" : "Pause"}
          </button>
        </div>
      </div>
      {runs.length ? (
        <ol className="sc-narr__rail">
          {shown.map((r, i) => (
            <li key={r.id} className="sc-narr__row" data-outcome={r.outcome} data-fresh={fresh !== null && fresh !== undefined && r.id === fresh ? "" : undefined}>
              <button type="button" className="sc-narr__pick" aria-current={i === at ? "true" : undefined} onClick={() => onSelect(i === 0 ? null : i)}>
                <span className="sc-narr__at">{ago(r.at, now)}</span>
                <span className="sc-narr__what">{r.reason}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="k-small">No turn on record yet.</p>
      )}
      {span > 0 ? (
        <label className="sc-scrub">
          <span>Oldest</span>
          <input
            type="range"
            min={0}
            max={span}
            step={1}
            value={span - at}
            aria-label="Replay its turns"
            aria-valuetext={`${ago(runs[at].at, now)}: ${runs[at].reason}`}
            onChange={(e) => {
              const i = span - Number(e.target.value);
              onSelect(i === 0 ? null : i);
            }}
          />
          <span>Now</span>
        </label>
      ) : null}
    </section>
  );
}
