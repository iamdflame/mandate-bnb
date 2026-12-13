"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Star, Wallet } from "lucide-react";
import Agent, { type CharacterState } from "@/components/characters/Agent";
import AnswerView from "@/components/k/AnswerView";
import { consensus, drawAnswer, headline, parseAnswer, type Consensus, type Headline } from "@/lib/view/answer";
import { answeredAgo, poseOf } from "@/lib/view/state";
import { pctText } from "@/lib/view/format";
import { dollars } from "@/lib/market/fields";
import { DEFAULT_AMOUNT, QUESTION, TAKES } from "@/lib/market/ask-terms";
import { CATEGORIES, type Category } from "@/lib/config";

export interface AskAgent {
  tokenId: string;
  name: string;
  ours: boolean;
  price: string | null;
  priceUsd: number | null;
  reply: { pct: number; calls: number; p50Ms: number | null } | null;
  /** Ratings from buyers who paid, out of five. */
  rating?: { count: number; stars: number } | null;
  answeredMinutesAgo: number | null;
  hireable: boolean;
  checked: string | null;
  /** Where Hire goes, on this site. */
  hire: string;
}

type Result =
  | { kind: "answer"; task: string; answer: unknown }
  | { kind: "paid-only"; task: string; reason: string }
  | { kind: "refused" | "error" | "none"; reason: string };

type Slot = { state: "asking" } | { state: "done"; ms: number; result: Result };

interface Run {
  wallet: string | null;
  demo: boolean;
  amount: string | null;
  at: string;
  ms: number | null;
}

type Line =
  | { type: "asked"; wallet: string | null; demo: boolean; amount: string | null; at: string; agents: (Pick<AskAgent, "tokenId" | "name" | "ours" | "price" | "priceUsd" | "reply"> & { hire: string })[] }
  | { type: "answer"; tokenId: string; ms: number; result: Result }
  | { type: "done"; ms: number };

/** Our agents that can also act on a user's own wallet, through an Altana session (/leash). */
const LEASHED: Record<string, string> = { "344123": "guard-1", "344122": "yield-1" };

const secs = (ms: number) => (ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`);
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const either = (xs: number[]) => (xs.length <= 2 ? xs.join(" or ") : `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}`);

/** The line over the agents' figures: what the ones that read the same fact agree on, or that they do not. */
function said(label: string, n: number, c: Consensus | null): string {
  const all = n === 2 ? "Both" : `All ${n}`;
  if (label === "Health factor") {
    if (c?.kind === "same") return `${all} agents that read the health factor agree: ${c.value}.`;
    if (c?.kind === "split") return "The agents read different health factors. Look closer before you hire.";
    return "The health factor, as it read it.";
  }
  if (label === "In range") {
    if (c?.kind === "same") return `${all} agents that read the positions agree: ${c.value} in range.`;
    if (c?.kind === "counts") return `${all} agents find ${c.inside === 0 ? "none" : c.inside} of the positions in range, though they count ${either(c.totals)} positions.`;
    if (c?.kind === "split") return "The agents read different counts of positions in range. Look closer before you hire.";
    return "Positions in range, as it read them.";
  }
  if (label === "Best rate") return n === 1 ? "The best rate it found." : "The best rate each one found.";
  if (label === "Grid") return n === 1 ? "The grid it planned." : "The grid each one planned.";
  return `${label}, as each one answered.`;
}

/**
 * Ask every agent: the job's agents lined up, one question put to all of them
 * at once through /api/ask, and their answers drawn side by side as each one
 * lands, with whether the ones that read the same fact agree on it.
 */
export default function AskBoard({
  jobs,
  labels,
  initial,
  demo,
  seeds,
  free,
}: {
  jobs: Record<Category, AskAgent[]>;
  labels: Record<Category, string>;
  initial: Category;
  demo: string;
  seeds: Record<Category, string>;
  /** How many agents an ask puts its question to across the four jobs, and why /agents' Try free counts more when it does (lib/market/ask-terms freeLine). */
  free: { claim: string; why: string | null };
}) {
  const [job, setJob] = useState<Category>(initial);
  const [wallet, setWallet] = useState("");
  const [amount, setAmount] = useState("");
  const [run, setRun] = useState<Run | null>(null);
  const [slots, setSlots] = useState<Record<string, Slot>>({});
  const [asked, setAsked] = useState<AskAgent[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const started = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const doors = useRef<HTMLElement>(null);
  const sum = useRef<HTMLDivElement>(null);
  // The connected wallet, if one is: asked of the browser's wallet without a prompt, and without
  // the chain library the full wallet hook brings (114 kB, and most of this page's blocking time).
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    const eth = (window as unknown as { ethereum?: { request(a: { method: string }): Promise<unknown> } }).ethereum;
    eth?.request({ method: "eth_accounts" }).then(
      (a) => {
        const first = Array.isArray(a) ? a[0] : null;
        if (typeof first === "string" && /^0x[0-9a-fA-F]{40}$/.test(first)) setAddress(first);
      },
      () => undefined,
    );
  }, []);

  const lineup = asked ?? jobs[job];
  const aboutWallet = TAKES[job] === "wallet";

  // The clock beside each agent still thinking: real time since the question went out.
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [busy]);

  useEffect(() => () => abort.current?.abort(), []);

  // On a phone the jobs are a rail: keep the chosen one in view without moving the page.
  useEffect(() => {
    const rail = doors.current;
    const on = rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if (rail && on && rail.scrollWidth > rail.clientWidth) rail.scrollLeft = on.offsetLeft - rail.offsetLeft - 16;
  }, [job]);

  const pick = useCallback(
    (c: Category) => {
      if (c === job) return;
      abort.current?.abort();
      setJob(c);
      setRun(null);
      setSlots({});
      setAsked(null);
      setBusy(false);
      setError(null);
      window.history.replaceState(null, "", `/ask/${c}`);
    },
    [job],
  );

  const ask = useCallback(async () => {
    const w = wallet.trim();
    const n = amount.trim();
    if (aboutWallet && w && !/^0x[0-9a-fA-F]{40}$/.test(w)) {
      setError("That is not a wallet address. One starts with 0x and has 40 more characters; or leave it empty to ask about our demo account.");
      return;
    }
    if (!aboutWallet && n && !(/^\d{1,9}(\.\d{1,2})?$/.test(n) && Number(n) > 0)) {
      setError("Write the amount in dollars as a plain number, such as 2500.");
      return;
    }
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setError(null);
    setBusy(true);
    setRun(null);
    setAsked(null);
    started.current = Date.now();
    setNow(Date.now());
    setSlots(Object.fromEntries(jobs[job].map((a) => [a.tokenId, { state: "asking" } as Slot])));
    // The answers land below the question: bring them up when they would land out of sight (a phone, always).
    const top = sum.current?.getBoundingClientRect().top;
    if (top !== undefined && top > window.innerHeight * 0.7) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: top - 88, behavior: still ? "auto" : "smooth" });
    }
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(aboutWallet ? { job, ...(w ? { wallet: w } : {}) } : { job, ...(n ? { amount: n } : {}) }),
        signal: ac.signal,
      });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(j?.error ?? `The question could not be sent (${res.status}). Try again in a minute.`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const text = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!text) continue;
          const m = JSON.parse(text) as Line;
          if (m.type === "asked") {
            setRun({ wallet: m.wallet, demo: m.demo, amount: m.amount, at: m.at, ms: null });
            // Who was asked is the server's reading now; a page a minute old may list one more or one fewer.
            const known = new Map(jobs[job].map((a) => [a.tokenId, a]));
            setAsked(m.agents.map((a) => known.get(a.tokenId) ?? { ...a, hire: a.hire.replace(/^https?:\/\/[^/]+/, ""), answeredMinutesAgo: null, hireable: true, checked: null }));
            setSlots(Object.fromEntries(m.agents.map((a) => [a.tokenId, { state: "asking" } as Slot])));
          } else if (m.type === "answer") {
            setSlots((s) => ({ ...s, [m.tokenId]: { state: "done", ms: m.ms, result: m.result } }));
          } else {
            setRun((r) => (r ? { ...r, ms: m.ms } : r));
          }
        }
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setError((e as Error).message);
      setSlots({});
    } finally {
      if (abort.current === ac) setBusy(false);
    }
  }, [wallet, amount, aboutWallet, job, jobs]);

  // What each answer leads with, and whether the agents that read the same fact agree on it.
  const heads = useMemo(() => {
    const out: { a: AskAgent; h: Headline | null; preview: boolean }[] = [];
    for (const a of lineup) {
      const s = slots[a.tokenId];
      if (s?.state !== "done" || s.result.kind !== "answer") continue;
      const drawn = drawAnswer(parseAnswer(s.result.answer));
      out.push({ a, h: headline(drawn), preview: drawn[0]?.kind === "preview" });
    }
    return out;
  }, [lineup, slots]);

  const tally = useMemo(() => {
    const done = lineup.map((a) => slots[a.tokenId]).filter((s): s is Extract<Slot, { state: "done" }> => s?.state === "done");
    const previews = heads.filter((x) => x.preview).length;
    return {
      done: done.length,
      answered: done.filter((s) => s.result.kind === "answer").length - previews,
      previews,
      declined: done.filter((s) => s.result.kind === "paid-only").length,
      silent: done.filter((s) => s.result.kind !== "answer" && s.result.kind !== "paid-only").length,
    };
  }, [lineup, slots, heads]);

  const fact = useMemo(() => {
    const withFigure = heads.filter((x): x is { a: AskAgent; h: Headline; preview: boolean } => x.h !== null);
    if (!withFigure.length) return null;
    const label = withFigure[0]!.h.label;
    const same = withFigure.filter((x) => x.h.label === label);
    return { label, same, said: said(label, same.length, consensus(same.map((x) => x.h))) };
  }, [heads]);

  const count = lineup.length;
  const subject = run ? (run.wallet ? (run.demo ? "our demo account" : short(run.wallet)) : `$${Number(run.amount ?? DEFAULT_AMOUNT).toLocaleString("en-US")}`) : null;

  return (
    <>
      <header className="ak-head" data-job={job}>
        <div className="k-wrap ak-head__in">
          <div className="ak-head__copy">
            <nav className="k-crumbs" aria-label="Breadcrumb">
              <Link href="/agents">Agents</Link>
            </nav>
            <h1 className="k-display k-rise" style={{ ["--i" as string]: 0 }}>
              Ask every agent at once
            </h1>
            <p className="k-lede k-rise" style={{ ["--i" as string]: 1 }}>
              One question, put free to every agent that does the job. Compare what they actually answer, then hire the one you trust.
            </p>
            <p className="ak-head__src k-rise" style={{ ["--i" as string]: 2 }}>
              {free.claim}
              {free.why ? <span className="ak-head__why"> {free.why}</span> : null}
            </p>
          </div>
          <div className="ak-head__art" aria-hidden="true">
            {(count ? lineup.slice(0, 5) : [null]).map((a, i) =>
              a ? (
                <Agent key={`${job}${a.tokenId}`} job={job} seed={a.tokenId} house={a.ours} size={i === 0 ? 136 : 92} state={slots[a.tokenId]?.state === "asking" ? "working" : poseOf(a)} slot={`akh${i}`} />
              ) : (
                <Agent key={`${job}none`} job={job} seed={seeds[job]} house size={136} state="dozing" slot="akh0" />
              ),
            )}
          </div>
        </div>
      </header>

      <div className="k-wrap ak">
        <nav className="ak-jobs" aria-label="Job" ref={doors}>
          {CATEGORIES.map((c) => (
            <button key={c} type="button" className="mk-door" data-job={c} aria-current={job === c ? "page" : undefined} onClick={() => pick(c)}>
              <Agent job={c} seed={seeds[c]} house size={44} state={job === c ? "awake" : "ready"} slot={`akdoor${c}`} />
              <span className="mk-door__t">{labels[c]}</span>
              <span className="mk-door__n k-num">{jobs[c].length ? `${jobs[c].length} answer free` : "None answer free now"}</span>
            </button>
          ))}
        </nav>

        <form
          className="ak-ask k-panel k-panel--raised"
          data-job={job}
          onSubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
        >
          <p className="ak-ask__t">
            Every {labels[job].toLowerCase()} agent below gets the same question about the {aboutWallet ? "wallet" : "amount"} you name: {QUESTION[job]}.
          </p>
          <div className="k-field ak-ask__field">
            {aboutWallet ? (
              <>
                <Wallet size={18} aria-hidden="true" />
                <label className="k-sr" htmlFor="ak-in">
                  Wallet address
                </label>
                <input id="ak-in" className="ak-ask__addr" spellCheck={false} autoComplete="off" placeholder="0x… wallet, or leave empty" value={wallet} onChange={(e) => setWallet(e.target.value)} />
                {address && wallet.trim().toLowerCase() !== address.toLowerCase() ? (
                  <button type="button" className="k-btn k-btn--ghost k-btn--sm ak-ask__mine" onClick={() => setWallet(address)}>
                    Use mine
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <span className="ak-ask__unit" aria-hidden="true">
                  $
                </span>
                <label className="k-sr" htmlFor="ak-in">
                  Amount in US dollars
                </label>
                <input id="ak-in" inputMode="decimal" autoComplete="off" placeholder={`${Number(DEFAULT_AMOUNT).toLocaleString("en-US")}, or any amount`} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
              </>
            )}
            <button type="submit" className={`k-btn k-btn--primary ak-ask__btn${busy ? " k-btn--busy" : ""}`} disabled={busy || !count} aria-busy={busy}>
              {count ? `Ask all ${count}` : "Nobody to ask"}
              <ArrowRight size={18} className="k-btn__go" aria-hidden="true" />
            </button>
          </div>
          <p className="ak-ask__note">
            {aboutWallet ? (
              <>
                Left empty, they are asked about our demo account{" "}
                <Link className="k-mono" href={`/diagnose?q=${demo}`}>
                  {short(demo)}
                </Link>
                , which holds a Venus loan and PancakeSwap positions.{" "}
              </>
            ) : (
              <>Left empty, they are asked about ${Number(DEFAULT_AMOUNT).toLocaleString("en-US")}. </>
            )}
            Free: nothing is paid or signed, and nobody is hired.
          </p>
        </form>

        {error ? (
          <p className="k-note k-note--err ak-note" role="alert">
            {error}
          </p>
        ) : null}

        <div className="ak-sum" aria-live="polite" ref={sum}>
          {run ? (
            <>
              <p className="ak-sum__t">
                {run.ms === null ? (
                  <>
                    Asked {count} agents about {subject}. <span className="k-num">{tally.done}</span> of {count} back so far.
                  </>
                ) : (
                  <>
                    {count} asked about {subject}, all back in <span className="k-num">{secs(run.ms)}</span>:{" "}
                    {[
                      tally.answered ? `${tally.answered} answered` : null,
                      tally.previews ? `${tally.previews} described ${tally.previews === 1 ? "its" : "their"} paid work instead` : null,
                      tally.declined ? `${tally.declined} turned a free question down` : null,
                      tally.silent ? `${tally.silent} did not answer` : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    .
                  </>
                )}
              </p>
              {fact ? (
                <div className="ak-fact">
                  <p className="ak-fact__t">{fact.said}</p>
                  <ul className="ak-fact__row">
                    {fact.same.map(({ a, h }) => (
                      <li key={a.tokenId}>
                        <Agent job={job} seed={a.tokenId} house={a.ours} size={28} state="delivered" slot={`akf${a.tokenId}`} />
                        <span className="ak-fact__name">{a.name}</span>
                        <strong className="k-num">{h.value}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : (
            <p className="ak-sum__t ak-sum__t--idle">
              {count
                ? `${plural(count, "agent answers", "agents answer")} this job free right now. Ask them all, and compare what each one says before you hire.`
                : "No agent answers this job free right now. Every agent for it is on the marketplace."}
            </p>
          )}
        </div>

        <ol className="ak-board" data-job={job}>
          {lineup.map((a) => {
            const s = slots[a.tokenId];
            const r = s?.state === "done" ? s.result : null;
            const lead = r?.kind === "answer" ? drawAnswer(parseAnswer(r.answer))[0]?.kind : undefined;
            const pose: CharacterState = !s ? poseOf(a) : s.state === "asking" ? "working" : r?.kind === "answer" ? (lead === "preview" ? "awake" : "delivered") : r?.kind === "paid-only" ? "awake" : "dozing";
            const said = r && "reason" in r ? r.reason : null;
            return (
              <li key={a.tokenId} className="ak-card k-panel" data-state={!s ? "idle" : s.state === "asking" ? "asking" : (r?.kind ?? "idle")}>
                <header className="ak-card__head">
                  <Link href={`/agents/${a.tokenId}`} className="ak-card__face" tabIndex={-1} aria-hidden="true">
                    <Agent job={job} seed={a.tokenId} house={a.ours} size={72} state={pose} slot={`ak${a.tokenId}`} />
                  </Link>
                  <div className="ak-card__id">
                    <h3 className="ak-card__name">
                      <Link href={`/agents/${a.tokenId}`}>{a.name}</Link>
                    </h3>
                    <p className="ak-card__meta">
                      {a.ours ? <span className="k-tag k-tag--ours">Ours</span> : null}
                      {a.priceUsd !== null ? (
                        <span>
                          <span className="k-num ak-card__usd">{dollars(a.priceUsd)}</span> a job
                        </span>
                      ) : null}
                      {a.price ? <span className="ak-card__tok">{a.price}</span> : null}
                      {a.rating ? (
                        <span className="k-agent__rated" title={a.rating.count === 1 ? "One rating, from a buyer who paid it for a job" : `The average of ${a.rating.count} ratings, each from a buyer who paid it for a job`}>
                          <Star size={13} aria-hidden="true" />
                          <span className="k-num">{a.rating.stars.toFixed(1)}</span>
                          <span>from {a.rating.count} who paid</span>
                        </span>
                      ) : null}
                    </p>
                  </div>
                </header>

                <p className="ak-card__status">
                  {!s ? (
                    <span className="ak-card__rec">
                      {a.reply ? `Answers ${pctText(a.reply.pct)}% of our calls${a.reply.p50Ms !== null ? `, in ${secs(a.reply.p50Ms)}` : ""}` : upper(answeredAgo(a.answeredMinutesAgo) ?? "not asked yet")}
                    </span>
                  ) : s.state === "asking" ? (
                    <span className="k-state">
                      <span className="k-dot k-dot--live" />
                      <span>
                        Thinking <span className="k-num ak-card__clock">{secs(Math.max(0, now - started.current))}</span>
                      </span>
                    </span>
                  ) : r?.kind === "answer" ? (
                    <span className="k-state">
                      <span className="k-dot k-dot--ready" />
                      <span>
                        {lead === "preview" ? "Described its paid work" : "Answered"} in <span className="k-num">{secs(s.ms)}</span>
                      </span>
                    </span>
                  ) : r?.kind === "paid-only" ? (
                    <span className="k-state">
                      <span className="k-dot k-dot--warn" />
                      <span>Answers paid jobs only</span>
                    </span>
                  ) : (
                    <span className="k-state">
                      <span className="k-dot k-dot--err" />
                      <span>No answer</span>
                    </span>
                  )}
                </p>

                <div className="ak-card__body">
                  {!s ? (
                    <p className="ak-card__wait">Its answer appears here.</p>
                  ) : s.state === "asking" ? (
                    <div className="ak-card__skel" aria-hidden="true">
                      <span className="k-skel" />
                      <span className="k-skel" />
                      <span className="k-skel" />
                    </div>
                  ) : r?.kind === "answer" ? (
                    // One fold per answer: the exact answer, with what it was asked (13 Dec: three toggles each).
                    <AnswerView answer={r.answer} title="Its answer" limit={4000} single asked={r.task || null} />
                  ) : said ? (
                    <p className="ak-card__why">{said}</p>
                  ) : null}
                  {r?.kind === "paid-only" && r.task ? (
                    <details className="k-answer__raw ak-card__task">
                      <summary>What it was asked</summary>
                      <p>{r.task}</p>
                    </details>
                  ) : null}
                </div>

                <footer className="ak-card__go">
                  <Link className="k-btn k-btn--sm" href={a.hire}>
                    {a.priceUsd !== null ? `Hire for ${dollars(a.priceUsd)}` : "Hire"}
                  </Link>
                  {LEASHED[a.tokenId] ? (
                    <Link className="k-btn k-btn--ghost k-btn--sm" href={`/leash?agent=${LEASHED[a.tokenId]}`} title="Let it act on your own wallet, within a daily cap you set, through an Altana session you can revoke in one tap">
                      Put it on a leash
                    </Link>
                  ) : null}
                  <Link className="k-btn k-btn--ghost k-btn--sm" href={`/agents/${a.tokenId}`}>
                    View agent
                  </Link>
                </footer>
              </li>
            );
          })}
        </ol>
      </div>
    </>
  );
}
