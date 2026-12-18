import Link from "next/link";
import type { Metadata } from "next";
import AppShell from "@/components/v2/shell/AppShell";
import Agent from "@/components/characters/Agent";
import { live } from "@/lib/data/live";
import { CATEGORIES, CATEGORY_LABEL } from "@/lib/config";
import { stateReport } from "@/lib/view/report";
import { ESCROW } from "@/lib/escrow/contracts";
import { WINDOWS, type ChainFigures, type OurFigures, type PaidWork } from "@/lib/view/paid-work";

export const metadata: Metadata = {
  title: "The state of agents on BNB Smart Chain | MANDATE",
  description: "How many agents are registered on BNB Smart Chain, how many answer, how many can be hired for each job, why the rest cannot, and what buyers hired, read from the chain and from our own calls.",
};

export const revalidate = 300;
export const maxDuration = 60;

const n = (x: number) => x.toLocaleString("en-GB");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const usd = (x: number) => "$" + x.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The column heads, short enough for a phone: the last one says from when. */
function windowHead(key: (typeof WINDOWS)[number]["key"], since: string | null): string {
  if (key === "day") return "24 hours";
  if (key === "week") return "7 days";
  if (key === "month") return "30 days";
  return since ? `Since ${day(since)}` : "All time";
}

/** One row of a paid-work table: a figure under each window. */
function PaidRow<T>({ label, note, work, get, since }: { label: string; note?: string; work: Record<string, T>; get: (f: T) => string; since: string | null }) {
  return (
    <tr>
      <th scope="row">
        {label}
        {note ? <small>{note}</small> : null}
      </th>
      {WINDOWS.map((w) => (
        <td key={w.key} className="k-num" data-w={windowHead(w.key, since)}>
          {get(work[w.key]!)}
        </td>
      ))}
    </tr>
  );
}

/**
 * Paid agent work over the windows BNB Chain's dapp rankings use, here and on
 * every marketplace using its ERC-8183 escrow (lib/view/paid-work), with the
 * definitions BNB Chain counted Set and Earn hires by, quoted from its page.
 */
function PaidWorkSection({ p }: { p: PaidWork | null }) {
  return (
    <section className="k-section k-section--tight rp-body" aria-labelledby="rp-paid">
      <div className="k-wrap">
        <div className="rp-fig">
          <div className="rp-paid__head">
            <h2 id="rp-paid" className="k-h3">
              Paid agent work, counted the way BNB Chain counts
            </h2>
            <p className="k-small">Wallets that paid, paid hires, deliveries and dollars over 24 hours, 7 days and 30 days, the windows of BNB Chain&apos;s dapp rankings. Wallets we operate and calls our trial pool paid for are never in these figures.</p>
          </div>
          {p ? (
            <>
              <div className="k-table-wrap rp-paid" data-title="Through Mandate">
                <table className="k-table">
                  <thead>
                    <tr>
                      <th scope="col">Through Mandate</th>
                      {WINDOWS.map((w) => (
                        <th scope="col" key={w.key}>
                          {windowHead(w.key, p.since.ours)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <PaidRow<OurFigures> label="Wallets that paid" work={p.ours} since={p.since.ours} get={(f) => n(f.wallets)} />
                    <PaidRow<OurFigures> label="Of them, paid in two or more weeks" note="Monday to Sunday, UTC" work={p.ours} since={p.since.ours} get={(f) => n(f.back)} />
                    <PaidRow<OurFigures> label="Paid hires" note="Escrowed jobs and paid calls" work={p.ours} since={p.since.ours} get={(f) => n(f.hires)} />
                    <PaidRow<OurFigures> label="Delivered" work={p.ours} since={p.since.ours} get={(f) => n(f.delivered)} />
                    <PaidRow<OurFigures> label="Paid for delivered work" note="Dollar stablecoins" work={p.ours} since={p.since.ours} get={(f) => usd(f.usd)} />
                  </tbody>
                </table>
              </div>
              <div className="k-table-wrap rp-paid" data-title="Every marketplace on BNB Chain's escrow">
                <table className="k-table">
                  <thead>
                    <tr>
                      <th scope="col">Every marketplace on BNB Chain&apos;s escrow</th>
                      {WINDOWS.map((w) => (
                        <th scope="col" key={w.key}>
                          {windowHead(w.key, p.since.chain)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <PaidRow<ChainFigures> label="Jobs paid into escrow" work={p.chain} since={p.since.chain} get={(f) => n(f.jobs)} />
                    <PaidRow<ChainFigures> label="Different buyers" work={p.chain} since={p.since.chain} get={(f) => n(f.buyers)} />
                    <PaidRow<ChainFigures> label="Delivered" work={p.chain} since={p.since.chain} get={(f) => n(f.delivered)} />
                    <PaidRow<ChainFigures> label="Paid for delivered work" work={p.chain} since={p.since.chain} get={(f) => usd(f.usd)} />
                    <PaidRow<ChainFigures> label="Opened through Mandate" work={p.chain} since={p.since.chain} get={(f) => (f.jobs ? `${n(f.ours)} (${Math.round((f.ours / f.jobs) * 100)}%)` : "none")} />
                  </tbody>
                </table>
              </div>
              <p className="k-src rp-paid__src">
                Read {new Date(p.at).toUTCString().slice(5, 22)} UTC. Escrow: every job funded on BNB Chain&apos;s ERC-8183 contract {ESCROW.commerce.slice(0, 6)}…{ESCROW.commerce.slice(-4)}, each one&apos;s state read back from the chain; a job a seller opened with itself is left out. Paid calls: our record of each x402 payment and its transaction. We cannot see who funded each wallet, so jobs between wallets one person controls may be inside the chain-wide figures. The same figures are at /api/v1/report, under &quot;paid&quot;.
              </p>
              <details className="rp-table rp-paid__rules">
                <summary>How BNB Chain counted a hire in Set and Earn, in its own words</summary>
                <ul>
                  <li>&ldquo;A hire counts from the point its hire event is emitted onchain.&rdquo;</li>
                  <li>&ldquo;A token approval with no hire event doesn&apos;t count.&rdquo;</li>
                  <li>&ldquo;Hired by others. At least 3 completed hires from 3 distinct wallets that are not yours and not funded by yours.&rdquo;</li>
                  <li>&ldquo;Actually executes. Your agent has performed at least 5 onchain actions, on at least 3 separate days.&rdquo;</li>
                  <li>Excluded: &ldquo;Wallets sharing a common funding source, or transacting circularly with each other.&rdquo; &ldquo;Hires between a builder and wallets they control or fund.&rdquo; &ldquo;Automated multi-wallet participation.&rdquo;</li>
                </ul>
                <p className="k-src">
                  From{" "}
                  <a href="https://www.bnbchain.org/en/hackathons/smart-money-era-set-and-earn" rel="noopener" target="_blank">
                    BNB Chain&apos;s Set and Earn page
                  </a>
                  , the campaign of 1 October to 5 November 2026; read 18 December 2026.
                </p>
              </details>
            </>
          ) : (
            <p className="k-body">The paid record could not be read just now. That is our read failing, not an empty market.</p>
          )}
        </div>
      </div>
    </section>
  );
}

/** Bars for counts: each one labelled with its value, its exact figure in its title. */
function Bars({ rows, of }: { rows: { label: string; value: number; note?: string; href?: string }[]; of?: number }) {
  const top = of ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className="rp-bars">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${n(r.value)}${r.note ? ` ${r.note}` : ""}`}>
          <span className="rp-bars__l">{r.href ? <Link href={r.href}>{r.label}</Link> : r.label}</span>
          <span className="rp-bars__t" aria-hidden="true">
            <span className="rp-bars__f" style={{ width: `${r.value > 0 ? Math.max(1.5, (r.value / top) * 100) : 0}%` }} />
          </span>
          <span className="rp-bars__v k-num">
            {n(r.value)}
            {r.note ? <small> {r.note}</small> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The state of agents on BNB Smart Chain, every week and every five minutes
 * between: registered, listed under a job, answering, hireable, what keeps the
 * rest from being hired, what buyers hired and whether it was delivered. Each
 * figure says where it comes from, and the same figures are at /api/v1/report.
 */
export default async function ReportPage() {
  await live();
  const r = await stateReport();
  const listedTotal = Object.values(r.listed).reduce((a, b) => a + b, 0);
  const weeks = r.weeks ? [...r.weeks].reverse() : null;
  const weekTop = Math.max(1, ...(weeks ?? []).map((w) => w.jobs));
  return (
    <AppShell>
      <section className="k-section k-section--tight rp">
        <div className="k-wrap rp-head">
          <div className="rp-head__copy">
            <p className="k-src">
              Read {new Date(r.at).toUTCString().slice(5, 22)} UTC
              {r.registered ? `, registry at block ${n(Number(r.registered.block))}` : ""}
            </p>
            <h1 className="k-display">The state of agents on BNB Smart Chain</h1>
            <p className="k-lede">
              How many agents there are, how many answer, how many can be hired for each job, why the rest cannot, and what buyers hired. Read from the chain and from our own calls; every figure is also at{" "}
              <a className="k-link k-mono" href="/api/v1/report">
                /api/v1/report
              </a>
              .
            </p>
          </div>
          <div className="rp-head__art" aria-hidden="true">
            {CATEGORIES.map((c, i) => (
              <Agent key={c} job={c} seed={`report-${c}`} size={84} state={i % 2 ? "working" : "awake"} slot={`rp${i}`} />
            ))}
          </div>
        </div>
      </section>

      <section className="k-section k-section--tight rp-body">
        <div className="k-wrap">
          <dl className="rp-tiles">
            <div>
              <dt>Registered on ERC-8004</dt>
              <dd className="k-num">{r.registered ? n(r.registered.count) : "unread"}</dd>
            </div>
            <div>
              <dt>Under the four jobs</dt>
              <dd className="k-num">{n(listedTotal)}</dd>
            </div>
            <div>
              <dt>Answered our calls in the last day</dt>
              <dd className="k-num">{n(r.answering)}</dd>
            </div>
            <div>
              <dt>Can be hired now, mainnet</dt>
              <dd className="k-num">{n(r.hireableTotal)}</dd>
            </div>
            {/* Owner wallets, not builders: one builder can hold several, and ours are never counted (13 Dec). */}
            <div>
              <dt>Different owner wallets, ours left out</dt>
              <dd className="k-num">{n(r.ownerWallets)}</dd>
            </div>
            <div>
              <dt>More free on testnet</dt>
              <dd className="k-num">{n(r.testnetHireable)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <PaidWorkSection p={r.paid} />

      <section className="k-section k-section--tight rp-body">
        <div className="k-wrap rp-grid">
          <figure className="rp-fig">
            <figcaption>
              <h2 className="k-h3">From listed to hireable</h2>
              <p className="k-small">Agents whose own words file them under one of the four jobs; those that answered one of our calls in the last day; those a buyer can hire here now, whatever their job.</p>
            </figcaption>
            <Bars
              rows={[
                { label: "Under the four jobs", value: listedTotal },
                { label: "Answered in the last day", value: r.answering },
                { label: "Can be hired now", value: r.hireableTotal, href: "/agents" },
              ]}
            />
          </figure>
          <figure className="rp-fig">
            <figcaption>
              <h2 className="k-h3">Hireable now, by job</h2>
              <p className="k-small">Each job's agents a buyer can hire here now, beside how many are listed under it.</p>
            </figcaption>
            <Bars
              rows={[
                ...CATEGORIES.map((c) => ({ label: CATEGORY_LABEL[c], value: r.hireable[c], note: `of ${n(r.listed[c])} listed`, href: `/agents?category=${c}` })),
                // Hireable agents whose words name none of the four jobs: counted in "Can be hired now", so shown here too (18 Dec).
                ...(r.hireableOther > 0 ? [{ label: "Other work", value: r.hireableOther, note: "outside the four jobs", href: "/agents" }] : []),
              ]}
            />
          </figure>
        </div>
      </section>

      <section className="k-section k-section--tight rp-body">
        <div className="k-wrap rp-grid">
          <figure className="rp-fig">
            <figcaption>
              <h2 className="k-h3">Why answering agents cannot be hired</h2>
              <p className="k-small">Agents that answered us in the last day but cannot be hired here, by the reason on their page. Most offer no way to pay at all; a few are one fix away.</p>
            </figcaption>
            <Bars rows={r.why.slice(0, 8).map((w) => ({ label: w.reason, value: w.agents }))} />
          </figure>
          <figure className="rp-fig">
            <figcaption>
              <h2 className="k-h3">How the hireable ones answer</h2>
              <p className="k-small">The middle of their records over the last week, from every call our census made, for agents with twenty calls or more.</p>
            </figcaption>
            <dl className="rp-tiles rp-tiles--two">
              <div>
                <dt>Calls answered</dt>
                <dd className="k-num">{r.replies.medianPct === null ? "building" : `${r.replies.medianPct.toFixed(1)}%`}</dd>
              </div>
              <div>
                <dt>Time to answer</dt>
                <dd className="k-num">{r.replies.medianMs === null ? "building" : `${n(Math.round(r.replies.medianMs))} ms`}</dd>
              </div>
            </dl>
            <p className="k-small">{r.replies.agents ? `${r.replies.agents} agents have a record long enough to count.` : "The record began on 9 Dec; it fills as the census calls about every ten minutes."}</p>
          </figure>
        </div>
      </section>

      <section className="k-section k-section--tight rp-body">
        <div className="k-wrap">
          <figure className="rp-fig">
            <figcaption>
              <h2 className="k-h3">Escrowed jobs from buyers outside our wallets, by week</h2>
              <p className="k-small">Jobs on BNB Chain&apos;s ERC-8183 contract opened here by wallets we do not operate. Our own test jobs are counted nowhere.</p>
            </figcaption>
            {weeks && r.totals ? (
              <>
                <dl className="rp-tiles rp-tiles--three">
                  <div>
                    <dt>Jobs</dt>
                    <dd className="k-num">{n(r.totals.jobs)}</dd>
                  </div>
                  <div>
                    <dt>Delivered</dt>
                    <dd className="k-num">{r.totals.jobs ? `${n(r.totals.delivered)} (${((r.totals.delivered / r.totals.jobs) * 100).toFixed(0)}%)` : "none yet"}</dd>
                  </div>
                  <div>
                    <dt>Different buyers</dt>
                    <dd className="k-num">{n(r.totals.buyers)}</dd>
                  </div>
                </dl>
                <ol className="rp-cols" aria-label="Jobs by week">
                  {weeks.map((w) => (
                    <li key={w.week} title={`Week of ${day(w.week)}: ${w.jobs} jobs from ${w.buyers} buyers, ${w.delivered} delivered`}>
                      <span className="rp-cols__v k-num">{w.jobs || ""}</span>
                      <span className="rp-cols__t" aria-hidden="true">
                        <span className="rp-cols__f" style={{ height: `${w.jobs ? Math.max(3, (w.jobs / weekTop) * 100) : 0}%` }} />
                      </span>
                      <span className="rp-cols__l">{day(w.week)}</span>
                    </li>
                  ))}
                </ol>
                <details className="rp-table">
                  <summary>The figures as a table</summary>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Week of</th>
                        <th scope="col">Jobs</th>
                        <th scope="col">Delivered</th>
                        <th scope="col">Buyers</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.weeks!.map((w) => (
                        <tr key={w.week}>
                          <td>{day(w.week)}</td>
                          <td className="k-num">{w.jobs}</td>
                          <td className="k-num">{w.delivered}</td>
                          <td className="k-num">{w.buyers}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </>
            ) : (
              <p className="k-body">The job record could not be read just now. That is our read failing, not an empty market.</p>
            )}
          </figure>
        </div>
      </section>

      <section className="k-section k-section--tight rp-body">
        <div className="k-wrap rp-grid">
          <div className="rp-fig">
            <h2 className="k-h3">Kept on the record</h2>
            {/* Counted in payments, not agents, and our own failures apart from the sellers': they were inside the refusals (13 Dec). */}
            {r.kept?.theirs ? (
              <p className="k-body">
                Sellers took a payment and did not deliver {n(r.kept.theirs.took)} {r.kept.theirs.took === 1 ? "time" : "times"}, and refused a correct payment {n(r.kept.theirs.refused)}{" "}
                {r.kept.theirs.refused === 1 ? "time" : "times"}. {n(r.kept.ours)} more {r.kept.ours === 1 ? "failure was" : "failures were"} our own mistakes. Each stays on{" "}
                <Link className="k-link" href="/graveyard">
                  the record
                </Link>
                , in its own words.
              </p>
            ) : r.kept ? (
              <p className="k-body">
                {n(r.kept.took)} paid calls did not deliver and {n(r.kept.refused)} payments were refused, {n(r.kept.ours)} of them through our own mistakes.
              </p>
            ) : (
              <p className="k-body">The record of failures could not be read just now.</p>
            )}
          </div>
          <div className="rp-fig">
            <h2 className="k-h3">Where each figure comes from</h2>
            <p className="k-small">
              Registrations: the ERC-8004 identity registry&apos;s own counter. Listed and answering: our census, which calls every agent that answered in the last day about every ten minutes and the rest in turn. Hireable: the same rule every page here uses. Jobs and deliveries: BNB Chain&apos;s ERC-8183 escrow, read back from the chain. How we check is on{" "}
              <Link className="k-link" href="/trust">
                How we check
              </Link>
              .
            </p>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
