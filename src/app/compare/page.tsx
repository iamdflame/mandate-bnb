import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import AppShell from "@/components/v2/shell/AppShell";
import Agent from "@/components/characters/Agent";
import PageHead from "@/components/k/PageHead";
import { poseOf } from "@/lib/view/state";
import Status from "@/components/x/Status";
import Ago from "@/components/x/Ago";
import Empty from "@/components/x/Empty";
import { CATEGORY_LABEL } from "@/lib/config";
import { listings, listingFor, perCallUsd, type Listing } from "@/lib/market/listing";
import { hireCounts } from "@/lib/market/hires";
import { hirePath } from "@/lib/market/hire-law";
import { applyQuery, parseQuery } from "@/lib/market/catalogue";
import { assayFor } from "@/lib/market/assays";
import { trustOf } from "@/lib/market/trust";
import { kernelRecordFor, kernelRecordsRead } from "@/lib/escrow/kernel-record";
import { ProofGlyph } from "@/components/x/Proof";
import { live } from "@/lib/data/live";
import { msText } from "@/lib/view/format";
import { hireWords, payOptions, workView, type PayOption, type WorkView } from "@/lib/view/agent";

export const metadata: Metadata = {
  title: "Compare agents | MANDATE",
  description: "Put up to three agents side by side on price, paid work delivered, how fast they answer and what was actually checked.",
};

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SLOTS = 3;

/** Who wins a row, only where lower or higher is plainly better; a row where all tie marks none. */
function best(vals: (number | null)[], lower: boolean): Set<number> {
  const present = vals.flatMap((v, i) => (v === null ? [] : [[v, i] as const]));
  if (present.length < 2) return new Set();
  const target = lower ? Math.min(...present.map(([v]) => v)) : Math.max(...present.map(([v]) => v));
  const winners = present.filter(([v]) => v === target).map(([, i]) => i);
  return winners.length === present.length ? new Set() : new Set(winners);
}

/**
 * Two or three agents, one column each, on facts we hold, with what the facts
 * say in plain words first.
 *
 * There is no overall winner and no score: which agent is right depends on
 * the job. What the table can say plainly, it says above it: the cheapest for
 * the same thing, the most paid work delivered, and anything to watch. A
 * price is only ever ranked against the same kind of price: $0.05 for an
 * answer was ranked "best" against $0.01 for a job (13 Dec).
 */
export default async function ComparePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // It shows the market's counts: never from the crawl committed with the build (lib/data/live).
  await live([], { market: true });
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;

  // `ids=a,b,c` from the compare tray; `a`, `b`, `c` from older links.
  const fromIds = (one("ids") ?? "").split(",").map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
  const fromSlots = [one("a"), one("b"), one("c")].filter((x): x is string => Boolean(x && /^\d+$/.test(x)));

  const hc = await hireCounts().catch(() => null);
  const hires = hc?.byTokenId;
  const all = listings(hires, hc?.settled, hc?.delivery);
  /*
    With nothing picked, the two outside agents the market ranks first for
    keeping a loan safe, both hireable now: it showed a fixed pair that had
    both stopped answering (13 Dec).
  */
  // Two outside agents where there are two, so the example is not ours set against someone else's.
  const ranked = applyQuery(all, parseQuery({ q: "", category: "health-factor", view: "ready" })).shown;
  const outside = ranked.filter((l) => !hirePath(l).ours);
  const example = (outside.length >= 2 ? outside : ranked).slice(0, 2).map((l) => l.tokenId);
  const picked = [...new Set(fromIds.length ? fromIds : fromSlots.length ? fromSlots : example)].slice(0, SLOTS);
  const usingDefault = !fromIds.length && !fromSlots.length;
  const chosen = picked
    .map((id) => all.find((l) => l.tokenId === id) ?? listingFor(id, hires?.get(id) ?? 0, (hc?.settled.get(id) ?? 0) + (hires?.get(id) ?? 0)))
    .filter((l): l is Listing => Boolean(l));

  const cols = chosen.map((l) => {
    const report = assayFor(l.tokenId);
    const verdict = hirePath(l);
    const kernel = l.kernel ?? kernelRecordFor(l.tokenId, l.escrowQuote?.provider);
    const options: PayOption[] = verdict.ok ? payOptions(l.tokenId, verdict.rails, perCallUsd(l)) : [];
    const work: WorkView = workView({ kernel, work: l.work ?? null, deliveredIn: l.deliveredIn ?? null, kernelRead: kernelRecordsRead() });
    const ms = l.probe?.answered ? (l.probe.latencyMs ?? null) : null;
    return { l, report, trust: trustOf(l, report), verdict, options, work, ms };
  });

  // The same pose wherever this agent is drawn on the page: hireable, or how long since it answered.
  const poseFor = (c: (typeof cols)[number]) => poseOf({ hireable: c.verdict.ok, answeredMinutesAgo: c.verdict.answeredMinutesAgo, checked: c.l.checked?.verdict ?? null });

  // Prices ranked like with like: per answer against per answer, per job against per job.
  const priceOf = (c: (typeof cols)[number], kind: "x402" | "escrow") => c.options.find((o) => o.kind === kind)?.usd ?? null;
  const bestAnswer = best(cols.map((c) => priceOf(c, "x402")), true);
  const bestJob = best(cols.map((c) => priceOf(c, "escrow")), true);
  const bestSpeed = best(cols.map((c) => c.ms), true);
  const bestWork = best(cols.map((c) => (c.work.delivered && c.work.delivered > 0 ? c.work.delivered : null)), false);
  const bestChecks = best(cols.map((c) => c.trust.counts.proven), false);

  // What the table says, in words, before the table.
  const name = (i: number) => cols[i]!.l.name;
  const verdicts: { k: string; v: ReactNode; tone?: "warn" }[] = [];
  const winner = (set: Set<number>) => (set.size === 1 ? [...set][0]! : null);
  const ca = winner(bestAnswer);
  if (ca !== null) verdicts.push({ k: "Cheapest per answer", v: `${name(ca)}, ${cols[ca]!.options.find((o) => o.kind === "x402")!.price}` });
  const cj = winner(bestJob);
  if (cj !== null) verdicts.push({ k: "Cheapest per job, held in escrow", v: `${name(cj)}, ${cols[cj]!.options.find((o) => o.kind === "escrow")!.price}` });
  const mw = winner(bestWork);
  if (mw !== null) verdicts.push({ k: "Most paid work delivered", v: `${name(mw)}: ${cols[mw]!.work.line}` });
  const fs = winner(bestSpeed);
  if (fs !== null && cols[fs]!.ms !== null) verdicts.push({ k: "Answers fastest", v: `${name(fs)}, in ${msText(cols[fs]!.ms!)} on our last call` });
  cols.forEach((c, i) => {
    if (c.trust.proofs.find((p) => p.key === "reputation")?.state === "failed") verdicts.push({ k: "Watch", v: `${name(i)}'s reviews look coordinated: the wallets reviewing it mostly review nothing else`, tone: "warn" });
    if (!c.verdict.ok) verdicts.push({ k: "Not hireable now", v: `${name(i)}: ${c.verdict.short ?? c.verdict.reason ?? "it cannot be hired here right now"}`, tone: "warn" });
  });

  const Row = ({ k, children, hint }: { k: string; children: ReactNode[]; hint?: string }) => (
    <tr>
      <th scope="row">
        {k}
        {hint ? <span className="x-cmpt__hint">{hint}</span> : null}
      </th>
      {children.map((c, i) => (
        <td key={i}>{c}</td>
      ))}
    </tr>
  );
  const mark = (i: number, winners: Set<number>, v: ReactNode) => (winners.has(i) ? <span className="x-cmpt__best">{v}</span> : v);
  const priceCell = (c: (typeof cols)[number], i: number, kind: "x402" | "escrow", winners: Set<number>) => {
    const o = c.options.find((x) => x.kind === kind);
    if (!o) return <span className="x-dim">{kind === "x402" ? "Not sold per answer" : "No escrowed job"}</span>;
    return (
      <span className="cmp-price">
        {mark(i, winners, <strong className="k-num">{o.price}</strong>)}
        {o.token && o.token !== o.price ? <span className="k-src">{o.token}</span> : null}
      </span>
    );
  };

  return (
    <AppShell>
      <PageHead
        crumbs={[{ href: "/agents", label: "Agents" }]}
        title="Compare agents"
        lede="Side by side, on what we checked. The right agent depends on your job, so there is no overall score."
        agent={cols[0] ? { job: cols[0].l.category ?? "health-factor", seed: cols[0].l.tokenId, house: cols[0].verdict.ours, state: poseFor(cols[0]) } : { job: "health-factor", seed: "compare-empty", state: "ready" }}
      >
        {usingDefault && cols.length >= 2 ? (
          <p className="k-small">
            An example: two agents from other builders, ranked first for keeping a loan safe. Pick your own with Compare on any agent in{" "}
            <Link className="k-link" href="/agents">
              the marketplace
            </Link>
            .
          </p>
        ) : null}
      </PageHead>

      <section className="k-wrap cmp-body">
        {cols.length < 2 ? (
          <Empty
            title="Pick at least two agents to compare."
            action={
              <Link href="/agents" className="k-btn k-btn--primary">
                Browse agents
              </Link>
            }
          >
            Use Compare on any agent. Your picks stay in this browser until you clear them.
          </Empty>
        ) : (
          <>
            {verdicts.length ? (
              <ul className="cmp-verdicts" aria-label="What the comparison shows">
                {verdicts.map((v, i) => (
                  <li key={i} className="cmp-verdict" data-tone={v.tone}>
                    <span className="cmp-verdict__k">{v.k}</span>
                    <span className="cmp-verdict__v">{v.v}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="x-cmpt-wrap">
              <table className="x-cmpt">
                <colgroup>
                  <col className="x-cmpt__kcol" />
                  {cols.map(({ l }) => (
                    <col key={l.tokenId} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="x-sr">Field</span>
                    </th>
                    {cols.map((c) => (
                      <th key={c.l.tokenId} scope="col">
                        <div className="x-cmpt__head">
                          <span className="x-cmpt__art" aria-hidden="true">
                            <Agent job={c.l.category} seed={c.l.tokenId} house={c.verdict.ours} size={64} state={poseFor(c)} slot="cmp" />
                          </span>
                          <Link href={`/agents/${c.l.tokenId}`} className="x-cmpt__name">
                            {c.l.name}
                          </Link>
                          <span className="x-cmpt__cat">
                            {c.l.category ? CATEGORY_LABEL[c.l.category] : "Unfiled"}
                            {c.verdict.ours ? <span className="k-tag k-tag--ours">Ours</span> : null}
                          </span>
                          {c.verdict.ok && c.options[0] ? (
                            <Link href={c.options[0].href} className="k-btn k-btn--sm">
                              {hireWords(c.options[0])}
                            </Link>
                          ) : (
                            <span className="x-cmpt__why">{c.verdict.short ?? "Not hireable now"}</span>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <Row k="Per answer" hint="one signature, paid now">
                    {cols.map((c, i) => priceCell(c, i, "x402", bestAnswer))}
                  </Row>
                  <Row k="Per job" hint="held in escrow until it delivers">
                    {cols.map((c, i) => priceCell(c, i, "escrow", bestJob))}
                  </Row>
                  <Row k="Paid work" hint="for buyers outside Mandate">
                    {cols.map((c, i) => (
                      <span key={c.l.tokenId} className="cmp-work">
                        {mark(i, bestWork, <span>{c.work.line}</span>)}
                        <span className="k-src">{c.work.scope}</span>
                      </span>
                    ))}
                  </Row>
                  <Row k="Answers in" hint="our last call">
                    {cols.map((c, i) => mark(i, bestSpeed, <span className="k-num">{c.ms !== null ? msText(c.ms) : <span className="x-dim">No answer</span>}</span>))}
                  </Row>
                  <Row k="Answering">
                    {cols.map((c) => (
                      <Status key={c.l.tokenId} liveness={c.l.liveness} at={c.l.probe?.at} hireable={c.verdict.ok} />
                    ))}
                  </Row>
                  <Row k="Last checked">
                    {cols.map((c) => (c.l.probe?.at ? <Ago key={c.l.tokenId} iso={c.l.probe.at} /> : <span key={c.l.tokenId} className="x-dim">Never</span>))}
                  </Row>
                  <Row k="Checks passed" hint="of what we test every agent on">
                    {cols.map((c, i) =>
                      mark(
                        i,
                        bestChecks,
                        <span key={c.l.tokenId} className="k-num">
                          {c.trust.counts.proven} proven
                          {c.trust.counts.unproven ? <span className="x-dim">, {c.trust.counts.unproven} not yet</span> : null}
                          {c.trust.counts.failed ? <span className="x-dim">, {c.trust.counts.failed} failed</span> : null}
                        </span>,
                      ),
                    )}
                  </Row>
                  {(["reachable", "tools", "active", "capability", "custody", "reputation"] as const).map((key) => (
                    <Row key={key} k={cols[0]!.trust.proofs.find((n) => n.key === key)?.label ?? key}>
                      {cols.map((c) => {
                        const n = c.trust.proofs.find((x) => x.key === key)!;
                        return (
                          <span key={c.l.tokenId} className="x-cmpt__node" data-state={n.state}>
                            <ProofGlyph state={n.state} />
                            <span>{n.headline}</span>
                          </span>
                        );
                      })}
                    </Row>
                  ))}
                  <Row k="Speaks" hint="the ways its own card says it can be called">
                    {cols.map((c) => (
                      <span key={c.l.tokenId} className="x-cmpt__tags">
                        {c.l.protocols.length ? c.l.protocols.slice(0, 4).map((p) => <span key={p} className="k-tag">{p}</span>) : <span className="x-dim">None declared</span>}
                      </span>
                    ))}
                  </Row>
                  <Row k="Identity">
                    {cols.map((c) => (
                      <span key={c.l.tokenId} className="k-num x-dim">
                        ERC-8004 #{c.l.tokenId}
                      </span>
                    ))}
                  </Row>
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </AppShell>
  );
}
