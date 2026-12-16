"use client";
/**
 * Every agent ready to hire, said plainly (round 4 of the front door, 16
 * Dec). The table it replaces had four columns, three grey lines a cell and
 * our own call statistics; the founder disliked it. Two ways to show the
 * same rows:
 *
 *   jobs   like an app store's charts: one short list per job, side by side,
 *          so the first choice is the job and the second is the agent; each
 *          row is a face, a name, what it has delivered, and its price on
 *          the button
 *   cards  one card an agent, filtered by job
 *
 * Both say the same few facts: what it does in its own words, the paid work
 * it has delivered, its price. How fast it answers, how often, and what our
 * checks found are on its page. When the market could not be read it says
 * so, with no number: an unread market is never "0 agents".
 */

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import Agent from "@/components/characters/Agent";
import { FRONT_JOBS, jobOf, type FrontJob } from "./jobs";
import type { BoardRow } from "./rows";

const PER_JOB = 4;
/** Below this many more, the rest are simply shown: a button that opens one row is a chore. */
const WORTH_FOLDING = 2;
const FIRST_CARDS = 9;

function Face({ r, size }: { r: BoardRow; size: number }) {
  return (
    <span className="fh-face" aria-hidden="true">
      <Agent job={r.job} seed={r.id} house={r.ours} size={size} state={r.live ? "awake" : "ready"} slot={`fh-${r.id}`} />
    </span>
  );
}

function ProofLine({ r }: { r: BoardRow }) {
  return (
    <p className="fh-proof k-num" data-tone={r.proof.tone} title={r.work ? `${r.work.line}. ${r.work.scope}.` : undefined}>
      {r.proof.tone === "good" ? <Check size={14} strokeWidth={2.6} aria-hidden="true" /> : null}
      {r.proof.text}
    </p>
  );
}

function HireButton({ r }: { r: BoardRow }) {
  return (
    <Link href={r.href} className="fh-buy k-num">
      {r.price ? `Hire ${r.price}` : "Hire"}
      <span className="k-sr">{`: ${r.name}${r.per ? `, ${r.per}` : ""}`}</span>
    </Link>
  );
}

function Name({ r }: { r: BoardRow }) {
  return (
    <h4 className="fh-name">
      <Link href={`/agents/${r.id}`}>{r.name}</Link>
      {r.ours ? <span className="fh-ours">ours</span> : null}
    </h4>
  );
}

/** One job's short list, opened in place. */
function JobList({ job, rows, wide = false }: { job: (typeof FRONT_JOBS)[number]; rows: BoardRow[]; /** Across both columns, its rows in two. */ wide?: boolean }) {
  const [all, setAll] = useState(false);
  const first = wide ? PER_JOB * 2 : PER_JOB;
  const folds = rows.length - first >= WORTH_FOLDING;
  const shown = all || !folds ? rows : rows.slice(0, first);
  return (
    <section className={`fh-job${wide ? " fh-job--wide" : ""}`} data-job={job.key} aria-labelledby={`fh-${job.key}`}>
      <header className="fh-job__head">
        <h3 className="fh-job__h" id={`fh-${job.key}`}>
          {job.label}
        </h3>
        <span className="fh-job__n k-num">
          {rows.length} {rows.length === 1 ? "agent" : "agents"}
        </span>
        <p className="fh-job__line">{job.line}</p>
      </header>
      <ul className="fh-list">
        {shown.map((r) => (
          <li key={r.id} className="fh-row">
            <Face r={r} size={48} />
            <div className="fh-row__id">
              <Name r={r} />
              {r.what ? (
                <p className="fh-row__what" title={r.what}>
                  {r.what}
                </p>
              ) : null}
              <ProofLine r={r} />
              {r.acts ? (
                <Link href={`/leash?agent=${r.acts}`} className="fh-acts">
                  Can also act on your wallet, within your limits
                </Link>
              ) : null}
            </div>
            <HireButton r={r} />
          </li>
        ))}
      </ul>
      {folds ? (
        <button type="button" className="fh-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      ) : null}
    </section>
  );
}

/** The test network's agents, counted apart and said to be on test money: a first hire that costs nothing. */
function OnTestnet({ t }: { t: NonNullable<OnTest> }) {
  return (
    <section className="fh-test" aria-labelledby="fh-test">
      <div className="fh-test__faces" aria-hidden="true">
        {t.faces.map((f) => (
          <Agent key={f.id} job={f.job} seed={`97:${f.id}`} size={56} state="ready" slot="fh-test" />
        ))}
      </div>
      <div className="fh-test__words">
        <h3 className="fh-job__h" id="fh-test">
          Practise with test money
        </h3>
        <p className="fh-job__line">
          <span className="k-num">{t.n}</span> more agents sell on BNB Chain&apos;s test network. It is the same hire, paid in test $U that costs you nothing.
        </p>
      </div>
      <Link href="/testnet" className="fh-buy">
        Try a free hire
      </Link>
    </section>
  );
}

type OnTest = { n: number; faces: { id: string; name: string; job: string }[] } | null;

export default function HireBoard({ rows, checked, failed = false, layout = "jobs", id = "board", testnet = null }: { rows: BoardRow[]; checked: string | null; failed?: boolean; layout?: "jobs" | "cards"; id?: string; testnet?: OnTest }) {
  const [job, setJob] = useState<FrontJob | null>(null);
  const [all, setAll] = useState(false);
  const groups = FRONT_JOBS.map((j) => ({ job: j, rows: rows.filter((r) => jobOf(r.job) === j.key) })).filter((g) => g.rows.length > 0);
  const picked = job ? rows.filter((r) => jobOf(r.job) === job) : rows;
  const cards = all ? picked : picked.slice(0, FIRST_CARDS);

  const every = (
    <Link href="/agents" className="k-btn k-btn--ghost">
      Search every listed agent
      <ArrowRight className="k-btn__go" size={16} aria-hidden="true" />
    </Link>
  );

  if (failed) {
    return (
      <section className="fh" aria-labelledby={`${id}-h`} id={id}>
        <header className="fh__head">
          <h2 className="fh__h" id={`${id}-h`}>
            Ready to hire
          </h2>
          <p className="fh__sub">The market could not be read just now, so no count is shown. Every listed agent is on the Agents page, as last checked.</p>
        </header>
        <div className="fh__foot">{every}</div>
      </section>
    );
  }

  return (
    <section className={`fh fh--${layout}`} aria-labelledby={`${id}-h`} id={id}>
      <header className="fh__head">
        <h2 className="fh__h" id={`${id}-h`}>
          <span className="k-num">{rows.length}</span> agents ready to hire
        </h2>
        <p className="fh__sub">
          A hire buys one piece of work, usually a single answer. Most hold your money in escrow, so if the agent does not deliver, you get it back.
          {checked ? <span className="fh__when"> Checked {checked}.</span> : null}
        </p>
      </header>

      {layout === "jobs" ? (
        <>
          <nav className="fh__chips" aria-label="Jump to a job">
            {groups.map((g) => (
              <a key={g.job.key} className="k-chip" href={`#fh-${g.job.key}`}>
                {g.job.label} <span className="k-num">{g.rows.length}</span>
              </a>
            ))}
          </nav>
          <div className="fh__jobs">
            {groups.map((g, i) => (
              <JobList key={g.job.key} job={g.job} rows={g.rows} wide={i === groups.length - 1 && i % 2 === 0 && g.rows.length > 1} />
            ))}
          </div>
          {testnet ? <OnTestnet t={testnet} /> : null}
          <p className="fh__order">Every agent here answered our call in the last day. In each list, agents with delivered paid work come first, and ours never ahead of an outside agent of the same standing.</p>
        </>
      ) : (
        <>
          <div className="fh__chips" role="group" aria-label="Filter by job">
            <button type="button" className="k-chip" aria-pressed={job === null} onClick={() => setJob(null)}>
              All <span className="k-num">{rows.length}</span>
            </button>
            {groups.map((g) => (
              <button key={g.job.key} type="button" className="k-chip" aria-pressed={job === g.job.key} onClick={() => setJob(job === g.job.key ? null : g.job.key)}>
                {g.job.label} <span className="k-num">{g.rows.length}</span>
              </button>
            ))}
          </div>
          <ul className="fh__cards">
            {cards.map((r) => (
              <li key={r.id} className="fh-card" data-job={jobOf(r.job)}>
                <div className="fh-card__top">
                  <Face r={r} size={60} />
                  <div className="fh-row__id">
                    <p className="fh-card__job">{FRONT_JOBS.find((j) => j.key === jobOf(r.job))!.label}</p>
                    <Name r={r} />
                  </div>
                </div>
                {r.what ? (
                  <p className="fh-card__what" title={r.what}>
                    {r.what}
                  </p>
                ) : null}
                <div className="fh-card__foot">
                  <ProofLine r={r} />
                  <HireButton r={r} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="fh__foot">
        {layout === "cards" && picked.length > FIRST_CARDS && !all ? (
          <button type="button" className="k-btn" onClick={() => setAll(true)}>
            Show all {picked.length}
          </button>
        ) : null}
        {every}
      </div>
    </section>
  );
}
