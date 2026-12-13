/**
 * One agent, as every surface states it.
 *
 * The same agent read differently on its card, its page, the hire drawer and
 * /compare (13 Dec): Guard-1's card said "Hire for $0.01" and its button
 * opened a $0.05 checkout; its page counted 16 paid jobs and /compare 20;
 * Vitals' card said "Delivered all 5 jobs" beside "no delivery yet". Each
 * surface had worked its figures out on its own.
 *
 * This decides them once, from the hire law's verdict and the records:
 *
 *   payOptions   every way it can be hired here, in dollars, lead first, each
 *                with the address that opens the drawer on exactly it
 *   workView     its paid work in one sentence, with where it was counted
 *
 * Pure (types and formatting only), so the API, the pages and the tests read
 * the same words.
 */

import { humanAmount } from "@/lib/x402/quote";
import { recordLine, type KernelRecord } from "./record";
import { secondsText } from "./format";
import type { WorkHere } from "@/lib/market/work";

/* ------------------------------------------------------------ how you pay */

/** The rails as the hire law gives them (lib/market/hire-law), structurally, so this file stays pure. */
type RailIn =
  | { kind: "x402"; price: string; method: "eip3009" | "permit2" | null }
  | { kind: "escrow"; price: string; wei: string }
  | { kind: "mandate" };

export interface PayOption {
  kind: "escrow" | "x402" | "mandate";
  /** The price in dollars, when it is charged in a dollar token; null for a job with capital, or a token we cannot price. */
  usd: number | null;
  /** "$0.01", or the token amount when there is no dollar price. */
  price: string | null;
  /** The exact amount it is paid in, small type beside the dollars: "0.01 $U". */
  token: string | null;
  /** What one payment buys. */
  per: "a job" | "an answer" | null;
  /** How the money moves, in a few words: the reason to pick it. */
  how: string;
  /** Held in a contract until it delivers, and returned if it does not. */
  protectedPay: boolean;
  /** The address that opens the hire drawer on this option, from the agent's page. */
  hash: "#escrow" | "#answer" | null;
  /** Where a link to this option goes, from anywhere on the site. */
  href: string;
}

/** A dollar price: at least two decimals, more only where a small charge needs them; nothing reads "$0.00". */
export function usdText(n: number): string {
  if (n === 0) return "Free";
  if (n > 0 && n < 0.0001) return "<$0.0001";
  const decimals = n.toFixed(4).replace(/0+$/, "").split(".")[1]?.length ?? 0;
  return `$${n.toFixed(Math.max(2, decimals))}`;
}

/** "0.01 $U": $U written one way (sellers' quotes said "U", ours "$U"). */
const tokenText = (label: string) => label.replace(/(\d)\s+U$/, "$1 $U");

/**
 * Every way this agent can be hired here, the lead first: an escrowed job,
 * then a paid answer, then a job with capital. The lead is what a card's
 * price and its Hire button show, and the drawer opens on it: an escrowed job
 * is the cheapest of ours by five times, and the buyer's money comes back if
 * the work does not arrive. The others stay one tap away.
 */
export function payOptions(tokenId: string, rails: readonly RailIn[], perCallUsd: number | null): PayOption[] {
  const page = `/agents/${tokenId}`;
  const out: PayOption[] = [];
  for (const r of rails) {
    if (r.kind === "escrow") {
      const usd = Number(r.wei) / 1e18;
      const token = /^\d+$/.test(r.wei) ? `${humanAmount(r.wei, 18) === "0" ? "under 0.0001" : humanAmount(r.wei, 18)} $U` : tokenText(r.price);
      out.push({ kind: "escrow", usd: Number.isFinite(usd) ? usd : null, price: Number.isFinite(usd) ? usdText(usd) : tokenText(r.price), token, per: "a job", how: "held in escrow until it delivers", protectedPay: true, hash: "#escrow", href: `${page}#escrow` });
    } else if (r.kind === "x402") {
      out.push({
        kind: "x402",
        usd: perCallUsd,
        price: perCallUsd !== null ? usdText(perCallUsd) : tokenText(r.price),
        token: tokenText(r.price),
        per: "an answer",
        how: r.method === "permit2" ? "one approval and one signature" : "one signature, no gas",
        protectedPay: false,
        hash: "#answer",
        href: `${page}#answer`,
      });
    } else {
      out.push({ kind: "mandate", usd: null, price: null, token: null, per: null, how: "a job with your capital, on terms you set", protectedPay: false, hash: null, href: `/hire/${tokenId}` });
    }
  }
  const rank = { escrow: 0, x402: 1, mandate: 2 } as const;
  return out.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

/** A Hire button's words: the price and what it buys, so nobody clicks to find out ("Hire for $0.01 a job"). */
export function hireWords(o: PayOption | null | undefined): string {
  if (!o) return "Hire this agent";
  if (o.kind === "mandate") return "Hire it for a job";
  return o.price ? `Hire for ${o.price}${o.per ? ` ${o.per}` : ""}` : "Hire this agent";
}

/** One option in a sentence, for the line under a Hire button or the other option's link: "$0.05 an answer, one signature, no gas". */
export function optionWords(o: PayOption): string {
  if (o.kind === "mandate") return "A job with your capital, on terms you set";
  return `${o.price ?? "Its price"}${o.per ? ` ${o.per}` : ""}, ${o.how}`;
}

/* ------------------------------------------------------------ paid work */

export interface WorkView {
  /** The one sentence every surface shows. */
  line: string;
  /** Where it was counted, for small type under the line. */
  scope: string;
  /**
   * proven: delivered paid work for outside buyers; failing: outside buyers
   * paid and none of it came back; tests: only our own paid tests; none: no
   * paid work at all; unread: the records could not be read in this instance.
   */
  state: "proven" | "failing" | "tests" | "none" | "unread";
  /** Paid work it delivered for outside buyers, everywhere counted, for ordering and compare; null when unread. */
  delivered: number | null;
  /** Its outcome-known paid work for outside buyers; null when unread. */
  decided: number | null;
  /** Outside buyers it delivered to. */
  buyers: number | null;
  /** "typically in 40 s", when its jobs here have a delivery time. */
  typical: string | null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Its paid work, in one sentence and one scope. BNB Chain's escrow kernel
 * leads, because it counts the jobs bought from every marketplace and reads
 * them from the chain; its paid answers here, which the kernel does not hold,
 * are added to it. An escrowed job bought here is already one of the kernel's
 * and is never counted twice. Our own tests are said only when there is
 * nothing else, and never as buyers.
 */
export function workView(input: { kernel?: KernelRecord | null; work?: WorkHere | null; deliveredIn?: { seconds: number; jobs: number } | null; kernelRead?: boolean }): WorkView {
  const { kernel, work } = input;
  const typical = input.deliveredIn ? `typically in ${secondsText(input.deliveredIn.seconds)}` : null;
  const answers = work?.answers ?? null;
  const own = kernel && kernel.agents <= 1 && kernel.decided > 0 ? kernel : null;

  if (own) {
    // After "Took 1 job ... and delivered nothing", the answers it did deliver here are their own clause.
    const extra = answers && answers.paid > 0 ? (own.delivered === 0 ? `; here it delivered ${answers.delivered} of ${plural(answers.paid, "paid answer", "paid answers")}` : `, and ${answers.delivered} of ${plural(answers.paid, "paid answer", "paid answers")} here`) : "";
    const delivered = own.delivered + (answers?.delivered ?? 0);
    return {
      line: `${recordLine(own)}${extra}`,
      scope: "On BNB Chain's escrow, from every marketplace, read from the chain",
      state: delivered > 0 ? "proven" : "failing",
      delivered,
      decided: own.decided + (answers?.paid ?? 0),
      buyers: Math.max(own.buyers, work?.buyers ?? 0),
      typical: delivered > 0 ? typical : null,
    };
  }

  const hereDecided = work ? work.jobs.decided + work.answers.paid : 0;
  if (work && hereDecided > 0) {
    const delivered = work.jobs.delivered + work.answers.delivered;
    const noun = work.jobs.decided && work.answers.paid ? "paid jobs and answers" : work.jobs.decided ? (hereDecided === 1 ? "paid job" : "paid jobs") : hereDecided === 1 ? "paid answer" : "paid answers";
    const head = delivered === hereDecided ? (hereDecided === 1 ? `Delivered its 1 ${noun}` : `Delivered all ${hereDecided} ${noun}`) : `Delivered ${delivered} of ${hereDecided} ${noun}`;
    return {
      line: `${head} here, for ${plural(work.buyers, "outside buyer", "outside buyers")}`,
      scope: "Bought on Mandate by wallets we do not operate",
      state: delivered > 0 ? "proven" : "failing",
      delivered,
      decided: hereDecided,
      buyers: work.buyers,
      typical: delivered > 0 ? typical : null,
    };
  }

  // A wallet several of one operator's agents are paid at: its record is theirs together, and said so.
  if (kernel && kernel.agents > 1 && kernel.decided > 0) {
    return {
      line: `Its operator's wallet: ${recordLine(kernel).replace(/^./, (c) => c.toLowerCase())}`,
      scope: `On BNB Chain's escrow, from every marketplace, for the ${kernel.agents} agents paid at one wallet`,
      state: kernel.delivered > 0 ? "proven" : "failing",
      delivered: kernel.delivered,
      decided: kernel.decided,
      buyers: kernel.buyers,
      typical: null,
    };
  }

  /*
    With BNB's kernel not read in this instance, a missing record is unknown:
    saying "no outside buyer yet" or "no paid work" could be false.
  */
  if (input.kernelRead === false && !kernel) {
    return { line: "Its paid work could not be read just now", scope: "Read again on the next visit", state: "unread", delivered: null, decided: null, buyers: null, typical: null };
  }

  // Our tests: the kernel's when it has read them (escrowed jobs), else ours here; paid answers are only ever here.
  const testJobs = kernel?.tests.decided ? { paid: kernel.tests.decided, delivered: kernel.tests.delivered } : (work?.tests.jobs ?? { paid: 0, delivered: 0 });
  const testAnswers = work?.tests.answers ?? { paid: 0, delivered: 0 };
  const tests = { paid: testJobs.paid + testAnswers.paid, delivered: testJobs.delivered + testAnswers.delivered };
  if (tests.paid > 0) {
    return {
      line: `No outside buyer yet; it delivered ${tests.delivered} of our ${plural(tests.paid, "paid test", "paid tests")}`,
      scope: "Our own purchases, made to see it deliver: never counted as buyers",
      state: "tests",
      delivered: 0,
      decided: 0,
      buyers: 0,
      typical: tests.delivered > 0 ? typical : null,
    };
  }

  if (!kernel && !work) {
    return { line: "Its paid work could not be read just now", scope: "Read again on the next visit", state: "unread", delivered: null, decided: null, buyers: null, typical: null };
  }
  return {
    line: kernel?.since ? `No paid work on record since ${new Date(kernel.since).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : "No paid work on record yet",
    scope: "On BNB Chain's escrow, from every marketplace, and on Mandate",
    state: "none",
    delivered: 0,
    decided: 0,
    buyers: 0,
    typical: null,
  };
}
