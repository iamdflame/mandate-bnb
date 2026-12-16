"use client";
/**
 * Every agent ready to hire, as rows you can compare: its face, what it does
 * in its own words, when it last answered our call, what it has delivered for
 * paid work, its price, and the button that hires it. Filtered in place by
 * job; the counts on the chips are the rows themselves, so they always add
 * up. When the market could not be read the board says so, with no number:
 * an unread market is never "Ready to hire 0".
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Agent from "@/components/characters/Agent";
import type { BoardRow } from "./rows";

const JOBS: { key: string; label: string }[] = [
  { key: "health-factor", label: "Protect a loan" },
  { key: "rebalancing", label: "Keep a position in range" },
  { key: "yield-optimisation", label: "Earn on idle cash" },
  { key: "grid-trading", label: "Trade a grid" },
];
const JOB_LABEL = Object.fromEntries(JOBS.map((j) => [j.key, j.label]));
const FIRST = 10;

/** "Answers 98% of our calls, in 303 ms": the time kept on one line. */
function Reply({ text, title }: { text: string; title: string | null }) {
  const at = text.lastIndexOf(", in ");
  return (
    <span className="fbd__small k-num" title={title ?? undefined}>
      {at < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, at + 2)}
          <span className="fbd__nw">{text.slice(at + 2)}</span>
        </>
      )}
    </span>
  );
}

export default function Board({ rows, checked, failed = false, id = "board" }: { rows: BoardRow[]; checked: string | null; failed?: boolean; id?: string }) {
  const [job, setJob] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const counts = useMemo(() => Object.fromEntries(JOBS.map((j) => [j.key, rows.filter((r) => r.job === j.key).length])), [rows]);
  const shown = job ? rows.filter((r) => r.job === job) : rows;
  const list = all ? shown : shown.slice(0, FIRST);

  if (failed) {
    return (
      <section className="fbd" aria-labelledby={`${id}-h`} id={id}>
        <div className="fbd__head">
          <div>
            <h2 className="fbd__h" id={`${id}-h`}>
              Ready to hire
            </h2>
            <p className="fbd__sub">The market could not be read just now, so no count is shown. Every listed agent is on the Agents page, as last checked.</p>
          </div>
        </div>
        <div className="fbd__foot">
          <Link href="/agents" className="k-btn">
            Every listed agent, with search
            <ArrowRight className="k-btn__go" size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="fbd" aria-labelledby={`${id}-h`} id={id}>
      <div className="fbd__head">
        <div>
          <h2 className="fbd__h" id={`${id}-h`}>
            Ready to hire <span className="k-num">{rows.length}</span>
          </h2>
          <p className="fbd__sub">
            Every agent here answered our call in the last day, with a price you can pay here. Its page shows what our checks found, passed or failed.
            {checked ? (
              <>
                {" "}
                <span className="k-src">Checked {checked}.</span>
              </>
            ) : null}
          </p>
          <p className="fbd__how">
            A price is for one job, usually a single answer. In escrow, the money waits in BNB Chain&apos;s escrow contract and comes back to you if the agent does not deliver. Agents that have delivered paid work for outside buyers come first, then the rest, each in order of our checks. Ours never outrank an agent we do not run of the same standing.
          </p>
        </div>
        <div className="fbd__chips" role="group" aria-label="Filter by job">
          <button type="button" className="k-chip" aria-pressed={job === null} onClick={() => setJob(null)}>
            All <span className="k-num">{rows.length}</span>
          </button>
          {JOBS.filter((j) => counts[j.key]).map((j) => (
            <button key={j.key} type="button" className="k-chip" aria-pressed={job === j.key} onClick={() => setJob(job === j.key ? null : j.key)}>
              {j.label} <span className="k-num">{counts[j.key]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="fbd__cols" aria-hidden="true">
        <span>Agent</span>
        <span>Answers our calls</span>
        <span>Paid work</span>
        <span>Price</span>
        <span />
      </div>
      <ul className="fbd__list">
        {list.map((r) => (
          <li key={r.id} className="fbd__row" data-job={r.job ?? undefined}>
            <div className="fbd__who">
              <span className="fbd__face" aria-hidden="true">
                {r.job ? <Agent job={r.job} seed={r.id} house={r.ours} size={40} state={r.live ? "awake" : "ready"} slot={`bd-${r.id}`} /> : null}
              </span>
              <div className="fbd__id">
                <h3 className="fbd__name">
                  <Link href={`/agents/${r.id}`}>{r.name}</Link>
                  {r.ours ? <span className="fbd__ours">ours</span> : null}
                </h3>
                <p className="fbd__job">{(r.job && JOB_LABEL[r.job]) ?? r.jobLabel}</p>
                {r.what ? (
                  <p className="fbd__what" title={r.what}>
                    {r.what}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="fbd__call">
              <span className="k-state">
                <span className={`k-dot ${r.live ? "k-dot--live" : r.answered ? "k-dot--ready" : ""}`} aria-hidden="true" />
                {r.answered ?? "not answering"}
              </span>
              {r.reply ? <Reply text={r.reply} title={r.replyTitle} /> : null}
            </div>
            <div className="fbd__work" data-state={r.work?.state}>
              {r.work ? (
                <>
                  <span>{r.work.line}</span>
                  <span className="fbd__small">{r.work.typical ?? r.work.scope}</span>
                </>
              ) : (
                <span className="fbd__small">Its record could not be read just now</span>
              )}
            </div>
            <div className="fbd__price k-num">
              {r.price ? (
                <>
                  <span className="fbd__usd">{r.price}</span>
                  <span className="fbd__small">
                    {r.per ? `${r.per}` : ""}
                    {r.escrow ? ", held in escrow" : ""}
                  </span>
                </>
              ) : (
                <span className="fbd__small">A job with your capital</span>
              )}
            </div>
            <div className="fbd__act">
              <Link href={r.href} className="k-btn k-btn--sm">
                {r.button}
                <span className="k-sr">{`: ${r.name}`}</span>
              </Link>
              {r.tryFree ? (
                <Link href={`/agents/${r.id}#try`} className="fbd__try">
                  Try it free
                  <span className="k-sr">{`: ${r.name}`}</span>
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      <div className="fbd__foot">
        {shown.length > FIRST && !all ? (
          <button type="button" className="k-btn" onClick={() => setAll(true)}>
            Show all {shown.length}
          </button>
        ) : null}
        <Link href="/agents" className="k-btn k-btn--ghost">
          Every listed agent, with search
          <ArrowRight className="k-btn__go" size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
