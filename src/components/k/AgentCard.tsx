import Link from "next/link";
import { Star } from "lucide-react";
import Agent from "@/components/characters/Agent";
import { answeredAgo, poseOf } from "@/lib/view/state";
import { priceUsd } from "@/components/x/Price";
import type { MarketCard } from "@/lib/market/market-api";
import { recordDetail, recordLine } from "@/lib/view/record";

/** The token amount as quoted, with $U written one way: sellers' quotes said "U" and ours "$U" (9 Dec). */
const exact = (label: string) => label.replace(/(\d)\s+U$/, "$1 $U");

/**
 * One agent in the market's own template: its face, its words, its price, and
 * how recently it answered. Every agent on the site is shown with this card,
 * so agents from many builders read as one shelf and differ only by what is
 * true of them. Styles: src/styles/agents.css.
 */
export default function AgentCard({ a, i = 0, slot = "card" }: { a: Pick<MarketCard, "tokenId" | "name" | "job" | "jobLabel" | "ours" | "hireable" | "price" | "priceUsd" | "whyNot" | "checked" | "delivers" | "answeredMinutesAgo" | "what" | "reply"> & Partial<Pick<MarketCard, "rating" | "record">>; i?: number; slot?: string }) {
  const pose = poseOf(a);
  return (
    // An article, not one big link: the name's link covers the card, and the two actions sit above it (docs/frontendprompt.md 5).
    <article className="k-agent" data-job={a.job ?? undefined} style={{ ["--i" as string]: i }}>
      <span className="k-agent__art" aria-hidden="true">
        <Agent job={a.job} seed={a.tokenId} house={a.ours} size={112} state={pose} slot={slot} />
      </span>
      <span className="k-agent__body">
        <span className="k-agent__top">
          <span className="k-agent__job">{a.jobLabel}</span>
          {a.ours ? <span className="k-tag k-tag--ours">Ours</span> : null}
        </span>
        <Link href={`/agents/${a.tokenId}`} className="k-agent__name k-agent__link">
          {a.name}
        </Link>
        {a.what ? <span className="k-agent__what">{a.what}</span> : null}
        <span className="k-agent__facts">
          {/* Dollars large, the exact quote beneath, as the agent page shows it: the card said "0.05 USD1" where the page said "$0.05" (9 Dec). */}
          <span className="k-agent__price k-num">
            {!a.hireable ? (
              (a.whyNot?.short ?? "Not hireable now")
            ) : typeof a.priceUsd === "number" ? (
              <>
                {priceUsd(a.priceUsd)}
                {a.price ? <small className="k-agent__exact">{exact(a.price)}</small> : null}
              </>
            ) : (
              (a.price ? exact(a.price) : "No price")
            )}
          </span>
          {a.rating ? (
            <span className="k-agent__rated" title={a.rating.count === 1 ? "One rating on BNB Chain's reputation registry, from a buyer who paid it for a job" : `The average of ${a.rating.count} ratings on BNB Chain's reputation registry, each from a buyer who paid it for a job`}>
              <Star size={13} aria-hidden="true" />
              <span className="k-num">{a.rating.stars.toFixed(1)}</span>
              <span>
                from {a.rating.count} {a.rating.count === 1 ? "buyer" : "buyers"} who paid
              </span>
            </span>
          ) : null}
          {a.record && a.record.agents <= 1 ? (
            <span className="k-agent__record k-num" title={recordDetail(a.record)}>
              {recordLine(a.record)}
            </span>
          ) : null}
          {a.reply ? (
            <span className="k-agent__reply k-num" title={`${a.reply.answers.toLocaleString("en-GB")} of ${a.reply.calls.toLocaleString("en-GB")} calls answered over ${a.reply.window} days`}>
              Answers {a.reply.pct >= 99.95 ? "100" : a.reply.pct.toFixed(a.reply.pct >= 99 ? 1 : 0)}% of our calls
              {a.reply.p50Ms !== null ? `, in ${a.reply.p50Ms < 1000 ? `${a.reply.p50Ms} ms` : `${(a.reply.p50Ms / 1000).toFixed(1)} s`}` : ""}
            </span>
          ) : null}
          <span className="k-agent__meta">
            {a.delivers ? (
              <span className="k-num">delivers in {a.delivers.seconds < 60 ? `${a.delivers.seconds} s` : `${Math.round(a.delivers.seconds / 60)} min`}</span>
            ) : (
              <span>no delivery yet</span>
            )}
            <span className="k-state">
              <span className={`k-dot ${pose === "awake" ? "k-dot--live" : pose === "ready" ? "k-dot--ready" : pose === "failed" || pose === "graveyard" ? "k-dot--err" : ""}`} aria-hidden="true" />
              {answeredAgo(a.answeredMinutesAgo) ?? "not answering"}
            </span>
          </span>
        </span>
        <span className="k-agent__acts">
          <Link href={`/agents/${a.tokenId}`} className="k-btn k-btn--sm k-btn--ghost" tabIndex={-1} aria-hidden="true">
            View agent
          </Link>
          {a.hireable ? (
            <Link href={`/agents/${a.tokenId}#call`} className="k-btn k-btn--sm k-btn--primary" aria-label={`Use ${a.name} now`}>
              Use now
            </Link>
          ) : null}
        </span>
      </span>
    </article>
  );
}
