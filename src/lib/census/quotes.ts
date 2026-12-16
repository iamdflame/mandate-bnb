/**
 * Prices for escrowed jobs, asked of every seller in turn, whatever its work.
 *
 * This used to be the last step of a census slice: after every probe, inside
 * the same budget, one seller at a time, always in the same order. The probes
 * spent the budget first, so the sellers late in the list were never asked
 * (6 Oct). It runs on its own now: eight at a time, never-asked and stalest
 * first, with its own budget, into its own snapshot ("escrow-quotes"), which
 * every reader overlays on the census's older readings (escrowQuoteMap).
 *
 * Each seller is asked in the forms it may accept (lib/escrow/a2a quoteWith):
 * its card's own example task, our structured task for its job, its name.
 */

import { getAgentIndex } from "@/lib/data/agents";
import { escrowQuoteMap, getProbes } from "@/lib/data/probes";
import { loadedLive, snapshot, store, warm } from "@/lib/data/snapshots";
import { readRegistryEntry } from "@/lib/sources/registry";
import { escrowSeller, quoteWith, type EscrowQuote } from "@/lib/escrow/a2a";
import { attributed, contractTask, taskFor } from "@/lib/escrow/task";
import { HOT_WINDOW_MS } from "./hot";
import { OTHER_FIRST } from "./run";
import { DEMO_ADDRESS } from "@/lib/demo";
import { warmRegistry } from "@/lib/registry/tail";
import { withTimeout } from "@/lib/cache";
import { quoteSigners } from "@/lib/escrow/signers";
import { poolNow } from "@/lib/house/services";

const CONCURRENCY = 8;
/** An agent whose cards were read and sell no escrowed job is asked again after this long, not every round: most agents are not sellers, and the sellers' prices go stale first. */
export const NOT_A_SELLER_MS = 20 * 3_600_000;

/**
 * Whom to ask: every agent under a job whose registration says A2A, and every
 * agent of any work that answered us in an agent protocol in the last day.
 * Until 16 Dec only the first were asked, so a security or research agent that
 * sells through BNB's escrow had no price here and could not be hired
 * (Touchstone, Pokter Facts, Redcell, Bubble), and neither could Agent Souk's
 * Health Guard, whose registration is itself an A2A card and so does not say
 * "A2A". escrowSeller reads the card either way, and answers null for one
 * that sells nothing. Pure, for tests.
 */
export function askWhom<T extends { tokenId: string; category: unknown; protocols: string[] }>(agents: T[], answeredLately: (id: string) => boolean, notSeller: Record<string, string>, now = Date.now()): T[] {
  return agents.filter((a) => {
    // One that says it speaks A2A under a job is asked every round, as ever.
    if (a.category && a.protocols.some((p) => /^a2a$/i.test(p))) return true;
    const said = notSeller[a.tokenId];
    if (said && now - Date.parse(said) < NOT_A_SELLER_MS) return false;
    return answeredLately(a.tokenId);
  });
}

export async function refreshEscrowQuotes(opts: { budgetMs: number; only?: string[] }): Promise<string> {
  const started = Date.now();
  // The price of BNB now, read once a run, for the bounds of a grid seller's sample task.
  let bnb: Promise<number | null> | null = null;
  const bnbPrice = () => (bnb ??= poolNow().then((p) => p.usdtPerBnb, () => null));
  await Promise.all([warm(["probe", "escrow-quotes", "escrow-asked", "escrow-none"]), warmRegistry().catch(() => undefined)]);
  // This run merges into the stored prices and saves them whole: only on top of the live ones.
  if (!(await loadedLive("escrow-quotes")) || !(await loadedLive("escrow-asked"))) return "the stored prices are not loaded on this instance; not saving over them";
  // When each seller was last asked, answered or not, so one that never answers does not keep its place at the front.
  const lastAsked: Record<string, string> = { ...((snapshot<Record<string, string>>("escrow-asked")?.payload as Record<string, string> | undefined) ?? {}) };
  const quotes: Record<string, EscrowQuote> = { ...((snapshot<Record<string, EscrowQuote>>("escrow-quotes")?.payload as Record<string, EscrowQuote> | undefined) ?? {}) };
  const known = escrowQuoteMap();
  // Agents whose cards were read and sell no escrowed job, and when: a finding about them, kept apart from a read that failed.
  const notSeller: Record<string, string> = { ...((snapshot<Record<string, string>>("escrow-none")?.payload as Record<string, string> | undefined) ?? {}) };
  const answeredAt = new Map(getProbes().results.map((r) => [r.tokenId, r.protocol === "http" ? null : ((r as { lastAnsweredAt?: string }).lastAnsweredAt ?? (r.answered ? r.at : null))]));
  const lately = (id: string) => {
    const t = answeredAt.get(id);
    return Boolean(t) && started - Date.parse(t!) < HOT_WINDOW_MS;
  };
  const sellers = askWhom(getAgentIndex().agents, lately, opts.only ? {} : notSeller, started);
  const askedAt = (id: string) => lastAsked[id] ?? quotes[id]?.askedAt ?? known[id]?.askedAt ?? "";
  // Among agents never asked, the ones a sweep found selling first, then the newest registrations: BNB's escrow is recent, and so are most that sell through it.
  const headStart = (id: string) => Number(OTHER_FIRST.has(id));
  // `only`: these sellers now, whatever their turn, after a change that alters how their quotes read.
  const queue = [...sellers].filter((a) => !opts.only || opts.only.includes(a.tokenId)).sort((a, b) => askedAt(a.tokenId).localeCompare(askedAt(b.tokenId)) || headStart(b.tokenId) - headStart(a.tokenId) || Number(b.tokenId) - Number(a.tokenId));

  let asked = 0;
  let priced = 0;
  let declined = 0;
  let failed = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (;;) {
        if (Date.now() - started > opts.budgetMs - 3_000) return;
        const a = queue.shift();
        if (!a) return;
        lastAsked[a.tokenId] = new Date().toISOString();
        const e = await withTimeout(readRegistryEntry(a.tokenId).catch(() => null), 10_000);
        if (!e) continue;
        const seller = await escrowSeller(e.services).catch(() => undefined);
        if (seller === undefined) continue; // Our read failed; the last quote stands.
        if (seller === null) {
          // Its cards were read and none sells escrowed jobs. One that had a price is asked again next round first: a card served wrong once is not a seller gone for a day.
          if (!quotes[a.tokenId]) notSeller[a.tokenId] = new Date().toISOString();
          delete quotes[a.tokenId];
          continue;
        }
        delete notSeller[a.tokenId];
        const signers = await quoteSigners(a.tokenId, e).catch(() => null);
        if (!signers) {
          // Its wallets could not be read: the last price stands, and it waits its turn again.
          failed += 1;
          if (quotes[a.tokenId]) quotes[a.tokenId] = { ...quotes[a.tokenId]!, askedAt: new Date().toISOString() };
          continue;
        }
        // A grid seller is asked with both price bounds around the price now, as the free try asks: without them Lattice declined to price (9 Dec).
        const structured = taskFor(a.category ?? null, a.name ?? `Agent ${a.tokenId}`, { wallet: DEMO_ADDRESS }, { bnbUsd: a.category === "grid-trading" ? await bnbPrice() : null });
        asked += 1;
        const q = await withTimeout(
          quoteWith(seller, { structured, plain: a.name ?? `Agent ${a.tokenId}`, contract: a.category ? undefined : contractTask(), mark: attributed }, { signers }).catch(() => null),
          30_000,
        );
        if (!q) {
          failed += 1;
          // A seller that did not answer keeps its last price, marked as asked so the next one gets its turn.
          if (quotes[a.tokenId]) quotes[a.tokenId] = { ...quotes[a.tokenId]!, askedAt: new Date().toISOString() };
          continue;
        }
        quotes[a.tokenId] = q;
        if (q.declined) declined += 1;
        else if (!q.unpayable) priced += 1;
      }
    }),
  );
  await Promise.all([store("escrow-quotes", quotes), store("escrow-asked", lastAsked), store("escrow-none", notSeller)]);
  return `${sellers.length} to ask, ${Object.keys(notSeller).length} known not to sell; asked ${asked}: ${priced} priced, ${declined} turned our sample tasks down, ${failed} did not answer`;
}
