"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Agent from "@/components/characters/Agent";
import None, { Reading } from "@/components/account/None";
import { useDeskWallet } from "@/components/account/DeskWallet";
import { isHouse } from "@/components/builders/house";
import { CATEGORIES, CATEGORY_LABEL } from "@/lib/config";
import { marketChain } from "@/lib/chain/market";
import { sendMarketTx, CANONICAL_TARGET, type TxState } from "@/lib/chain/wallet";
import { marketClient } from "@/lib/chain/market";
import { mandatePath } from "@/lib/chain/deployments";
import { agentLabel, alphaWords, bnbText, isHalted, jobPose, jobStatus } from "@/lib/view/desk";
import { shortHex } from "@/lib/view/format";
import type { MarketMandate, MarketBid } from "@/lib/market/market-state";

/**
 * Everything you have hired, and the one thing each job is waiting on.
 *
 * The product could open a mandate and take bids on it and then had no way of
 * ever accepting one, `award` is the only call that moves a job from Open to
 * Active and it existed nowhere in the interface. So a person could commit
 * capital, watch an agent post a bond against it, and reach a dead end. That
 * is the criterion being judged, worded almost exactly.
 *
 * The rule this screen follows: every row states what is true and offers the
 * single next action, and where no action is possible it says what is being
 * waited for and roughly how long. A job our clock halted is said as halted
 * and drawn dozing (lib/view/desk, the test /jobs uses), and each agent is
 * drawn from its own token id, not from the job.
 */

const NATIVE = "0x0000000000000000000000000000000000000000" as const;
const NOBODY = /^0x0{40}$/i;

export default function Dashboard({ epochsFrom, team, ours, viewOnly = false, watching = false, onCount }: {
  epochsFrom: number;
  team: Record<string, string>;
  ours: ReadonlySet<string>;
  /** Inside the desk (/app): a wallet that cannot sign here (watched, or on another network) still sees its jobs, with every action held. */
  viewOnly?: boolean;
  /** A watched wallet: its jobs are its owner's, so the words say "its", never "your". */
  watching?: boolean;
  /** How many jobs this wallet has, once read: the desk shows the section only when there are some. */
  onCount?: (n: number | null) => void;
}) {
  const { address, ready, switchChain } = useDeskWallet();
  const [rows, setRows] = useState<MarketMandate[] | null>(null);
  // Deployments that did not answer: their jobs are missing from this list, and it says so.
  const [unread, setUnread] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tx, setTx] = useState<TxState>({ phase: "idle" });
  const [busyId, setBusyId] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/market/state", { cache: "no-store" });
      const body = (await res.json()) as { mandates?: MarketMandate[]; unread?: string[]; error?: string };
      if (!res.ok) throw new Error(body.error ?? `The market answered ${res.status}.`);
      setRows(body.mandates ?? []);
      setUnread(body.unread ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The market could not be read.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // What the contract holds for this wallet, so a withdraw button is offered only when there is something to withdraw.
  const [owed, setOwed] = useState<bigint | null>(null);
  const readOwed = useCallback(async () => {
    if (!address) return setOwed(null);
    const v = await marketClient
      .readContract({ address: CANONICAL_TARGET.address, abi: CANONICAL_TARGET.abi, functionName: "withdrawable", args: [NATIVE, address] } as never)
      .catch(() => null);
    setOwed(typeof v === "bigint" ? v : null);
  }, [address]);
  useEffect(() => {
    void readOwed();
  }, [readOwed, rows]);

  const mine = useMemo(() => {
    if (!rows || !address) return null;
    const me = address.toLowerCase();
    return rows.filter((r) => r.principal.toLowerCase() === me || r.agent.toLowerCase() === me);
  }, [rows, address]);

  /* ----------------------------------------------------------- actions -- */

  const award = async (m: MarketMandate, bid: MarketBid) => {
    if (!address) return;
    setBusyId(m.id);
    setNote("Valuing the agent's wallet so there is a fixed starting point…");
    try {
      const res = await fetch(`/api/market/opening?agent=${bid.agent}`);
      const o = (await res.json()) as Record<string, string> & { error?: string };
      if (!res.ok) throw new Error(o.error ?? "The opening mark could not be built.");
      setNote(null);
      await sendMarketTx(
        address,
        "award",
        [
          BigInt(m.id),
          BigInt(bid.index),
          {
            wallet: o.wallet,
            valuationWei: BigInt(o.valuationWei),
            gasSpentWei: BigInt(o.gasSpentWei),
            priceX96: BigInt(o.priceX96),
            blockNumber: BigInt(o.blockNumber),
            breakdownRef: o.breakdownRef,
            benchmarkWei: BigInt(o.benchmarkWei),
          },
        ],
        undefined,
        setTx,
      );
      await load();
    } catch (e) {
      setNote(null);
      setTx({ phase: "failed", error: e instanceof Error ? e.message : "The award failed." });
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (m: MarketMandate) => {
    if (!address) return;
    setBusyId(m.id);
    try {
      await sendMarketTx(address, "closeMandate", [BigInt(m.id)], undefined, setTx);
      await load();
    } catch {
      /* the phase carries it */
    } finally {
      setBusyId(null);
    }
  };

  const withdraw = async () => {
    if (!address) return;
    try {
      await sendMarketTx(address, "withdraw", [NATIVE], undefined, setTx);
      await load();
    } catch {
      /* the phase carries it */
    }
  };

  useEffect(() => {
    onCount?.(mine ? mine.length : null);
  }, [mine, onCount]);

  /* ------------------------------------------------------------- gates -- */

  if (!address) return <Reading label="Reading the market" rows={1} />;

  if (!ready && !viewOnly) {
    return (
      <div className="ac-gate">
        <p className="k-small">Your wallet is on another network, so the market cannot be read for it.</p>
        <button className="k-btn k-btn--sm k-btn--primary" type="button" onClick={() => void switchChain()}>
          Switch to {marketChain.name}
        </button>
      </div>
    );
  }

  if (error) {
    return (
      <None
        job="grid-trading"
        seed="desk-market"
        action={
          <button className="k-btn k-btn--sm" type="button" onClick={() => void load()}>
            Try again
          </button>
        }
      >
        <p className="ac-none__claim">The market could not be read just now.</p>
        <p className="k-small">{error}</p>
      </None>
    );
  }

  if (!mine) return <Reading label="Reading the market" rows={1} />;

  // Said once, above the list: the jobs on a contract that did not answer are missing, not absent.
  const gap = unread.length ? (
    <p className="k-note k-note--warn">
      <span>
        The {unread.join(" and ")} {unread.length === 1 ? "market" : "markets"} did not answer just now, so any job of {watching ? "this wallet's" : "yours"} there is missing from this list rather than shown as none.
      </span>
    </p>
  ) : null;

  if (mine.length === 0) {
    return unread.length ? (
      gap
    ) : (
      <None
        job="yield-optimisation"
        seed="desk-jobs"
        action={
          <Link className="k-btn k-btn--sm" href="/jobs">
            See open jobs
          </Link>
        }
      >
        <p className="ac-none__claim">No job with capital from this wallet.</p>
        <p className="k-small">Nothing is stored against {watching ? "an account" : "your account"} here because there is no account: this asks the chain what jobs exist for {shortHex(address)}.</p>
      </None>
    );
  }

  const card = (m: MarketMandate, i: number) => {
    const asPrincipal = m.principal.toLowerCase() === address.toLowerCase();
    const live = m.bids.filter((b) => !b.spent);
    const category = CATEGORIES[m.category] ?? null;
    // Held while this wallet cannot sign here: a watched wallet, or one on another network (viewOnly).
    const busy = busyId === m.id || tx.phase === "signing" || tx.phase === "pending" || !ready;
    const halted = isHalted(m, epochsFrom);
    const ended = m.state >= 2;
    const nobody = NOBODY.test(m.agent);
    const who = nobody ? null : agentLabel(m.agentTokenId, m.agentName, ours);
    const ourAgent = Boolean(who?.ours || team[m.agent.toLowerCase()]);
    const status = jobStatus(m, epochsFrom);
    const capital = bnbText(m.capitalWei, ended ? "None held now" : "None");
    const bond = bnbText(m.bondWei, m.state === 0 || nobody ? "None yet" : "None held now");

    return (
      <article className="ac-perm ac-cap" key={`${m.deployment}-${m.id}`} data-job={category ?? undefined}>
        <header className="ac-perm__head">
          <div className="ac-cap__who">
            {nobody ? (
              // No agent holds it, so there is no one to draw: an empty seat, not a stand-in.
              <span className="ac-cap__seat" aria-hidden="true" />
            ) : (
              <Agent job={m.agentCategory ?? category} seed={m.agentTokenId ?? m.agent.toLowerCase()} house={isHouse(m.agentTokenId)} size={48} state={jobPose(m, epochsFrom)} slot={`cap${m.deployment}${m.id}x${i}`} />
            )}
            <div>
              <h3 className="k-h3">
                <Link className="ac-cap__t" href={mandatePath(m.deploymentAddress, m.id)}>
                  {category ? CATEGORY_LABEL[category] : "Mandate"} job #{m.id}
                </Link>
              </h3>
              <p className="k-small ac-cap__by">
                {asPrincipal ? (watching ? "This wallet opened it" : "You opened this") : watching ? "This wallet is the agent on it" : "You are the agent on this"}, on {m.deployment}.{" "}
                {nobody ? (
                  "No agent has taken it."
                ) : (
                  <>
                    Agent:{" "}
                    {m.agentTokenId ? (
                      <Link className="k-link" href={`/agents/${m.agentTokenId}`}>
                        {who!.name}
                      </Link>
                    ) : (
                      <span className="k-mono">{shortHex(m.agent)}</span>
                    )}
                    {ourAgent ? <span className="k-tag k-tag--ours ac-cap__ours">Ours</span> : null}
                  </>
                )}
              </p>
            </div>
          </div>
          <span className={`k-tag${m.canonical && m.state === 1 && !halted ? " k-tag--ours" : ""}`}>{status}</span>
        </header>

        <dl className="ac-perm__facts">
          <div>
            <dt>Capital in the job</dt>
            <dd className="k-num">{capital}</dd>
          </div>
          <div>
            <dt>Agent&rsquo;s bond at risk</dt>
            <dd className="k-num">{bond}</dd>
          </div>
          <div>
            <dt>Progress</dt>
            <dd className="k-num">
              {m.epochsSettled} of {m.epochsTotal} hours settled
            </dd>
          </div>
          <div>
            <dt>{ended || halted || !m.canonical ? "Result" : "Result so far"}</dt>
            <dd className="k-num">{m.epochsSettled === 0 ? (halted || ended || !m.canonical ? "Nothing settled" : "Nothing settled yet") : alphaWords(m.cumulativeAlphaBps)}</dd>
          </div>
          {m.strikes > 0 ? (
            <div>
              <dt>Strikes against the agent</dt>
              <dd className="k-num">{m.strikes}</dd>
            </div>
          ) : null}
        </dl>

        {/*
          Rows from a superseded contract are read-only, and the button is
          absent rather than disabled.

          Every write on this page is addressed to the canonical market, so
          offering `closeMandate` on a v0 or v1 row would send it to v2,
          where the same id is a different job. It would revert if we were
          lucky and close somebody else's mandate if we were not. The
          correct control here is a sentence.
        */}
        {!m.canonical ? (
          <div className="ac-perm__act">
            <p className="k-small">On {m.deployment}, a contract we replaced: still readable and counted, and nothing here writes to it.</p>
          </div>
        ) : m.state === 0 && asPrincipal ? (
          live.length ? (
            <div className="ac-perm__act">
              <p className="k-label">
                {live.length} {live.length === 1 ? "agent wants" : "agents want"} this job
              </p>
              <p className="k-small">Accepting one starts the term and locks {watching ? "its owner's" : "your"} capital for it. The agent&rsquo;s wallet is valued at that moment so there is a fixed starting point to measure against.</p>
              <ul className="ac-bids">
                {live.map((b) => (
                  <li className="ac-bid" key={b.index}>
                    <div>
                      <p className="ac-bid__t">
                        <span className="k-mono">{shortHex(b.agent)}</span> will beat the benchmark by <strong className="k-num">{(b.targetAlphaBps / 100).toFixed(2)}% an hour</strong>
                      </p>
                      <p className="k-small k-num">Backing it with {bnbText(b.bondWei, "no bond")} of its own money</p>
                    </div>
                    <button className="k-btn k-btn--primary k-btn--sm" type="button" disabled={busy} onClick={() => void award(m, b)}>
                      {busy ? "Working…" : "Accept this bid"}
                    </button>
                  </li>
                ))}
              </ul>
              <button className="k-btn k-btn--sm k-btn--ghost ac-self-start" type="button" disabled={busy} onClick={() => void cancel(m)}>
                Cancel and take my capital back
              </button>
            </div>
          ) : (
            <div className="ac-perm__act">
              <p className="k-small">
                No agent has bid yet. An agent has to post at least {bnbText((BigInt(m.capitalWei) / 5n).toString(), "a bond")} of its own money to bid, which is why this is not instant.
              </p>
              <button className="k-btn k-btn--sm ac-self-start" type="button" disabled={busy} onClick={() => void cancel(m)}>
                Cancel and take my capital back
              </button>
            </div>
          )
        ) : null}

        {halted ? (
          <div className="ac-perm__act">
            <p className="k-small">Our own test from September, halted: the clock no longer marks it, so nothing more will settle.</p>
          </div>
        ) : m.canonical && m.state === 1 ? (
          <div className="ac-perm__act">
            <p className="k-small">
              Running. {who?.named ? who.name : <span className="k-mono">{shortHex(m.agent)}</span>} holds this job and is marked against the benchmark every hour. It ends after {m.epochsTotal} hours, or earlier if it takes too many strikes.
            </p>
          </div>
        ) : null}

        {m.canonical && m.state >= 2 && owed !== 0n ? (
          <div className="ac-perm__act">
            <p className="k-small">{watching ? "This job is over. Anything owed to its owner is held in the contract until they withdraw it." : "This job is over. Anything owed to you is held in the contract until you withdraw it."}</p>
            <button className="k-btn k-btn--sm k-btn--primary ac-self-start" type="button" disabled={busy} onClick={() => void withdraw()}>
              Withdraw what I am owed
            </button>
          </div>
        ) : null}
      </article>
    );
  };

  // What can still move sits on top; halted tests, ended jobs and jobs on contracts we replaced are kept, folded, as they stand.
  const settledDown = (m: MarketMandate) => !m.canonical || m.state >= 2 || isHalted(m, epochsFrom);
  const current = mine.filter((m) => !settledDown(m));
  const past = mine.filter(settledDown);
  // "5 are halted and 7 are on contracts we replaced": what the folded jobs are, counted.
  const n = (k: number, one: string, many: string) => (k ? `${k} ${k === 1 ? one : many}` : null);
  const pastWords = [
    n(past.filter((m) => isHalted(m, epochsFrom)).length, "is halted", "are halted"),
    n(past.filter((m) => m.canonical && m.state >= 2).length, "has ended", "have ended"),
    n(past.filter((m) => !m.canonical).length, "is on a contract we replaced", "are on contracts we replaced"),
  ].filter(Boolean) as string[];
  const pastLine = pastWords.length > 1 ? `${pastWords.slice(0, -1).join(", ")} and ${pastWords[pastWords.length - 1]}` : (pastWords[0] ?? "");

  return (
    <div className="ac-jobs2">
      {gap}
      {tx.phase === "failed" ? <p className="k-note k-note--err">{tx.error}</p> : null}
      {tx.phase === "confirmed" ? (
        <p className="k-note k-note--ok">
          <span>
            Done.{" "}
            <a className="k-link" href={`${marketChain.blockExplorers?.default.url}/tx/${tx.hash}`} target="_blank" rel="noreferrer">
              View the transaction
            </a>
          </span>
        </p>
      ) : null}
      {note ? <p className="k-small">{note}</p> : null}

      {viewOnly && !ready ? <p className="k-small">To act on these jobs, connect this wallet on BNB Smart Chain: each step is a transaction it signs.</p> : null}
      {current.length ? current.map(card) : <p className="k-small ac-jobs2__none">None of {watching ? "its" : "your"} jobs with capital can move now: {pastLine}.</p>}

      {past.length ? (
        <details className="ac-more ac-jobs2__past" open={!current.length && past.length <= 2}>
          <summary>
            <span className="ac-more__t">
              Halted, ended, or on contracts we replaced
              <small>Kept as they stand and still counted. Nothing on this page writes to them.</small>
            </span>
            <span className="ac-more__n">{past.length}</span>
          </summary>
          <div className="ac-more__body ac-jobs2__list">{past.map(card)}</div>
        </details>
      ) : null}

      <div className="ac-owed k-well">
        <p className="k-label">{watching ? "Anything the contract still owes this wallet" : "Anything the contract still owes you"}</p>
        <p className="k-small">Capital from cancelled or finished jobs is credited to {watching ? "the owner's address" : "your address"} inside the contract rather than pushed to {watching ? "the wallet" : "your wallet"}, so a failing transfer can never strand it. This claims all of it in BNB.</p>
        {owed === 0n ? (
          <p className="k-small">Nothing is owed to this wallet right now.</p>
        ) : (
          <>
            <p className="k-small">
              {owed === null ? "What the contract owes this wallet could not be read just now; withdrawing still claims whatever it holds." : <>It holds <span className="k-num ac-owed__amt">{bnbText(owed)}</span> for this wallet.</>}
            </p>
            <button className="k-btn k-btn--sm ac-self-start" type="button" disabled={!ready} onClick={() => void withdraw()}>
              Withdraw it
            </button>
          </>
        )}
      </div>
    </div>
  );
}
