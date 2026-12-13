"use client";

import { History, Pause, Play, RotateCcw } from "lucide-react";
import { useMask } from "@/components/app/HideValues";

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

/** A reason with its figures taken out: turns that differ only in a reading (a tick, a price) say the same thing. */
const gist = (r: NarrationRun) => `${r.outcome}|${r.reason.replace(/-?\d[\d,.]*/g, "#")}`;

/** Turns in a row that said the same thing, as one line: where it starts in the list, how many, and whether they were word for word. */
export interface NarrationLine {
  start: number;
  count: number;
  same: boolean;
}

/** Folds turns in a row that say the same thing into one line (pure, newest first). */
export function foldLines(runs: NarrationRun[]): NarrationLine[] {
  const out: NarrationLine[] = [];
  for (let i = 0; i < runs.length; i++) {
    const last = out[out.length - 1];
    if (last && gist(runs[last.start]) === gist(runs[i])) {
      last.count += 1;
      if (runs[i].reason !== runs[last.start].reason) last.same = false;
      continue;
    }
    out.push({ start: i, count: 1, same: true });
  }
  return out;
}

/**
 * What the agent did, as plain lines from its own runs, newest first, beside
 * its stage. Turns in a row that said the same thing are one line ("× 12"),
 * so the one that differs stands out. Pause holds the stage still (it keeps
 * listening). The lines replay older runs: the stage is a pure function of a
 * run, so replay is the stage fed that run. Under reduced motion a new run is
 * a highlighted line instead of a beat.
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
  max = 6,
  onReplayLast,
  lastActionAt = null,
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
  /** Replays its last real action on the stage. */
  onReplayLast?: () => void;
  lastActionAt?: string | null;
}) {
  const mask = useMask();
  const at = selected ?? 0;
  const lines = foldLines(runs);
  const atLine = lines.findIndex((l) => at >= l.start && at < l.start + l.count);
  const shown = lines.slice(0, Math.max(max, atLine + 1));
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
          {shown.map((l, li) => {
            const r = runs[l.start];
            const oldest = runs[l.start + l.count - 1];
            return (
              <li key={r.id} className="sc-narr__row" data-outcome={r.outcome} data-fresh={fresh !== null && fresh !== undefined && r.id === fresh ? "" : undefined}>
                <button type="button" className="sc-narr__pick" aria-current={li === atLine ? "true" : undefined} onClick={() => onSelect(l.start === 0 ? null : l.start)}>
                  <span className="sc-narr__at">
                    {ago(r.at, now)}
                    {l.count > 1 ? <span className="sc-narr__span"> to {ago(oldest.at, now)}</span> : null}
                  </span>
                  <span className="sc-narr__what">
                    {mask(r.reason)}
                    {l.count > 1 ? (
                      <span className="sc-narr__times" title={l.same ? `${l.count} turns said exactly this` : `${l.count} turns said this, with their own readings`}>
                        {`× ${l.count}`}
                        {l.same ? null : <span className="sc-narr__like"> like this</span>}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="k-small">No turn on record yet.</p>
      )}
      {onReplayLast && lastActionAt ? (
        <button type="button" className="sc-narr__btn sc-narr__last" onClick={onReplayLast}>
          <History aria-hidden="true" /> Replay its last action
          <span className="sc-narr__when"> from {new Date(lastActionAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</span>
        </button>
      ) : null}
    </section>
  );
}

/**
 * The replay scrubber, under the stage it drives: oldest on the left, now on
 * the right; dragging it feeds the stage each older turn in turn.
 */
export function Scrubber({ runs, selected, onSelect, now }: { runs: NarrationRun[]; selected: number | null; onSelect: (i: number | null) => void; now: number }) {
  const span = runs.length - 1;
  if (span < 1) return null;
  const at = selected ?? 0;
  return (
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
      <span>{selected === null ? "Now" : ago(runs[at].at, now)}</span>
    </label>
  );
}
