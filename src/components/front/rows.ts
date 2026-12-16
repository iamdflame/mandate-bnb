/**
 * The board's rows, made on the server from the market's cards: plain data
 * the browser can filter. Price, button and paid record come from the same
 * view of an agent as its card and its page (components/k/AgentCard,
 * lib/view/agent), so the board never says something they do not.
 */

import type { MarketCard } from "@/lib/market/market-api";
import { leadOf } from "@/components/k/AgentCard";
import { workView, type WorkView } from "@/lib/view/agent";
import { answeredAgo, poseOf } from "@/lib/view/state";
import { msText, pctText } from "@/lib/view/format";
import type { Category } from "@/lib/config";
import { LEASH_POLICIES, type LeashSlug } from "@/lib/leash/policy";
import { FRONT_AGENTS } from "@/lib/view/front";

/** Ours that take a leash on a buyer's wallet: token id to the name its leash is granted under. */
const ACTS: ReadonlyMap<string, LeashSlug> = new Map((Object.keys(LEASH_POLICIES) as LeashSlug[]).map((slug) => [FRONT_AGENTS[slug].id, slug]));

export interface BoardRow {
  id: string;
  name: string;
  job: Category | null;
  jobLabel: string | null;
  ours: boolean;
  /** Its own words from its registration: a claim, shown as one. */
  what: string | null;
  /** "answered 2 min ago", or null when it never has. */
  answered: string | null;
  live: boolean;
  /** "Answers 98% of our calls, in 1.2 s" over twenty or more calls; null under that. */
  reply: string | null;
  replyTitle: string | null;
  work: { line: string; scope: string; state: string; typical: string | null } | null;
  /** The same record in a few plain words for a row or a card: "57 paid jobs delivered". */
  proof: Proof;
  price: string | null;
  per: string | null;
  token: string | null;
  escrow: boolean;
  href: string;
  button: string;
  tryFree: boolean;
  /** One of ours that can also act on the buyer's own wallet, on a leash they set (lib/leash/policy); every other hire buys an answer. */
  acts: LeashSlug | null;
}

/** Its paid work in a few words. `good`: delivered for outside buyers; `bad`: they paid and nothing came; `new`: no outside buyer yet; `unread`: not known. */
export interface Proof {
  text: string;
  tone: "good" | "bad" | "new" | "unread";
}

const jobs = (n: number) => `${n} paid ${n === 1 ? "job" : "jobs"}`;

/** A record shared by several of one operator's agents is said to be the operator's, never this agent's own. */
export function proofOf(work: Pick<WorkView, "state" | "delivered" | "decided" | "line">, shared: boolean): Proof {
  const { state, delivered: n, decided: of } = work;
  if (state === "unread" || n === null || of === null) return { text: "Its record could not be read just now", tone: "unread" };
  if (state === "failing") return { text: shared ? `Its operator delivered none of ${jobs(of)}` : `Delivered none of ${jobs(of)}`, tone: "bad" };
  if (state === "proven") {
    if (shared) return { text: `Its operator delivered ${n === of ? jobs(n) : `${n} of ${jobs(of)}`}`, tone: "good" };
    return { text: n === of ? `${jobs(n)} delivered` : `${n} of ${jobs(of)} delivered`, tone: "good" };
  }
  const tests = state === "tests" ? /delivered (\d+) of our (\d+) paid/.exec(work.line) : null;
  if (tests) return { text: `No buyers yet, ${tests[1] !== tests[2] ? `passed ${tests[1]} of our ${tests[2]} paid tests` : tests[1] === "1" ? "passed our paid test" : `passed all ${tests[1]} of our paid tests`}`, tone: "new" };
  return { text: "No paid work yet", tone: "new" };
}

export function boardRows(cards: MarketCard[]): BoardRow[] {
  return cards
    .filter((a) => a.hireable)
    .map((a) => {
      const lead = leadOf(a);
      const work = a.work ?? workView({ kernel: a.record ?? null, work: null, deliveredIn: a.delivers });
      const showWork = work.state !== "unread" && !(a.record && a.record.agents > 1 && work.state === "none");
      return {
        id: a.tokenId,
        name: a.name,
        job: a.job,
        jobLabel: a.jobLabel,
        ours: a.ours,
        what: a.what,
        answered: answeredAgo(a.answeredMinutesAgo),
        live: poseOf(a) === "awake",
        reply: a.reply ? `Answers ${pctText(a.reply.pct)}% of our calls${a.reply.p50Ms !== null ? `, in ${msText(a.reply.p50Ms)}` : ""}` : null,
        replyTitle: a.reply ? `${a.reply.answers.toLocaleString("en-GB")} of ${a.reply.calls.toLocaleString("en-GB")} calls answered over ${a.reply.window} days` : null,
        work: showWork ? { line: work.line, scope: work.scope, state: work.state, typical: work.typical } : null,
        proof: proofOf(work, Boolean(a.record && a.record.agents > 1)),
        price: lead?.price ?? null,
        per: lead?.per ?? null,
        token: lead?.token && lead.token !== lead.price ? lead.token : null,
        escrow: Boolean(lead?.protectedPay),
        href: lead?.href ?? `/agents/${a.tokenId}`,
        button: lead?.kind === "mandate" ? "Hire for a job" : lead?.price ? `Hire ${lead.price}` : "Hire",
        tryFree: a.tryFree !== null,
        acts: a.ours ? (ACTS.get(a.tokenId) ?? null) : null,
      };
    });
}
