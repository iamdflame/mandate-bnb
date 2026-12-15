import "@/styles/account.css";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, ArrowRight, Bell, KeyRound, Search, Wallet } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import Agent from "@/components/characters/Agent";
import Empty from "@/components/x/Empty";
import CheckMyWallet from "@/components/account/CheckMyWallet";
import { CATEGORY_LABEL, type Category } from "@/lib/config";
import { diagnose, population, type Finding } from "@/lib/diagnose";
import { hireCounts } from "@/lib/market/hires";
import { live } from "@/lib/data/live";
import { viewFixers } from "@/lib/view/diagnose";
import { heldOn } from "@/lib/diagnose/held";
import { allLink, atStake, cleanInput, findingMoney, fixLink, inputProblem, nothingFound, verdictWords } from "@/lib/view/check";
import { answeredAgo, poseOf } from "@/lib/view/state";
import { shortHex } from "@/lib/view/format";
import { moneyText } from "@/lib/view/check";
import { agoText } from "@/lib/hire/words";
import { wholeWallet } from "@/lib/diagnose/whole";
import OpenOnDesk from "@/components/account/OpenOnDesk";

export const metadata: Metadata = {
  title: "Check a wallet | Mandate",
  description:
    "Paste a wallet or a PancakeSwap V3 position and find out whether it is out of range or close to liquidation, then hire an agent that answered when we called it.",
};

export const dynamic = "force-dynamic";
// Room for the census slice that runs after the response (see lib/census/refresh).
export const maxDuration = 60;

/** Our demo account: a real wallet with real positions, offered as a first try. */
const DEMO = "0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90";

/** The three things a check looks for, the job that fixes each, and its founder. */
const LOOKS: { job: Category; seed: string; name: string; what: string; fix: string }[] = [
  { job: "rebalancing", seed: "344119", name: "Range-1", what: "Out of range", fix: "A PancakeSwap V3 position the price has left, earning nothing" },
  { job: "health-factor", seed: "344123", name: "Guard-1", what: "Close to liquidation", fix: "A Venus loan with little headroom left" },
  { job: "yield-optimisation", seed: "344122", name: "Yield-1", what: "Sitting idle", fix: "Stablecoins and BNB held, not earning anywhere" },
];

const GROUP_TITLE: Record<Category, string> = {
  // Any wallet can be pasted here, so the groups name the thing, not whose it is.
  rebalancing: "PancakeSwap positions",
  "health-factor": "Venus loan",
  "yield-optimisation": "Idle money",
  "grid-trading": "Trading",
};

const SEVERITY: Record<Finding["severity"], { word: string; tag: string }> = {
  act: { word: "Act now", tag: "k-tag k-tag--err" },
  watch: { word: "Watch", tag: "k-tag k-tag--warn" },
  fine: { word: "Fine", tag: "k-tag" },
};

/** One problem. A dollar figure the check computed (a Venus loan's) leads; the agent to hire sits once beside the group, not under every row. */
function FindingRow({ f, money }: { f: Finding; money?: { lead: string; rest: string } | null }) {
  return (
    <li className="ac-find" data-s={f.severity}>
      <span className={SEVERITY[f.severity].tag}>{SEVERITY[f.severity].word}</span>
      {money ? (
        <p className="ac-find__usd k-num">
          <strong>{money.lead}</strong> {money.rest}
        </p>
      ) : null}
      <p className="ac-find__t">{f.title}</p>
      <p className="ac-find__d">{f.detail}</p>
    </li>
  );
}

/**
 * The shortest path from a problem to an agent.
 *
 * A plain GET form, server-rendered, so it works with no JavaScript and every
 * result is a URL somebody can paste to a friend. The alternative was a client
 * component posting to an API, which would have made the answer invisible to
 * anyone whose script had not loaded, and unshareable for everyone else.
 *
 * Once a check has run, the hero folds into a bar holding what was checked, so
 * the verdict is the first thing under the navigation (13 Dec: the first
 * finding sat at y=857). Each job's group gets one Hire button, for the best
 * agent, priced; the rest of the job's agents are one quiet link away.
 */
export default async function DiagnosePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await live();
  const sp = await searchParams;
  const param = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  // `q` is the form's own name; other pages link with `wallet` (13 Dec: /diagnose?wallet= was ignored). Both answer.
  const q = cleanInput(param("q") || param("wallet"));
  // What the check cannot read is said under the field, with what to fix, before anything is asked of the chain.
  const problem = q ? inputProblem(q) : null;
  const checking = Boolean(q) && !problem;

  // A thrown read is the chain failing, which is not the same answer as an input we cannot read.
  let unread = false;
  const [counts, result, held] = checking
    ? await Promise.all([
        hireCounts().catch(() => null),
        diagnose(q).catch(() => {
          unread = true;
          return null;
        }),
        // Ours, at work on this wallet and unable to act there now: not its fix (lib/diagnose/held).
        heldOn(q),
      ])
    : [null, null, new Map<string, string>()];
  const pop = population();
  const bad = result?.findings.filter((f) => f.severity !== "fine") ?? [];
  const fixers = result?.needed.length ? viewFixers(result.needed, counts, 3, held) : [];
  const where = result?.kind === "wallet" ? "wallet" : "position";

  // Findings filed under the job that fixes them: the jobs it needs first, then what is fine.
  const groups: { job: Category; items: Finding[]; needs: boolean }[] = [];
  if (result) {
    const order = [...result.needed, ...result.findings.map((f) => f.category).filter((c) => !result.needed.includes(c))];
    for (const job of [...new Set(order)]) groups.push({ job, items: result.findings.filter((f) => f.category === job), needs: result.needed.includes(job) });
  }
  const tally = { act: bad.filter((f) => f.severity === "act").length, watch: bad.filter((f) => f.severity === "watch").length, fine: (result?.findings.length ?? 0) - bad.length };
  /*
    The agent each group would hire: one with paid work delivered for buyers
    outside us when the job has one (the same receipt the old row buttons
    asked for), else the hire law's first. One primary on the page: the most
    urgent group's.
  */
  const bestFor = (job: Category) => {
    const fx = fixers.find((f) => f.category === job);
    return fx ? (fx.hireable.find((a) => a.work?.state === "proven") ?? fx.hireable[0] ?? null) : null;
  };
  const primaryJob = groups.find((g) => g.needs && bestFor(g.job))?.job ?? null;
  const stake = result ? atStake(result) : null;
  // The wallet as its desk reads it: its money with the passkey wallets it owns, and the agents at work on it (lib/diagnose/whole).
  const whole = result?.kind === "wallet" ? await wholeWallet(result.input, result).catch(() => null) : null;
  const isDemo = result?.kind === "wallet" && result.input.toLowerCase() === DEMO.toLowerCase();
  const empty = result && result.findings.length === 0 ? nothingFound(result) : null;

  return (
    <AppShell>
      {checking ? (
        <section className="ac-dxbar" aria-labelledby="ac-dx-h">
          <div className="k-wrap">
            <h1 className="k-sr" id="ac-dx-h">
              Check a wallet
            </h1>
            <form className="ac-dxbar__form" action="/diagnose" method="get" role="search">
              <div className="k-field ac-dxbar__field">
                <Search size={18} aria-hidden="true" />
                <input type="text" name="q" defaultValue={q} aria-label="Wallet address or PancakeSwap V3 position id" autoComplete="off" spellCheck={false} />
                <CheckMyWallet current={q} />
                <button className="k-btn ac-dxbar__go" type="submit">
                  Check
                </button>
              </div>
            </form>
          </div>
        </section>
      ) : (
        <section className="ac-dx" aria-labelledby="ac-dx-h">
          <div className="ac-dx__pool" aria-hidden="true" />
          <div className="k-wrap ac-dx__in">
            <div className="ac-dx__copy">
              <h1 className="k-display ac-dx__h k-rise" id="ac-dx-h" style={{ ["--i" as string]: 0 }}>
                Is your wallet doing anything?
              </h1>
              <p className="k-lede k-rise" style={{ ["--i" as string]: 1 }}>
                Paste any BNB Chain wallet or a PancakeSwap V3 position number. We read it from the chain and show what is out of range, close to liquidation or sitting idle, and who can fix it.
              </p>
              <form className="ac-dx__form k-rise" style={{ ["--i" as string]: 2 }} action="/diagnose" method="get" role="search">
                <div className="k-field ac-dx__field" data-bad={problem ? "1" : undefined}>
                  <Search size={20} aria-hidden="true" />
                  <input
                    type="text"
                    name="q"
                    defaultValue={q}
                    placeholder="0x… wallet, or a position number like 1857423"
                    aria-label="Wallet address or PancakeSwap V3 position id"
                    aria-invalid={problem ? true : undefined}
                    aria-describedby={problem ? "ac-dx-err" : undefined}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button className="k-btn k-btn--primary" type="submit">
                    Check it <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
                  </button>
                </div>
                {problem ? (
                  <p className="ac-dx__err" id="ac-dx-err" role="alert">
                    <AlertTriangle size={18} aria-hidden="true" />
                    <span>{problem}</span>
                  </p>
                ) : null}
                <div className="ac-dx__alt">
                  <CheckMyWallet current={q} />
                  {q.toLowerCase() !== DEMO.toLowerCase() ? (
                    <Link className="k-link ac-dx__demo" href={`/diagnose?q=${DEMO}`}>
                      Try our demo wallet
                    </Link>
                  ) : null}
                </div>
                <p className="k-small ac-dx__hint">No wallet to connect and nothing to sign: we only read what the chain shows anyone.</p>
              </form>
            </div>

            {/* What a check looks for, and the job that fixes each */}
            <ul className="ac-looks" aria-label="What we look for">
              {LOOKS.map((l, i) => (
                <li key={l.job} className="ac-look" data-job={l.job} style={{ ["--i" as string]: i }}>
                  <span className="ac-look__art" aria-hidden="true">
                    <Agent job={l.job} seed={l.seed} house size={76} state="ready" slot="look" />
                  </span>
                  <span className="ac-look__t">{l.what}</span>
                  <span className="ac-look__d">{l.fix}</span>
                  <span className="ac-look__job">{CATEGORY_LABEL[l.job]}</span>
                </li>
              ))}
            </ul>
          </div>

          {pop ? (
            <div className="k-wrap">
              <div className="ac-dx__pop k-rise" style={{ ["--i" as string]: 4 }}>
                <div className="k-fig">
                  <span className="k-fig__n">{pop.share.toFixed(1)}%</span>
                  <span className="k-fig__l">
                    of live PancakeSwap V3 positions were out of range and earning nothing{pop.anchorDate ? ` on ${new Date(pop.anchorDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}` : ""}: {pop.outOfRange.toLocaleString("en-GB")} of {pop.live.toLocaleString("en-GB")}.
                  </span>
                </div>
                <p className="k-src">
                  A one-off measurement, not a live figure: BNB Smart Chain, block {pop.anchorBlock.toLocaleString("en-GB")}.{" "}
                  <Link href="/evidence">How that was measured</Link>
                </p>
              </div>
            </div>
          ) : null}
        </section>
      )}

      {checking && !result ? (
        <div className="k-wrap ac-sec ac-dx__result">
          <Empty title="The chain did not answer this time" job="grid-trading" pose="dozing" action={<Link className="k-btn" href={`/diagnose?q=${encodeURIComponent(q)}`}>Try again</Link>}>
            {unread ? "Nothing is wrong with what you typed. Our read of BNB Smart Chain timed out; it usually answers on a second try." : "Nothing is wrong with what you typed, but the check came back empty. Try again in a minute."}
          </Empty>
        </div>
      ) : null}

      {result ? (
        <div className="k-wrap ac-dx__result">
          <header className="ac-verdict k-rise" style={{ ["--i" as string]: 0 }}>
            <div className="ac-verdict__copy">
              <p className="k-small ac-verdict__for">
                {where === "wallet" ? <Wallet size={14} aria-hidden="true" /> : null}
                <span className="k-mono">{result.kind === "wallet" ? shortHex(result.input) : `#${result.input}`}</span>
              </p>
              <h2 className="k-h2">{verdictWords(result)}</h2>
              {stake ? <p className="ac-verdict__stake k-num">{stake}</p> : null}
              <p className="k-src">Read from BNB Smart Chain at block {Number(result.blockNumber).toLocaleString("en-GB")}.</p>
            </div>
            {result.findings.length ? (
              <ul className="ac-tally k-num" aria-label="By urgency">
                <li data-s="act">
                  <strong>{tally.act}</strong> act now
                </li>
                <li data-s="watch">
                  <strong>{tally.watch}</strong> to watch
                </li>
                <li data-s="fine">
                  <strong>{tally.fine}</strong> fine
                </li>
              </ul>
            ) : null}
          </header>

          {whole ? (
            <section className="ac-whole k-rise" style={{ ["--i" as string]: 1 }} aria-labelledby="ac-whole-h">
              <div className="ac-whole__money">
                <h2 className="ac-whole__h" id="ac-whole-h">
                  {whole.owned.length ? "With the wallets it owns" : "What it holds in all"}
                </h2>
                <p className="ac-whole__n k-num">{whole.totalUsd !== null ? moneyText(whole.totalUsd) : "Not all read"}</p>
                {whole.owned.length ? (
                  <ul className="ac-whole__parts" role="list">
                    <li>
                      This wallet <span className="k-num">{whole.ownUsd !== null ? moneyText(whole.ownUsd) : "not all read"}</span>
                    </li>
                    {whole.owned.map((o) => (
                      <li key={o.address}>
                        <Link className="k-link" href={`/diagnose?q=${o.address}`}>
                          Its passkey wallet <span className="k-mono">{shortHex(o.address)}</span>
                        </Link>{" "}
                        <span className="k-num">{o.valueUsd !== null ? moneyText(o.valueUsd) : "not read"}</span>
                        {o.who.length ? <span className="k-small"> ({o.who.join(", ")} at work)</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="k-src">
                  {whole.owned.length
                    ? "Cash, Venus supply less loans, and PancakeSwap positions, added up as its desk does. The findings below are this wallet's alone."
                    : "Cash, Venus supply less loans, and PancakeSwap positions, as its desk counts them."}
                  {whole.ownedBy ? (
                    <>
                      {" "}
                      It is a passkey wallet owned by{" "}
                      <Link className="k-link k-mono" href={`/diagnose?q=${whole.ownedBy}`}>
                        {shortHex(whole.ownedBy)}
                      </Link>
                      , whose desk counts it with their own.
                    </>
                  ) : null}
                </p>
              </div>
              <div className="ac-whole__agents">
                <h2 className="ac-whole__h">Agents at work on it</h2>
                {isDemo ? (
                  <p className="k-small">Our own four agents work on this wallet, our demo account, through sessions it granted. Their turns are on the desk.</p>
                ) : whole.leashesUnread ? (
                  <p className="k-small">Which agents work on it could not be read just now.</p>
                ) : whole.agents.length ? (
                  <ul className="ac-whole__list" role="list">
                    {whole.agents.map((a) => (
                      <li key={`${a.slug}-${a.wallet}`}>
                        <span className="ac-whole__who">
                          <strong>{a.name}</strong> {a.onThis ? "on this wallet" : <>on its passkey wallet <span className="k-mono">{shortHex(a.wallet)}</span></>}, up to {a.dailyUsdt} USDT a day
                        </span>
                        <span className="k-small">{a.last ? `Last turn ${agoText(Date.now() - Date.parse(a.last.at))}: ${a.last.reason}` : "No turn taken yet."}</span>
                      </li>
                    ))}
                  </ul>
                ) : whole.ended.length ? (
                  <>
                    <p className="k-small">No agent works on it now.</p>
                    <ul className="ac-whole__list" role="list">
                      {whole.ended.map((e) => (
                        <li key={`${e.slug}-${e.wallet}-${e.at}`}>
                          <span className="ac-whole__who">
                            <strong>{e.name}</strong> {e.onThis ? "on this wallet" : <>on its passkey wallet <span className="k-mono">{shortHex(e.wallet)}</span></>}
                          </span>
                          <span className="k-small">
                            {e.how === "revoked" ? "Its owner revoked the leash" : "Its leash ended"} {agoText(Date.now() - Date.parse(e.at))}. Its turns before then are on the desk.
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="k-small">No agent works on this wallet through Mandate.</p>
                )}
                <OpenOnDesk address={result.input} />
              </div>
            </section>
          ) : null}

          {result.unread.length ? (
            <div className="k-note k-note--warn" role="status">
              <span>
                The chain did not answer for its {result.unread.join(" and ")} just now, so those are not checked here.{" "}
                <Link className="k-link" href={`/diagnose?q=${encodeURIComponent(q)}`}>
                  Read it again
                </Link>
              </span>
            </div>
          ) : null}

          {result.findings.length === 0 ? (
            empty ? (
              /* What was read, and what it holds: never a bare "nothing" that reads as healthy (13 Dec). */
              <Empty title={`It holds ${empty.found}`} job="yield-optimisation" pose="ready" action={<Link className="k-btn" href="/agents">Browse the marketplace</Link>}>
                {empty.complete ? "So there is nothing for an agent to do yet. Positions staked in a farm are not read here yet." : "That is everything that could be read just now. Read it again for the rest."}
              </Empty>
            ) : null
          ) : (
            <div className="ac-groups">
              {groups.map((g, gi) => {
                const fx = fixers.find((f) => f.category === g.job);
                const best = bestFor(g.job);
                const fix = best ? fixLink(best, result.input) : null;
                const all = fx ? allLink(g.job, fx.total) : null;
                const pose = best ? poseOf(best) : null;
                const shown = g.needs ? g.items.filter((f) => f.severity !== "fine") : g.items;
                const fine = g.needs ? g.items.filter((f) => f.severity === "fine") : [];
                return (
                  <section key={g.job} className="ac-group" data-job={g.job} data-needs={g.needs ? "1" : undefined} aria-labelledby={`ac-g-${g.job}`} style={{ ["--i" as string]: gi }}>
                    <div className="ac-group__found">
                      <h3 className="ac-group__h" id={`ac-g-${g.job}`}>
                        {GROUP_TITLE[g.job]}
                        <span className="ac-group__n k-num">{g.items.length}</span>
                      </h3>
                      <ol className="ac-finds">
                        {shown.map((f, i) => (
                          <FindingRow key={`${f.kind}-${f.tokenId ?? i}`} f={f} money={findingMoney(f, result)} />
                        ))}
                      </ol>
                      {fine.length ? (
                        <details className="ac-more ac-more--sm">
                          <summary>
                            <span className="ac-more__t">{fine.length} more here, all fine</span>
                          </summary>
                          <ol className="ac-finds ac-more__body">
                            {fine.map((f, i) => (
                              <FindingRow key={`${f.kind}-${f.tokenId ?? i}`} f={f} money={findingMoney(f, result)} />
                            ))}
                          </ol>
                        </details>
                      ) : null}
                      {g.job === "health-factor" && g.needs ? (
                        <ul className="ac-also" aria-label="Other ways to handle it">
                          <li>
                            <Link href={result.kind === "wallet" ? `/alerts?wallet=${result.input}` : "/alerts"}>
                              <Bell size={15} aria-hidden="true" /> A free alert before it can be liquidated
                            </Link>
                          </li>
                          <li>
                            <Link href="/leash?agent=guard-1">
                              <KeyRound size={15} aria-hidden="true" /> Put Guard-1 on a wallet of your own
                            </Link>
                          </li>
                        </ul>
                      ) : null}
                      {g.job === "yield-optimisation" && g.needs ? (
                        <ul className="ac-also" aria-label="Other ways to handle it">
                          <li>
                            <Link href="/leash?agent=yield-1">
                              <KeyRound size={15} aria-hidden="true" /> Put Yield-1 on a wallet of your own
                            </Link>
                          </li>
                        </ul>
                      ) : null}
                    </div>

                    {g.needs && fx ? (
                      <div className="ac-group__fix">
                        <p className="ac-group__who">
                          Who can fix it{" "}
                          <span className="k-small">
                            {fx.total > 1 ? `The best of ${fx.total} ${CATEGORY_LABEL[g.job].toLowerCase()} agents you can hire now` : `${CATEGORY_LABEL[g.job]} agents you can hire now`}
                          </span>
                        </p>
                        {best && fix ? (
                          <div className="ac-fix" data-job={best.job ?? g.job}>
                            <Link href={`/agents/${best.tokenId}`} className="ac-fix__face" tabIndex={-1} aria-hidden="true">
                              <Agent job={best.job ?? g.job} seed={best.tokenId} house={best.ours} size={80} state={pose ?? "ready"} slot={`fx${g.job.slice(0, 3)}`} />
                            </Link>
                            <div className="ac-fix__who">
                              <p className="ac-fix__name">
                                <Link href={`/agents/${best.tokenId}`}>{best.name}</Link>
                                {best.ours ? <span className="k-tag k-tag--ours">Ours</span> : null}
                              </p>
                              {best.work && best.work.state !== "unread" ? (
                                <p className="ac-fix__work" title={best.work.scope}>
                                  {best.work.line}
                                  {best.work.typical ? `, ${best.work.typical}` : ""}
                                </p>
                              ) : null}
                              {answeredAgo(best.answeredMinutesAgo) ? (
                                <p className="k-state ac-fix__live">
                                  <span className={`k-dot ${pose === "awake" ? "k-dot--live" : pose === "ready" ? "k-dot--ready" : ""}`} aria-hidden="true" />
                                  {answeredAgo(best.answeredMinutesAgo)}
                                </p>
                              ) : null}
                            </div>
                            <div className="ac-fix__act">
                              <Link className={`k-btn${g.job === primaryJob ? " k-btn--primary" : ""} ac-fix__go`} href={fix.href}>
                                {fix.words} <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
                              </Link>
                              {fix.lead?.token && fix.lead.token !== fix.lead.price ? (
                                <p className="k-src">
                                  {fix.lead.token}
                                  {fix.lead.protectedPay ? ", held in escrow until it delivers" : ""}
                                </p>
                              ) : null}
                              {all ? (
                                <Link className="ac-fix__all" href={all.href}>
                                  {all.words}
                                </Link>
                              ) : null}
                            </div>
                          </div>
                        ) : (
                          <div className="ac-nofix">
                            <AlertTriangle size={18} aria-hidden="true" />
                            <div>
                              <p className="ac-nofix__t">No {CATEGORY_LABEL[g.job].toLowerCase()} agent can be hired right now.</p>
                              <p className="k-small">
                                {fx.answering
                                  ? `${fx.answering} answer in an agent protocol, but none has a price we can settle and a clean record. We will not recommend one we could not pay.`
                                  : "None answered in an agent protocol when we last called."}{" "}
                                <Link className="k-link" href={`/agents?category=${g.job}&view=all`}>
                                  See all of them anyway
                                </Link>
                              </p>
                            </div>
                          </div>
                        )}
                        {fx.held.map((h) => (
                          <p key={h.tokenId} className="k-src">
                            {h.name} works this account already, and its own record says it cannot act on it just now: {h.reason.replace(/\.$/, "")}.
                          </p>
                        ))}
                        <p className="k-src">Only agents a buyer can hire right now, by the same rules as everywhere on this site.</p>
                      </div>
                    ) : null}
                  </section>
                );
              })}
            </div>
          )}

          {result.findings.some((f) => f.category === "rebalancing") ? (
            <p className="k-small ac-dx__fine">
              A range is half open: at the upper tick the position holds one side of the pair and earns no fees, so we count that as out. Positions whose pool would not answer are reported as unchecked rather than guessed at.
            </p>
          ) : null}

          {bad.length === 0 && result.findings.length > 0 && !result.unread.length ? (
            <div className="k-note k-note--ok ac-dx__ok">
              <span>Nothing here needs an agent right now.</span>
              <Link className="k-link" href="/agents">
                Browse the marketplace anyway
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </AppShell>
  );
}
