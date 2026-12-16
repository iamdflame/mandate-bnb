"use client";
/**
 * Every agent ready to hire, as rows you can compare: what it does in its own
 * words, when it last answered our call, what it has delivered for paid work,
 * its price, and the button that hires it. Filtered in place by job; the
 * counts on the chips are the rows themselves, so they always add up.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { BoardRow } from "./rows";

const JOBS: { key: string; label: string }[] = [
  { key: "health-factor", label: "Protect a loan" },
  { key: "rebalancing", label: "Keep a position in range" },
  { key: "yield-optimisation", label: "Earn on idle cash" },
  { key: "grid-trading", label: "Trade a grid" },
];
const FIRST = 10;

export default function Board({ rows, checked, id = "board" }: { rows: BoardRow[]; checked: string | null; id?: string }) {
  const [job, setJob] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const counts = useMemo(() => Object.fromEntries(JOBS.map((j) => [j.key, rows.filter((r) => r.job === j.key).length])), [rows]);
  const shown = job ? rows.filter((r) => r.job === job) : rows;
  const list = all ? shown : shown.slice(0, FIRST);
  return (
    <section className="fbd" aria-labelledby={`${id}-h`} id={id}>
      <div className="fbd__head">
        <div>
          <h2 className="fbd__h" id={`${id}-h`}>
            Ready to hire <span className="k-num">{rows.length}</span>
          </h2>
          <p className="fbd__sub">
            Every agent here answered our call in the last day, with a price we can pay. Its page shows what our checks found, passed or failed.{checked ? <span className="k-src"> Checked {checked}.</span> : null}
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
        <span>Our last call</span>
        <span>Paid work</span>
        <span>Price</span>
        <span />
      </div>
      <ul className="fbd__list">
        {list.map((r) => (
          <li key={r.id} className="fbd__row" data-job={r.job ?? undefined}>
            <div className="fbd__who">
              <h3 className="fbd__name">
                <Link href={`/agents/${r.id}`}>{r.name}</Link>
                {r.ours ? <span className="k-tag k-tag--ours">Ours</span> : null}
              </h3>
              <p className="fbd__job">{r.jobLabel}</p>
              {r.what ? <p className="fbd__what" title={r.what}>{r.what}</p> : null}
            </div>
            <div className="fbd__call">
              <span className="k-state">
                <span className={`k-dot ${r.live ? "k-dot--live" : r.answered ? "k-dot--ready" : ""}`} aria-hidden="true" />
                {r.answered ?? "not answering"}
              </span>
              {r.reply ? (
                <span className="fbd__small k-num" title={r.replyTitle ?? undefined}>
                  {r.reply}
                </span>
              ) : null}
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
                  Try free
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
