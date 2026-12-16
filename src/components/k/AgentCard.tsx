import Link from "next/link";
import { Star } from "lucide-react";
import Agent from "@/components/characters/Agent";
import { answeredAgo, poseOf } from "@/lib/view/state";
import type { MarketCard } from "@/lib/market/market-api";
import { recordDetail } from "@/lib/view/record";
import { msText, pctText } from "@/lib/view/format";
import { payOptions, usdText, workView, type PayOption } from "@/lib/view/agent";

export type CardIn = Pick<MarketCard, "tokenId" | "name" | "job" | "jobLabel" | "ours" | "hireable" | "price" | "priceUsd" | "whyNot" | "checked" | "delivers" | "answeredMinutesAgo" | "what" | "reply"> &
  Partial<Pick<MarketCard, "rating" | "record" | "offers" | "work" | "how">>;

/**
 * The option the card's price and button stand for: the API's lead offer, or
 * for a capture made before offers were served, one rebuilt from its price.
 */
export function leadOf(a: CardIn): PayOption | null {
  if (a.offers?.length) return a.offers[0]!;
  if (!a.hireable) return null;
  const escrow = a.how?.[0] === "escrow";
  const usd = typeof a.priceUsd === "number" ? a.priceUsd : null;
  if (a.how?.[0] === "mandate") return payOptions(a.tokenId, [{ kind: "mandate" }], null)[0]!;
  return {
    kind: escrow ? "escrow" : "x402",
    usd,
    price: usd !== null ? usdText(usd) : a.price,
    token: a.price,
    per: escrow ? "a job" : "an answer",
    how: escrow ? "held in escrow until it delivers" : "one signature",
    protectedPay: escrow,
    hash: escrow ? "#escrow" : "#answer",
    href: `/agents/${a.tokenId}${escrow ? "#escrow" : "#answer"}`,
  };
}

/**
 * One agent in the market's own template: its face, its words, its price, and
 * how recently it answered. Every agent on the site is shown with this card,
 * so agents from many builders read as one shelf and differ only by what is
 * true of them. Styles: src/styles/agents.css.
 *
 * Its price, its paid work and its button come from the one view of an agent
 * (lib/view/agent), so they say what its page and the hire drawer say: the
 * button names the price it opens on (13 Dec).
 */
export default function AgentCard({ a, i = 0, slot = "card" }: { a: CardIn; i?: number; slot?: string }) {
  const pose = poseOf(a);
  const lead = leadOf(a);
  const work = a.work ?? workView({ kernel: a.record ?? null, work: null, deliveredIn: a.delivers });
  const showWork = work.state !== "unread" && !(a.record && a.record.agents > 1 && work.state === "none");
  return (
    // An article, not one big link: the name's link covers the card, and the action sits above it.
    <article className="k-agent" data-job={a.job ?? undefined} style={{ ["--i" as string]: i }}>
      <span className="k-agent__art" aria-hidden="true">
        <Agent job={a.job} seed={a.tokenId} house={a.ours} size={112} state={pose} slot={slot} />
      </span>
      <span className="k-agent__body">
        <span className="k-agent__top">
          <span className="k-agent__job">{a.jobLabel}</span>
          {a.ours ? <span className="k-tag k-tag--ours">Ours</span> : null}
        </span>
        {/* A heading, so a screen reader can move card to card (R1b rank 50). */}
        <h3 className="k-agent__h">
          <Link href={`/agents/${a.tokenId}`} className="k-agent__name k-agent__link">
            {a.name}
          </Link>
        </h3>
        {a.what ? <span className="k-agent__what">{a.what}</span> : null}
        <span className="k-agent__facts">
          {/* Dollars large, what one payment buys beside them, the exact token and how it is held beneath. */}
          <span className="k-agent__price k-num">
            {!a.hireable ? (
              <span className="k-agent__not">{a.whyNot?.short ?? "Not hireable now"}</span>
            ) : lead && lead.price ? (
              <>
                {lead.price}
                {lead.per ? <span className="k-agent__per">{lead.per}</span> : null}
                {lead.token && lead.token !== lead.price ? (
                  <small className="k-agent__exact">
                    {lead.token}
                    {lead.protectedPay ? ", held in escrow until it delivers" : ""}
                  </small>
                ) : null}
              </>
            ) : lead?.kind === "mandate" ? (
              <span className="k-agent__per">A job with your capital</span>
            ) : (
              "No price"
            )}
          </span>
          {showWork ? (
            <span className="k-agent__record" title={a.record ? recordDetail(a.record) : work.scope} data-state={work.state}>
              {work.line}
              {work.typical ? <span className="k-agent__typical">, {work.typical}</span> : null}
            </span>
          ) : null}
          {a.rating ? (
            <span className="k-agent__rated" title={a.rating.count === 1 ? "One rating on BNB Chain's reputation registry, from a buyer who paid it for a job" : `The average of ${a.rating.count} ratings on BNB Chain's reputation registry, each from a buyer who paid it for a job`}>
              <Star size={13} aria-hidden="true" />
              <span className="k-num">{a.rating.stars.toFixed(1)}</span>
              <span>
                from {a.rating.count} {a.rating.count === 1 ? "buyer" : "buyers"} who paid
              </span>
            </span>
          ) : null}
          {a.reply ? (
            <span className="k-agent__reply k-num" title={`${a.reply.answers.toLocaleString("en-GB")} of ${a.reply.calls.toLocaleString("en-GB")} calls answered over ${a.reply.window} days`}>
              Answers {pctText(a.reply.pct)}% of our calls
              {a.reply.p50Ms !== null ? `, in ${msText(a.reply.p50Ms)}` : ""}
            </span>
          ) : null}
          <span className="k-agent__meta">
            <span className="k-state">
              <span className={`k-dot ${pose === "awake" ? "k-dot--live" : pose === "ready" ? "k-dot--ready" : pose === "failed" || pose === "graveyard" ? "k-dot--err" : ""}`} aria-hidden="true" />
              {answeredAgo(a.answeredMinutesAgo) ?? "not answering"}
            </span>
          </span>
        </span>
        {a.hireable && lead ? (
          <span className="k-agent__acts">
            {/* A secondary action: the page has one primary. It opens the drawer on the option its price names. */}
            {/* The name starts with the words on the button, then says whom (WCAG 2.5.3, label in name): a voice user says what they see. */}
            <Link href={lead.href} className="k-btn k-btn--sm">
              {lead.kind === "mandate" ? "Hire for a job" : lead.price ? `Hire ${lead.price}` : "Hire"}
              <span className="k-sr">{`: ${a.name}${lead.price && lead.per ? `, ${lead.per}` : ""}`}</span>
            </Link>
          </span>
        ) : null}
      </span>
    </article>
  );
}
