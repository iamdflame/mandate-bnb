import AppShell from "@/components/v2/shell/AppShell";
import AskBoard, { type AskAgent } from "@/components/ask/AskBoard";
import { CATEGORIES, CATEGORY_LABEL, type Category } from "@/lib/config";
import { FOUNDERS } from "@/components/builders/house";
import { live } from "@/lib/data/live";
import { warm } from "@/lib/data/snapshots";
import { ASK_MAX, askLineup } from "@/lib/market/ask";
import { freeLine } from "@/lib/market/ask-terms";
import { DEMO_ADDRESS } from "@/lib/demo";

const SEEDS = Object.fromEntries(FOUNDERS.map((f) => [f.job, f.id])) as Record<Category, string>;

/**
 * Ask every agent: the agents that answer a job free, lined up, and one
 * question put to all of them at once (components/ask/AskBoard, /api/ask).
 * The lineup is the census's reading when the page was made; the ask itself
 * reads it again, so a page a minute old still asks the agents answering now.
 */
export default async function AskPage({ job }: { job: Category }) {
  await live();
  await warm(["probe", "escrow-quotes"]);
  // The lineup and both counts from one reading, so the count here and /agents' Try free tab never disagree unexplained.
  const { asked: by, counts } = await askLineup();
  const jobs = Object.fromEntries(
    CATEGORIES.map((c) => [
      c,
      by[c].map(
        (a): AskAgent => ({
          tokenId: a.tokenId,
          name: a.name,
          ours: a.ours,
          price: a.price,
          priceUsd: a.priceUsd,
          reply: a.reply ? { pct: a.reply.pct, calls: a.reply.calls, p50Ms: a.reply.p50Ms } : null,
          rating: a.rating ?? null,
          answeredMinutesAgo: a.answeredMinutesAgo,
          hireable: a.hireable,
          checked: a.checked,
          hire: a.hire.replace(/^https?:\/\/[^/]+/, ""),
        }),
      ),
    ]),
  ) as Record<Category, AskAgent[]>;
  return (
    <AppShell>
      <AskBoard jobs={jobs} labels={CATEGORY_LABEL} initial={job} demo={DEMO_ADDRESS} seeds={SEEDS} free={freeLine(counts, ASK_MAX)} />
    </AppShell>
  );
}
