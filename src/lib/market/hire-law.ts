/**
 * The hire law: no honourable path, no button.
 *
 * Every card and profile used to end in a Hire button, whatever stood behind
 * it. For an agent we do not operate, that button opened a job in our own
 * market which only our keeper ever bid on, so "Hire Ranger" hired us. For an
 * agent that had not answered in days, it offered a hire nobody would pick up.
 * A rival could screenshot either and be right.
 *
 * This is the one place that decides, for every surface, whether a hire can
 * be honoured and by which rail:
 *
 *   x402      the agent quoted a price in its own 402 that this marketplace can
 *             pay (BNB Smart Chain, a token we pay in, a transfer method we sign)
 *   mandate   the agent bids in this market, so opening a job here reaches it:
 *             our reference agents, labelled as ours, and any agent that has bid
 *   escrow    the agent's seller priced an ERC-8183 job over A2A, in $U, on the
 *             kernel we use: the buyer funds the escrow, the seller delivers on
 *             chain, and the money comes back if it does not
 *
 * and it requires a recent answer. When no rail exists the verdict carries the
 * reason, in a sentence a person can act on, and the surface shows that
 * instead of a button. Surfaces do not decide this themselves.
 */

import type { Listing } from "@/lib/market/listing";
import { isOurs } from "@/lib/market/judge";
import { listPaidCalls, outcomes, paidCallsFromFile, type Outcome } from "@/lib/market/paid-calls";
import { pauseFor } from "@/lib/market/paused";
import { isTeam } from "@/lib/team";
import { referenceRegistrations } from "@/lib/house";

let refTokens: { at: number; ids: Set<string> } | null = null;
/** Our four reference agents' token ids, read from their registrations at most once a minute. */
function referenceTokenIds(): Set<string> {
  if (!refTokens || Date.now() - refTokens.at > 60_000) refTokens = { at: Date.now(), ids: new Set(Object.values(referenceRegistrations()).map((r) => r.tokenId)) };
  return refTokens.ids;
}
import { JOBS_OPEN } from "@/lib/market/jobs-open";
import { escrowPriceLabel } from "@/lib/market/listing";
import { missedEscrowJobs, providerFor } from "@/lib/escrow/jobs";
import { kernelRecordOf, warmKernelRecords } from "@/lib/escrow/kernel-record";
import type { KernelRecord } from "@/lib/view/record";
import { HOUSE_BUDGET } from "@/lib/escrow/contracts";
import { ESCROW_OPEN } from "@/lib/escrow/open";
import { houseSlug } from "@/lib/market/performance";
import { humanAmount } from "@/lib/x402/quote";

/** The wallet one of our reference agents takes escrowed jobs from, when it takes them. */
export function houseProvider(tokenId: string): string | null {
  const slug = houseSlug(tokenId);
  return slug ? (providerFor(slug)?.owner ?? null) : null;
}
import { nameSome, toolsFit } from "@/lib/assay/tools";

/** A hire is only offered on an answer from the last day. */
export const FRESH_HOURS = 24;
/** "Answering now" means an answer inside this window. */
export const LIVE_MINUTES = 15;
/**
 * One call that got no reply does not take an agent off offer at once. An
 * agent that answered within GRACE_MINUTES, and has missed no more than
 * GRACE_MISSES calls in a row since, is still offered on that answer, and its
 * card gives that answer's time. On 16 Dec one census round timed out on all
 * three of ours together while each answered in half a second when called by
 * hand, and that one round took them off the list for ten minutes; the count
 * drifted between 30 and 35 on such rounds. A reply that says something (a
 * 404, an error page) is a finding, not a silence, and gets no grace.
 */
export const GRACE_MINUTES = 60;
export const GRACE_MISSES = 2;
let cached: { at: number; map: Map<string, Outcome> } | null = null;
let fromDb: { at: number; map: Map<string, Outcome> } | null = null;
/** Outside escrow sellers whose latest job passed its deadline undelivered, by token id: the job and when it expired. */
let escrowMissed: Map<string, { jobId: string; at: string }> = new Map();

/**
 * Loads every recorded call, the database's and the committed file's, so the
 * law remembers a failure a visitor's own payment met, not only ours. The
 * chain's record of every seller comes with it, so no surface can apply the
 * law without it.
 */
export async function warmOutcomes(): Promise<void> {
  const [calls, missed] = await Promise.all([listPaidCalls().catch(() => null), missedEscrowJobs().catch(() => null), warmKernelRecords().catch(() => undefined)]);
  if (calls) fromDb = { at: Date.now(), map: outcomes(calls) };
  if (missed) escrowMissed = missed;
}

/** What happened when we last paid each agent: the database's record when warm, the committed file otherwise. */
function history(): Map<string, Outcome> {
  /*
    The database's record, however long ago it was read: a failed refresh
    keeps it, and it is newer than the copy committed with the code. Falling
    back to that copy after five minutes put back every seller pulled since
    the commit and took off every one fixed since, which is the committed-
    copy mistake of 19 Oct in another place.
  */
  if (fromDb) return fromDb.map;
  if (!cached || Date.now() - cached.at > 60_000) {
    cached = { at: Date.now(), map: outcomes(paidCallsFromFile()) };
  }
  return cached.map;
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]}`;
}

/** The short reason a seller's escrow quote cannot be funded, in the words of what is actually wrong with it. */
export function quoteTrouble(unpayable: string): string {
  if (/signed by a wallet/.test(unpayable)) return "Quote signed by an unnamed wallet";
  if (/not signed/.test(unpayable)) return "Its quote is not signed";
  if (/signature cannot be read|does not match its terms/.test(unpayable)) return "Its quote does not check out";
  if (/settles on chain|different contract/.test(unpayable)) return "It sells on another network";
  if (/expired/.test(unpayable)) return "Its quote had expired";
  if (/no price/.test(unpayable)) return "It quoted no price";
  if (/declined/.test(unpayable)) return "It declined our sample task";
  return "Its price is in a token we cannot pay";
}

/**
 * A seller the chain has seen take paid jobs and never seen deliver one: not
 * for an outside buyer, whichever marketplace opened the job, and not in our
 * own tests. One delivery clears it. Null when there is no record, or it has
 * not been read: unknown is not a failure.
 */
export function neverDelivered(r: KernelRecord | null | undefined): number | null {
  return r && r.expired > 0 && r.delivered === 0 && r.tests.delivered === 0 ? r.expired : null;
}

export type Rail =
  | {
      kind: "x402";
      /** The price as a person reads it, e.g. "0.02 USD1". */
      price: string;
      method: "eip3009" | "permit2" | null;
      endpoint: string;
    }
  | { kind: "mandate" }
  | {
      kind: "escrow";
      /** The budget as a person reads it, e.g. "0.10 $U". */
      price: string;
      /** The same budget in $U base units (18 decimals), for figures. */
      wei: string;
      /** The wallet the job names as provider. */
      provider: string;
    };

export interface HireVerdict {
  /** A hire this site can honour exists for this agent right now. */
  ok: boolean;
  rails: Rail[];
  /** Why not, when not. */
  reason: string | null;
  /** The same reason in a few words, for a tile. The full sentence is on the agent page. */
  short: string | null;
  /** Minutes since we last saw it answer, or null when it never has. */
  answeredMinutesAgo: number | null;
  answeringNow: boolean;
  /** Operated by Mandate, and labelled so everywhere. */
  ours: boolean;
}

function ago(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min ago`;
  const h = minutes / 60;
  return h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`;
}

export function hirePath(
  l: Pick<Listing, "tokenId" | "owner" | "probe" | "liveness" | "quote" | "priceLabel"> & { category?: Listing["category"]; escrowQuote?: Listing["escrowQuote"] },
  opts: { now?: number; bidders?: ReadonlySet<string>; outcomes?: Map<string, Outcome>; jobsOpen?: boolean; escrowMissed?: Map<string, { jobId: string; at: string }>; record?: KernelRecord | null } = {},
): HireVerdict {
  const now = opts.now ?? Date.now();
  const ours = isOurs(l);
  const bidder = ours || Boolean(l.owner && opts.bidders?.has(l.owner.toLowerCase()));
  /*
    An endpoint that answers, but in no agent protocol, cannot be paid per
    call. It can still take a job in this market, which reaches it through the
    contract rather than its endpoint, so for a bidder that answer counts.
  */
  const p = l.probe;
  const lastAnswer = p?.lastAnsweredAt ? Date.parse(p.lastAnsweredAt) : NaN;
  // Its last call got no reply at all, and it answered within the grace window (GRACE_MINUTES above).
  const graced = Boolean(p && !p.answered && p.status === null && !p.refused && p.endpoint && (p.misses ?? Infinity) <= GRACE_MISSES && Number.isFinite(lastAnswer) && now - lastAnswer <= GRACE_MINUTES * 60_000);
  const responded = Boolean(p?.answered) || graced || (l.liveness === "not-agent" && bidder);
  const at = graced ? lastAnswer : p?.at ? Date.parse(p.at) : NaN;
  const minutes = responded && Number.isFinite(at) ? Math.max(0, (now - at) / 60_000) : null;
  const base = { answeredMinutesAgo: minutes, answeringNow: minutes !== null && minutes <= LIVE_MINUTES, ours };
  const refuse = (reason: string, short: string): HireVerdict => ({ ok: false, rails: [], reason, short, ...base });

  // A decision we took about our own agent outranks anything it answers.
  const pause = pauseFor(l.tokenId);
  if (pause && pause.scope === "all") return refuse(pause.reason, pause.short);

  /*
    Our own operating wallets registered as agents, a keeper that bids for us
    or our marketplace's own identity, are not agents for hire. Offered, they
    padded a job's count with us twice over. Only our four reference agents
    are offered, on the same terms as anyone's.
  */
  if (isTeam(l.owner) && !referenceTokenIds().has(l.tokenId)) {
    return refuse("One of MANDATE's own operating wallets, registered as an agent so its work is on record. It bids and settles for us; it is not for hire.", "Our operating wallet, not for hire");
  }

  if (l.liveness === "no-endpoint") {
    return l.probe?.refused
      ? refuse(`Its registration names an endpoint we will not call: ${l.probe.error ?? "plain http, or an address on a private network"}.`, "Endpoint we will not call")
      : refuse("Its registry card names nothing to call, so there is nothing to hire.", "Publishes nothing to call");
  }
  if (l.liveness === "untested" || !l.probe) return refuse("We have not called it yet, so we cannot say it will pick up.", "Not checked yet");
  if (l.liveness === "not-agent" && !bidder) {
    return refuse("It answers, but not in MCP, A2A or x402, so there is nothing here we know how to hire.", "No agent protocol");
  }
  if (!responded) return refuse("It did not answer when we last called it.", "Did not answer our last call");
  if (minutes === null) return refuse("We have no time for its last answer, so we cannot say it is still there.", "No recent answer on record");
  if (minutes > FRESH_HOURS * 60) {
    return refuse(`It last answered ${ago(minutes)}. A hire is only offered on an answer from the last day.`, `Last answered ${ago(minutes)}`);
  }

  // The software behind the card offers something else: a claim its own server contradicts.
  const fit = toolsFit(l.category ?? null, l.probe.tools);
  if (fit.state === "mismatch") {
    return refuse(`The software behind it offers ${nameSome(fit.listed)}, and none of it fits the job its card claims.`, "Tools do not fit its job");
  }

  /*
    What happened the last time it was paid outranks what it says it charges.
    An agent whose most recent paid call took the money and answered with an
    error, or refused a correct payment, is not offered to anyone until it
    delivers a paid call again. It used to come back after seven days on its
    own, which would have put real users' money in front of a seller that had
    not fixed anything.
  */
  const seen = (opts.outcomes ?? history()).get(l.tokenId);
  /*
    A failed paid call withdraws the paid call, and the job with capital, but
    not an escrowed job: there the buyer's money waits in the contract and
    comes back if no work arrives. Withdrawing that too hid agents another
    marketplace hires every day (Brain on BNB's Grid Planner, 6 Oct).
  */
  const failure =
    seen?.lastFailed && seen.lastAt
      ? (() => {
          const took = seen.paidNotDelivered > 0 && seen.lastTx;
          const what = took
            ? `We paid it on ${shortDate(seen.lastAt)} and it answered with an error instead of the work`
            : `It was offered a correctly signed payment on ${shortDate(seen.lastAt)} and refused it`;
          return {
            reason: `${what}: ${(seen.lastWhy ?? "no reason given").slice(0, 220)}. It comes back once it delivers a paid call.`,
            short: took ? "Took payment, returned an error" : "Refused a correct payment",
          };
        })()
      : null;

  const rails: Rail[] = [];
  if (l.quote?.payable && !failure) {
    rails.push({ kind: "x402", price: l.priceLabel ?? l.quote.amount, method: l.quote.transferMethod ?? null, endpoint: l.quote.endpoint });
  }
  /*
    An escrowed job: our own agents deliver one from their own wallets, and an
    outside seller at the price it quoted, unless its last job passed the
    deadline undelivered, or it has been paid on any marketplace and has
    delivered nothing to anyone. It leads the rails: the chain records it against the
    agent, and the buyer's money comes back if the work does not arrive.
  */
  const missed = (opts.escrowMissed ?? escrowMissed).get(l.tokenId);
  const eq = l.escrowQuote;
  const unkept = eq && !ours ? neverDelivered(opts.record !== undefined ? opts.record : kernelRecordOf(eq.provider)) : null;
  const house = ours && ESCROW_OPEN ? houseProvider(l.tokenId) : null;
  if (house) {
    rails.unshift({ kind: "escrow", price: `${humanAmount(HOUSE_BUDGET.toString(), 18)} $U`, wei: HOUSE_BUDGET.toString(), provider: house });
  } else if (eq && !eq.unpayable && !ours && !missed && !unkept) {
    rails.unshift({ kind: "escrow", price: escrowPriceLabel(eq) ?? `${eq.price} $U`, wei: eq.price, provider: eq.provider });
  }
  // A job hands it capital to act with, which a trading pause forbids; its paid answer does not.
  // Jobs are offered only while the market settles them on its own (lib/market/jobs-open).
  if (bidder && !pause && !failure && (opts.jobsOpen ?? JOBS_OPEN)) rails.push({ kind: "mandate" });

  if (!rails.length) {
    if (failure) return refuse(failure.reason, failure.short);
    if (missed) {
      return refuse(
        `Escrowed job #${missed.jobId} reached its deadline on ${shortDate(missed.at)} with nothing delivered, so its buyer can take the budget back. It comes back once the chain shows it delivered a job again, here or for any other buyer.`,
        "Missed an escrowed job",
      );
    }
    if (unkept && !eq?.unpayable) {
      return refuse(
        `${unkept === 1 ? "The one escrowed job it was paid for" : `All ${unkept} escrowed jobs it was paid for`} reached the deadline with nothing delivered, so ${unkept === 1 ? "its buyer can take the budget back" : "the buyers can take their budgets back"}. It comes back once the chain shows it delivered a job, here or for any other buyer.`,
        "Has not delivered a paid job yet",
      );
    }
    if (eq?.declined) return refuse(`It sells escrowed jobs, but turned down every sample task we could form: ${eq.declined}`, "Needs a task format it does not publish");
    if (eq?.unpayable) return refuse(`It prices escrowed jobs, but ${eq.unpayable}.`, quoteTrouble(eq.unpayable));
    return refuse(
      l.quote
        ? `It quoted a price we cannot pay: ${l.quote.unpayable}.`
        : "It has not quoted a price, and it does not bid on jobs in this market, so a hire here would not reach it.",
      l.quote ? "Its price is in a token we cannot pay" : "No price we can pay yet",
    );
  }
  return { ok: true, rails, reason: null, short: null, ...base };
}

/** The first rail a surface should lead with: an escrowed job, then a paid call, then a job it must bid on. */
export function primaryRail(v: HireVerdict): Rail | null {
  return v.rails.find((r) => r.kind === "escrow") ?? v.rails.find((r) => r.kind === "x402") ?? v.rails[0] ?? null;
}

/** Where the primary action goes, for a card or a profile. */
export function hireHref(tokenId: string, v: HireVerdict, about?: string): string | null {
  const r = primaryRail(v);
  if (!r) return null;
  // What the hire is about (a wallet or a position someone just checked) rides along, so nobody types it twice.
  if (r.kind === "x402" || r.kind === "escrow") return `/agents/${tokenId}${about ? `?about=${encodeURIComponent(about)}` : ""}#call`;
  return about ? `/hire/${tokenId}?about=${encodeURIComponent(about)}` : `/hire/${tokenId}`;
}
