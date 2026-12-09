import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatUnits } from "viem";
import { ArrowRight, Check, Clock, X } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import Agent from "@/components/characters/Agent";
import AnswerView from "@/components/k/AnswerView";
import Ago from "@/components/x/Ago";
import { live } from "@/lib/data/live";
import { escrowQuoteMap } from "@/lib/data/probes";
import { withTimeout } from "@/lib/cache";
import { jobRow, providers, readJob } from "@/lib/escrow/jobs";
import { listingFor } from "@/lib/market/listing";
import { strangerHires } from "@/lib/market/stranger-hires";
import { CATEGORY_LABEL } from "@/lib/config";

export const revalidate = 60;
export const maxDuration = 30;

// Built on a hire's first visit and kept for a minute: a job changes state a few times in its life.
export function generateStaticParams(): { jobId: string }[] {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ jobId: string }> }): Promise<Metadata> {
  const { jobId } = await params;
  return {
    title: `Hire #${jobId} | MANDATE`,
    description: `Escrowed job ${jobId} on BNB Chain's ERC-8183 contract: who was hired, what it delivered, and where the money went, read from the chain.`,
  };
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const tx = (h: string) => `https://bscscan.com/tx/${h}`;
const ZERO = /^0x0{40}$/i;
const readable = (s: string | null): unknown => {
  if (!s) return null;
  try {
    return JSON.parse(s) as unknown;
  } catch {
    return s;
  }
};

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

type Step = { t: string; d: string; state: "done" | "now" | "wait" | "failed"; tx?: string | null };

/**
 * One hire, from any marketplace: an escrowed job on BNB Chain's ERC-8183
 * contract, read from the chain as the page renders, with our own record of
 * it where it was placed here. Who was hired, for how much, what it
 * delivered and whether that matches what it committed on chain, and where
 * the money went. A buyer can share it; anyone can check it.
 */
export default async function HirePage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  if (!/^\d{1,12}$/.test(jobId)) notFound();
  await live();
  const [chain, row] = await Promise.all([
    withTimeout(readJob(BigInt(jobId)).catch(() => null), 8_000),
    withTimeout(jobRow(jobId).catch(() => null), 6_000),
  ]);

  if (!chain) {
    // A read that failed is not a finding about the job.
    return (
      <AppShell>
        <section className="k-section">
          <div className="k-wrap hj-head">
            <h1 className="k-display">Hire #{jobId}</h1>
            <p className="k-lede">BNB Chain&apos;s escrow would not answer just now, so this hire cannot be shown. That is our read failing, not a fact about the job. Try again in a minute.</p>
          </div>
        </section>
      </AppShell>
    );
  }
  if (ZERO.test(chain.client)) notFound();

  const tokenId = agentOf(jobId, chain.provider, row);
  // The September tests we filed: opened by us, from our own wallet, on agents we do not run.
  const filed = strangerHires().find((h) => h.jobId === jobId) ?? null;
  const l = tokenId ? listingFor(tokenId) : null;
  const name = l?.name ?? (tokenId ? `Agent #${tokenId}` : `the agent at ${short(chain.provider)}`);
  const budget = Number(formatUnits(chain.budget, 18));
  const status = chain.status;
  const delivered = status === "SUBMITTED" || status === "COMPLETED";
  const expired = Number(chain.expiredAt) * 1000 < Date.now();
  const refunded = status === "EXPIRED" || status === "REJECTED";
  const answer = row ? (row.outside ? readable(row.sellerAnswer) : readable(row.deliverable)) : null;
  const committed = /^0x0{64}$/.test(chain.deliverable) ? null : chain.deliverable;
  const verified = row ? (row.outside ? row.sellerVerified : row.deliverableHash && committed ? row.deliverableHash.toLowerCase() === committed.toLowerCase() : null) : null;

  const steps: Step[] = [
    { t: "Paid into escrow", d: `${budget} $U held by BNB Chain's ERC-8183 contract, not by the agent and not by us.`, state: "done", tx: row?.fundedTx },
    {
      t: delivered ? "Delivered on chain" : refunded ? "Not delivered" : expired ? "Missed its deadline" : "Working on it",
      d: delivered
        ? `It submitted its work${Number(chain.submittedAt) ? ` on ${new Date(Number(chain.submittedAt) * 1000).toUTCString().slice(5, 22)} UTC` : ""}, with a hash of the answer.`
        : refunded || expired
          ? "It did not submit before its deadline."
          : `It has until ${new Date(Number(chain.expiredAt) * 1000).toUTCString().slice(5, 22)} UTC to submit.`,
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
              ? "Its answer is not held here, so only the hash it committed can be read."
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
            <Agent job={l?.category ?? null} seed={tokenId ?? chain.provider} size={120} state={delivered ? "delivered" : refunded || expired ? "dozing" : "working"} slot="hire" />
          </span>
          <div className="hj-copy">
            <p className="k-src">
              Escrowed job on BNB Chain{l?.category ? `, ${CATEGORY_LABEL[l.category]}` : ""}
            </p>
            <h1 className="k-display hj-h">Hire #{jobId}</h1>
            <p className="k-lede">
              {tokenId ? <Link href={`/agents/${tokenId}`}>{name}</Link> : name}, for ${budget.toFixed(budget < 1 ? 2 : 0)} in $U.{" "}
              {status === "COMPLETED" ? "Delivered and paid." : refunded ? "Not delivered; refunded." : delivered ? "Delivered; payment waits out the dispute window." : expired ? "Past its deadline without delivery." : "Funded; waiting for the work."}
            </p>
            {row?.createdAt ? (
              <p className="k-small">
                Opened here <Ago iso={row.createdAt} />.
              </p>
            ) : filed ? (
              <p className="k-small">Opened by us on {new Date(filed.at).toUTCString().slice(5, 16)}, from one of our own wallets, to test an agent we do not run. It is not counted as a customer&apos;s hire.</p>
            ) : (
              <p className="k-small">Opened on another marketplace or directly on the contract; read from the chain.</p>
            )}
          </div>
        </div>
      </section>

      <section className="k-section k-section--tight hj-body">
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
                    {short(s.tx)} on BscScan
                  </a>
                ) : null}
              </li>
            ))}
          </ol>

          <div className="hj-side">
            {answer ? (
              <AnswerView answer={answer} title={verified ? "What it delivered. It matches the hash it committed on chain." : "What it delivered"} />
            ) : (
              <div className="k-panel hj-empty">
                <p className="k-body">{delivered ? "Its answer was delivered to the buyer and is not held here. The hash it committed on chain is below." : "Nothing has been delivered yet."}</p>
              </div>
            )}
            <dl className="hj-facts">
              <div>
                <dt>Buyer</dt>
                <dd className="k-mono">
                  <a className="k-link" href={`https://bscscan.com/address/${chain.client}`} target="_blank" rel="noreferrer">
                    {short(chain.client)}
                  </a>
                </dd>
              </div>
              <div>
                <dt>Agent&apos;s wallet</dt>
                <dd className="k-mono">
                  <a className="k-link" href={`https://bscscan.com/address/${chain.provider}`} target="_blank" rel="noreferrer">
                    {short(chain.provider)}
                  </a>
                </dd>
              </div>
              <div>
                <dt>Budget</dt>
                <dd className="k-num">{budget} $U</dd>
              </div>
              <div>
                <dt>Deadline</dt>
                <dd>{new Date(Number(chain.expiredAt) * 1000).toUTCString().slice(5, 22)} UTC</dd>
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
                Hire {l.name} again <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
