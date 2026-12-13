"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Address } from "viem";
import { Check, Clock } from "lucide-react";
import { claimEscrowRefund } from "@/lib/escrow/refund";
import { agentLabel, amountText, ownHires, rateTargets } from "@/lib/view/desk";
import { shortHex, whenUtc } from "@/lib/view/format";
import { isHouse } from "@/components/builders/house";
import { useDeskWallet } from "@/components/account/DeskWallet";
import RateAgent from "./RateAgent";
import Agent from "@/components/characters/Agent";
import None, { Reading } from "@/components/account/None";

interface Hire {
  kind: "paid-call" | "market-job" | "escrow-job";
  agentId: string;
  agentName: string | null;
  category: string | null;
  tx: string | null;
  jobId: string | null;
  amount: string | null;
  asset: string | null;
  completed: boolean;
  onChain: boolean;
  at: string | null;
  sponsored: boolean;
}
interface Rating {
  agentId: string;
  score: number;
  tx: string;
  hireTx: string | null;
}
interface Owned {
  agentId: string;
  name: string | null;
  rungName: string;
  registeredTx: string | null;
}
interface Job {
  status: string;
  expiredAt: number;
  deliverableUrl: string | null;
}

const JOB_WORD: Record<string, string> = { rebalancing: "Rebalancing", "grid-trading": "Grid trading", "yield-optimisation": "Yield", "health-factor": "Health factor" };
/** An escrowed job's state on the kernel, as a buyer would say it. */
const ESCROW_WORD: Record<string, string> = { OPEN: "open", FUNDED: "waiting for delivery", SUBMITTED: "delivered", COMPLETED: "completed", REJECTED: "rejected", EXPIRED: "expired" };

/**
 * The connected wallet's own record: every hire it paid, each escrowed job
 * and what became of it, the ratings it wrote, and the agents it registered.
 * Read from the same tracking API BNB reads, so what a buyer sees here is
 * exactly what counts. Jobs with capital are proven by the market contract
 * rather than a transaction, and are listed, with their record, under Your
 * jobs with capital: here they are counted and pointed to.
 */
export default function YourHires({ ours }: { ours: ReadonlySet<string> }) {
  const { address } = useDeskWallet();
  const [record, setRecord] = useState<{ hires: Hire[]; ratings: Rating[] } | { failed: string | null } | null>(null);
  const [owned, setOwned] = useState<Owned[]>([]);
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const [refunding, setRefunding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = useCallback(async () => {
    if (!address) return;
    const [h, o] = await Promise.all([
      fetch(`/api/v1/wallets/${address}/hires`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => null),
      fetch(`/api/v1/owners/${address}/agents`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => null),
    ]);
    setOwned((o?.data?.agents ?? []) as Owned[]);
    // A record that could not be read, or was read in part (the API answers 503), is said as such: never "no hires".
    if (!h?.ok) {
      setRecord({ failed: typeof h?.error === "string" ? h.error : null });
      return;
    }
    const list = ownHires((h.data?.hires ?? []) as Hire[]);
    setRecord({ hires: list, ratings: (h.data?.ratings ?? []) as Rating[] });
    const escrow = list.filter((x) => x.kind === "escrow-job" && x.jobId);
    const states = await Promise.all(
      escrow.map((x) =>
        fetch(`/api/escrow/jobs/${x.jobId}`, { cache: "no-store" })
          .then((r) => r.json())
          .then((r) => [x.jobId!, r?.data as Job] as const)
          .catch(() => null),
      ),
    );
    setJobs(Object.fromEntries(states.filter((x): x is readonly [string, Job] => Boolean(x && x[1]))));
  }, [address]);

  useEffect(() => {
    void read();
  }, [read]);

  const refund = async (jobId: string) => {
    if (!address) return;
    setRefunding(jobId);
    setError(null);
    try {
      await claimEscrowRefund(address as Address, jobId);
      await read();
    } catch (e) {
      setError((e as Error).message.slice(0, 160));
    } finally {
      setRefunding(null);
    }
  };

  if (!address || record === null) return <Reading label="Reading your hires" />;
  if ("failed" in record) {
    return (
      <None
        job="rebalancing"
        seed="desk-hires"
        action={
          <button type="button" className="k-btn k-btn--sm" onClick={() => void read()}>
            Try again
          </button>
        }
      >
        <p className="ac-none__claim">Your hires could not be read just now.</p>
        <p className="k-small">{record.failed ?? "Our record did not answer."} That is our read failing, not an empty record.</p>
      </None>
    );
  }

  const rows = record.hires.filter((h) => h.kind !== "market-job");
  const capital = record.hires.filter((h) => h.kind === "market-job");
  const ask = rateTargets(rows, record.ratings.map((r) => r.hireTx));
  const proven = rows.filter((h) => h.tx).length;
  const now = Math.floor(Date.now() / 1000);

  return (
    <div className="ac-hires">
      {record.hires.length === 0 ? (
        <None
          job="rebalancing"
          seed="desk-hires"
          action={
            <Link className="k-btn k-btn--sm" href="/agents">
              Find an agent
            </Link>
          }
        >
          No hires from this wallet yet.
        </None>
      ) : (
        <>
          <p className="k-small ac-hires__sum">
            <span className="k-num">{record.hires.length}</span> {record.hires.length === 1 ? "hire" : "hires"} from this wallet.
            {rows.length
              ? proven === rows.length
                ? " Each one listed links the transaction that proves it."
                : ` ${proven} of the ${rows.length} listed link the transaction that proves them; the others are marked.`
              : ""}
          </p>
          {rows.length ? (
            <ul className="ac-list">
              {rows.map((h, i) => {
                const job = h.jobId ? jobs[h.jobId] : undefined;
                const lapsed = job && job.status === "FUNDED" && now > job.expiredAt;
                const who = agentLabel(h.agentId, h.agentName, ours);
                const amount = amountText(h.amount, h.asset);
                const pose = h.completed ? "delivered" : h.kind === "escrow-job" && job?.status === "FUNDED" && !lapsed ? "working" : "dozing";
                return (
                  <li key={`${h.kind}:${h.tx ?? h.jobId ?? i}`} className="ac-row" data-job={h.category ?? undefined}>
                    <span className="ac-row__face" aria-hidden="true">
                      <Agent job={h.category} seed={h.agentId || "unnamed"} house={isHouse(h.agentId)} size={44} state={pose} slot={`hire${i}`} />
                    </span>
                    <div className="ac-row__main">
                      <p className="ac-row__t">
                        {h.agentId ? (
                          <Link className="ac-row__name" href={`/agents/${h.agentId}`}>
                            {who.name}
                          </Link>
                        ) : (
                          <span className="ac-row__name">{who.name}</span>
                        )}
                        {who.ours ? <span className="k-tag k-tag--ours">Ours</span> : null}
                        {h.category ? <span className="ac-row__job">{JOB_WORD[h.category] ?? h.category}</span> : null}
                      </p>
                      <p className="ac-row__d">
                        {/* An escrowed job opens its own page, the one a buyer can keep or share. */}
                        {h.kind === "escrow-job" && h.jobId ? (
                          <Link className="k-link" href={`/hires/${h.jobId}`}>
                            Escrowed job #{h.jobId}
                          </Link>
                        ) : (
                          <span>Paid answer</span>
                        )}
                        {amount ? (
                          <span className="ac-row__amt">
                            <span className="k-num">{amount.main}</span>
                            {amount.token ? <span className="ac-row__tok">{amount.token}</span> : null}
                          </span>
                        ) : null}
                        {h.at ? <span>{whenUtc(h.at)}</span> : null}
                      </p>
                    </div>
                    <div className="ac-row__side">
                      {h.onChain ? (
                        <span className="k-tag">
                          <Check size={12} aria-hidden="true" /> on chain
                        </span>
                      ) : (
                        <span className="k-tag k-tag--warn">
                          <Clock size={12} aria-hidden="true" /> confirming
                        </span>
                      )}
                      {job ? <span className="k-tag">{ESCROW_WORD[job.status] ?? job.status.toLowerCase()}</span> : null}
                      {h.tx ? (
                        <a className="k-link k-mono ac-row__tx" href={`https://bscscan.com/tx/${h.tx}`} target="_blank" rel="noreferrer" title={h.tx}>
                          {shortHex(h.tx, 8, 4)}
                        </a>
                      ) : (
                        <span className="k-small ac-row__tx">no transaction recorded</span>
                      )}
                      {job?.deliverableUrl ? (
                        <a className="k-link ac-row__tx" href={job.deliverableUrl} target="_blank" rel="noreferrer">
                          delivery
                        </a>
                      ) : null}
                    </div>
                    {lapsed ? (
                      <div className="ac-row__act">
                        <button type="button" className={`k-btn k-btn--sm k-btn--primary${refunding === h.jobId ? " k-btn--busy" : ""}`} onClick={() => refund(h.jobId!)} disabled={refunding === h.jobId}>
                          {refunding === h.jobId ? "Claiming…" : "Claim your refund"}
                        </button>
                        <span className="k-small">Nothing was delivered by the deadline, so the money is yours to take back.</span>
                      </div>
                    ) : null}
                    {h.tx && ask.has(h.tx.toLowerCase()) ? (
                      <details className="ac-row__rate">
                        <summary>Rate this hire</summary>
                        <RateAgent tokenId={h.agentId} name={who.name} category={h.category} hireTx={h.tx} />
                      </details>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {capital.length ? (
            <p className="k-small ac-hires__more">
              <a className="k-link" href="#jobs">
                {capital.length} {capital.length === 1 ? "job" : "jobs"} with capital
              </a>{" "}
              {capital.length === 1 ? "is" : "are"} listed under Your jobs with capital. The market contract holds {capital.length === 1 ? "it" : "them"}, so the proof is its record there rather than a transaction.
            </p>
          ) : null}
        </>
      )}
      {error ? <p className="k-note k-note--err">{error}</p> : null}

      {owned.length ? (
        <div className="ac-owned">
          <p className="k-label">Agents you registered</p>
          <ul className="ac-owned__list">
            {owned.map((a) => {
              const who = agentLabel(a.agentId, a.name, ours);
              return (
                <li key={a.agentId}>
                  <Link className="ac-owned__a" href={`/agents/${a.agentId}`}>
                    {who.name}
                  </Link>
                  {who.ours ? <span className="k-tag k-tag--ours">Ours</span> : null}
                  <span className="k-tag">{a.rungName}</span>
                  <Link className="k-link k-small" href={`/list?id=${a.agentId}`}>
                    What moves it up
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
