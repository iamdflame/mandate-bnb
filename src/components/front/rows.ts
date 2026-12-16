/**
 * The board's rows, made on the server from the market's cards: plain data
 * the browser can filter. Price, button and paid record come from the same
 * view of an agent as its card and its page (components/k/AgentCard,
 * lib/view/agent), so the board never says something they do not.
 */

import type { MarketCard } from "@/lib/market/market-api";
import { leadOf } from "@/components/k/AgentCard";
import { workView } from "@/lib/view/agent";
import { answeredAgo, poseOf } from "@/lib/view/state";
import { msText, pctText } from "@/lib/view/format";
import type { Category } from "@/lib/config";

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
  price: string | null;
  per: string | null;
  token: string | null;
  escrow: boolean;
  href: string;
  button: string;
  tryFree: boolean;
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
        price: lead?.price ?? null,
        per: lead?.per ?? null,
        token: lead?.token && lead.token !== lead.price ? lead.token : null,
        escrow: Boolean(lead?.protectedPay),
        href: lead?.href ?? `/agents/${a.tokenId}`,
        button: lead?.kind === "mandate" ? "Hire for a job" : lead?.price ? `Hire ${lead.price}` : "Hire",
        tryFree: a.tryFree !== null,
      };
    });
}
