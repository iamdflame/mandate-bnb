import "@/styles/account.css";
import Link from "next/link";
import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { formatUnits } from "viem";
import { ArrowRight, Check, Clock, X } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import Agent from "@/components/characters/Agent";
import AnswerView from "@/components/k/AnswerView";
import Ago from "@/components/x/Ago";
import { FOUNDERS } from "@/components/builders/house";
import { live } from "@/lib/data/live";
import { findAgent } from "@/lib/data/agents";
import { escrowQuoteMap } from "@/lib/data/probes";
import { withTimeout } from "@/lib/cache";
import { jobRow, providers, readJob, type OnChainJob } from "@/lib/escrow/jobs";
import { listingFor } from "@/lib/market/listing";
import { strangerHires } from "@/lib/market/stranger-hires";
import { CATEGORY_LABEL, type Category } from "@/lib/config";
import { hireTitle, hireTitleParts, jobSubject } from "@/lib/view/hire";
import { shortHex, whenUtc } from "@/lib/view/format";

export const revalidate = 60;
export const maxDuration = 30;

// Built on a hire's first visit and kept for a minute: a job changes state a few times in its life.
export function generateStaticParams(): { jobId: string }[] {
  return [];
}

/** The job as the chain and our record have it, read once per request for the page and its title alike. */
const readHire = cache(async (jobId: string) => {
  await live();
  const [chain, read] = await Promise.all([
    withTimeout(readJob(BigInt(jobId)).catch(() => null), 8_000),
    // Wrapped, so "no record of it" and "our record did not answer" stay two things.
    withTimeout(jobRow(jobId).then((r) => ({ row: r })).catch(() => null), 8_000),
  ]);
  return { chain, row: read?.row ?? null, rowUnread: read === null };
});

type Row = Awaited<ReturnType<typeof jobRow>>;

const tx = (h: string) => `https://bscscan.com/tx/${h}`;
const ZERO = /^0x0{40}$/i;
/** Our deliverable wraps the answer with the job and the agent ({job, agent, subject, answer, deliveredAt}): the answer is what was asked for. */
const answerOf = (d: unknown): unknown => (d && typeof d === "object" && !Array.isArray(d) && "answer" in (d as object) ? (d as { answer: unknown }).answer : d);

const readable = (s: string | null): unknown => {
  if (!s) return null;
  try {
    return JSON.parse(s) as unknown;
  } catch {
    return s;
  }
};
/** A title's words with each shortened address set in mono, as addresses are everywhere on the site. */
const mono = (s: string) => s.split(/(0x[0-9a-fA-F]{4}…[0-9a-fA-F]{4})/).map((p, i) => (i % 2 ? <span key={i} className="k-mono">{p}</span> : p));
/** A chain time in seconds, as the rest of the site writes a time. */
const at = (seconds: bigint | number) => whenUtc(new Date(Number(seconds) * 1000).toISOString());

/** The agent behind a job: our record of it, the hires we filed, or the provider's wallet as the census knows it. */
function agentOf(jobId: string, provider: string, row: { tokenId: string } | null): string | null {
  if (row?.tokenId) return row.tokenId;
  const filed = strangerHires().find((h) => h.jobId === jobId);
  if (filed) return filed.tokenId;
  const house = providers().get(provider.toLowerCase());
  if (house) return house.tokenId;
  const quoted = Object.entries(escrowQuoteMap()).find(([, q]) => q.provider?.toLowerCase() === provider.toLowerCase());
  return quoted ? quoted[0] : null;
}

/**
 * Who did the job and what it was about, from our record, the chain and the
 * census. Ours go by their short names (Range-1); an agent with no name we
 * can read is said to be one, by the wallet it is paid at, never "Agent #"
 * with nothing after it (13 Dec).
 */
function whoAndWhat(jobId: string, chain: OnChainJob, row: Row) {
  const tokenId = agentOf(jobId, chain.provider, row);
  const ours = tokenId ? FOUNDERS.find((f) => f.id === tokenId) : undefined;
  const l = tokenId ? listingFor(tokenId) : null;
  const indexed = tokenId && !l ? findAgent(tokenId) : null;
  const name = ours?.name ?? l?.name ?? indexed?.name?.trim() ?? null;
  const job = (ours?.job ?? l?.category ?? indexed?.category ?? null) as Category | null;
  const subject = jobSubject({ subject: row?.subject ?? null, inputs: row?.inputs ?? null, description: chain.description ?? "", slug: row?.slug ?? "" });
  const budget = Number(formatUnits(chain.budget, 18));
  const delivered = chain.status === "SUBMITTED" || chain.status === "COMPLETED";
  return { tokenId, l, name, job, title: { name, provider: chain.provider, job, subject, usd: Number.isFinite(budget) ? budget : null, delivered }, budget, delivered };
}

export async function generateMetadata({ params }: { params: Promise<{ jobId: string }> }): Promise<Metadata> {
  const { jobId } = await params;
  const description = `Escrowed job ${jobId} on BNB Chain's ERC-8183 contract: who was hired, what it delivered, and where the money went, read from the chain.`;
  if (!/^\d{1,12}$/.test(jobId)) return { title: `Escrowed job #${jobId} | MANDATE`, description };
  const { chain, row } = await readHire(jobId);
  if (!chain || ZERO.test(chain.client)) return { title: `Escrowed job #${jobId} | MANDATE`, description };
  return { title: `${hireTitle(whoAndWhat(jobId, chain, row).title)} | MANDATE`, description };
}

type Step = { t: string; d: string; state: "done" | "now" | "wait" | "failed"; tx?: string | null };

/**
 * One hire, from any marketplace: an escrowed job on BNB Chain's ERC-8183
 * contract, read from the chain as the page renders, with our own record of
 * it where it was placed here. Who was hired, for how much, what it
 * delivered and whether that matches what it committed on chain, and where
 * the money went. A buyer can share it; anyone can check it.
 *
 * Its title says what happened ("Range-1 checked the PancakeSwap positions of
 * 0xbFAA…7F0A, for $0.01"), with the job's number under it: it was "Hire
 * #57275" (13 Dec), which said nothing about what was bought.
 */
export default async function HirePage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  if (!/^\d{1,12}$/.test(jobId)) notFound();
  const { chain, row, rowUnread } = await readHire(jobId);

  if (!chain) {
    // A read that failed is not a finding about the job.
    return (
      <AppShell>
        <section className="k-section k-section--tight hj">
          <div className="k-wrap hj-head">
            <div className="hj-copy">
              <h1 className="k-display hj-h">Escrowed job #{jobId}</h1>
              <p className="k-lede">BNB Chain&apos;s escrow would not answer just now, so this hire cannot be shown. That is our read failing, not a fact about the job. Try again in a minute.</p>
            </div>
          </div>
        </section>
      </AppShell>
    );
  }
  if (ZERO.test(chain.client)) notFound();

  const { tokenId, l, name, job, title, budget, delivered } = whoAndWhat(jobId, chain, row);
  const head = hireTitleParts(title);
  // The September tests we filed: opened by us, from our own wallet, on agents we do not run.
  const filed = strangerHires().find((h) => h.jobId === jobId) ?? null;
  const status = chain.status;
  const expired = Number(chain.expiredAt) * 1000 < Date.now();
  const refunded = status === "EXPIRED" || status === "REJECTED";
  const answer = row ? (row.outside ? readable(row.sellerAnswer) : answerOf(readable(row.deliverable))) : null;
  const committed = /^0x0{64}$/.test(chain.deliverable) ? null : chain.deliverable;
  const verified = row ? (row.outside ? row.sellerVerified : row.deliverableHash && committed ? row.deliverableHash.toLowerCase() === committed.toLowerCase() : null) : null;

  const steps: Step[] = [
    { t: "Paid into escrow", d: `${budget} $U held by BNB Chain's ERC-8183 contract, not by the agent and not by us.`, state: "done", tx: row?.fundedTx },
    {
      t: delivered ? "Delivered on chain" : refunded ? "Not delivered" : expired ? "Missed its deadline" : "Working on it",
      d: delivered
        ? `It submitted its work${Number(chain.submittedAt) ? ` on ${at(chain.submittedAt)}` : ""}, with a hash of the answer.`
        : refunded || expired
          ? "It did not submit before its deadline."
          : `It has until ${at(chain.expiredAt)} to submit.`,
      state: delivered ? "done" : refunded || expired ? "failed" : "now",
      tx: row?.submitTx,
    },
    {
      t: "Answer checked against the chain",
      d:
        verified === true
          ? "The answer shown here hashes to what it committed on chain."
          : verified === false
            ? "The answer shown here does not hash to what it committed on chain."
            : delivered
              ? rowUnread
                ? "Our record of its answer could not be read just now, so only the hash it committed is shown. Reload in a minute."
                : "Its answer is not held here, so only the hash it committed can be read."
              : refunded || expired
                ? "Nothing was delivered, so there was nothing to check."
                : "Checked once it delivers.",
      state: verified === true ? "done" : verified === false ? "failed" : delivered ? "now" : "wait",
    },
    {
      t: status === "COMPLETED" ? "Paid to the agent" : refunded ? "Refunded to the buyer" : "Paid out after the dispute window",
      d:
        status === "COMPLETED"
          ? "The dispute window passed and the escrow paid the agent."
          : refunded
            ? "The escrow sent the budget back to the buyer."
            : delivered
              ? "The buyer has seven days to dispute; then the escrow pays the agent."
              : expired
                ? "Past its deadline: the buyer can take the budget back."
                : "Once it delivers and the dispute window passes.",
      state: status === "COMPLETED" || refunded ? "done" : "wait",
      tx: row?.settleTx,
    },
  ];

  return (
    <AppShell>
      <section className="k-section k-section--tight hj">
        <div className="k-wrap hj-head">
          <span className="hj-art" aria-hidden="true">
            <Agent job={job} seed={tokenId ?? chain.provider} house={Boolean(tokenId && FOUNDERS.some((f) => f.id === tokenId))} size={112} state={delivered ? "delivered" : refunded || expired ? "dozing" : "working"} slot="hire" />
          </span>
          <div className="hj-copy">
            <h1 className="hj-h">
              {tokenId && head.named ? <Link href={`/agents/${tokenId}`}>{head.who}</Link> : mono(head.who)}
              {mono(head.rest)}
            </h1>
            <p className="hj-job k-num">
              Escrowed job #{jobId} on BNB Chain{job ? `, ${CATEGORY_LABEL[job].toLowerCase()}` : ""}
            </p>
            <p className="k-lede hj-lede">
              {status === "COMPLETED" ? "Delivered and paid." : refunded ? "Not delivered; refunded." : delivered ? "Delivered; payment waits out the dispute window." : expired ? "Past its deadline without delivery." : "Funded; waiting for the work."}{" "}
              {row?.createdAt ? (
                <span className="hj-when">
                  Opened here <Ago iso={row.createdAt} />.
                </span>
              ) : null}
            </p>
            {row?.createdAt ? null : rowUnread ? (
              <p className="k-small">Our record of this job could not be read just now, so where it was opened is not shown. That is our read failing, not a fact about the job.</p>
            ) : filed ? (
              <p className="k-small">Opened by us on {whenUtc(filed.at)}, from one of our own wallets, to test an agent we do not run. It is not counted as a customer&apos;s hire.</p>
            ) : (
              <p className="k-small">Opened on another marketplace or directly on the contract; read from the chain.</p>
            )}
          </div>
        </div>
      </section>

      <section className="k-section k-section--tight hj-body">
        {/* The answer is what was paid for: it leads, and the escrow's record follows (14 Dec). */}
        {answer ? (
          <div className="k-wrap hj-answer">
            <AnswerView answer={answer} title={verified ? "What it delivered. It matches the hash it committed on chain." : "What it delivered"} />
          </div>
        ) : null}
        <div className="k-wrap hj-grid">
          <ol className="hj-steps" aria-label="What happened">
            {steps.map((s) => (
              <li key={s.t} data-st={s.state}>
                <span className="hj-steps__mark" aria-hidden="true">
                  {s.state === "done" ? <Check size={14} strokeWidth={3} /> : s.state === "failed" ? <X size={14} strokeWidth={3} /> : <Clock size={14} strokeWidth={2.5} />}
                </span>
                <span className="hj-steps__t">{s.t}</span>
                <span className="hj-steps__d">{s.d}</span>
                {s.tx ? (
                  <a className="hj-steps__tx k-mono" href={tx(s.tx)} target="_blank" rel="noreferrer">
                    {shortHex(s.tx)} on BscScan
                  </a>
                ) : null}
              </li>
            ))}
          </ol>

          <div className="hj-side">
            {answer ? null : (
              <div className="k-panel hj-empty">
                <p className="k-body">
                  {!delivered
                    ? "Nothing has been delivered yet."
                    : rowUnread
                      ? "Our record of its answer could not be read just now. Reload in a minute; the hash it committed on chain is below."
                      : "Its answer was delivered to the buyer and is not held here. The hash it committed on chain is below."}
                </p>
              </div>
            )}
            <dl className="hj-facts">
              <div>
                <dt>Buyer</dt>
                <dd className="k-mono">
                  <a className="k-link" href={`https://bscscan.com/address/${chain.client}`} target="_blank" rel="noreferrer">
                    {shortHex(chain.client)}
                  </a>
                </dd>
              </div>
              <div>
                <dt>Agent&apos;s wallet</dt>
                <dd className="k-mono">
                  <a className="k-link" href={`https://bscscan.com/address/${chain.provider}`} target="_blank" rel="noreferrer">
                    {shortHex(chain.provider)}
                  </a>
                </dd>
              </div>
              <div>
                <dt>Budget</dt>
                <dd className="k-num">{budget} $U</dd>
              </div>
              <div>
                <dt>Refundable from, if not delivered</dt>
                <dd>{at(chain.expiredAt)}</dd>
              </div>
              {committed ? (
                <div>
                  <dt>Answer hash on chain</dt>
                  <dd className="k-mono hj-hash">{committed}</dd>
                </div>
              ) : null}
              {chain.description ? (
                <div>
                  <dt>The task, as the job states it</dt>
                  <dd>{chain.description.slice(0, 400)}</dd>
                </div>
              ) : null}
            </dl>
            {tokenId && l ? (
              <Link className="k-btn k-btn--primary" href={`/agents/${tokenId}#call`}>
                Hire {name ?? l.name} again <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
