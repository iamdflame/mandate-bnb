/**
 * The marketplace query: every filter and sort, defined once.
 *
 * The catalogue page, the home page shelves and the category pages all ask
 * the same questions of the same listings. They used to answer them in three
 * places, which is how a tile ends up advertising a count its own page cannot
 * reproduce. Here the filters live in the URL (so the list is server-rendered
 * and every view is a shareable link), and the counts come from the same
 * predicates the list uses.
 *
 * Nothing here scores an agent. "Recommended" is an order built from facts we
 * checked, and the rule is written out in RECOMMENDED_RULE so the page can say
 * it next to the sort control.
 */

import { CATEGORIES, type Category } from "@/lib/config";
import type { Listing } from "@/lib/market/listing";
import { hirePath, primaryRail, type HireVerdict } from "@/lib/market/hire-law";
import { isOurs } from "@/lib/market/judge";
import { assayFor } from "@/lib/market/assays";
import { intentOf, type Intent } from "@/lib/market/intent";
import { SPONSORED } from "@/lib/market/sponsored-targets";
import { kernelRecordFor, kernelRecordsRead, outsideDelivered } from "@/lib/escrow/kernel-record";
import { houseSlug } from "@/lib/market/performance";
import { workView, type WorkView } from "@/lib/view/agent";

export type Sort = "recommended" | "recent" | "fastest" | "price" | "activity" | "evidence" | "newest";

/*
  Every sort says what it orders by, because "recommended" with no reason is
  a score in disguise. "Recently active" is the most recent answer to our own
  call; "most activity" is paid work delivered, then reviews, then mandates.
*/
export const SORTS: { id: Sort; label: string; how: string }[] = [
  { id: "recommended", label: "Recommended", how: "Hireable now first, then those that have delivered a paid job for a buyer outside MANDATE (read from BNB's escrow), then passed MANDATE checks, then reachable, priced on a rail we can pay, how clearly it matches the job, and past hires. Agents whose last paid work failed come last. Our own agents never outrank an equal agent we do not run." },
  { id: "recent", label: "Recently active", how: "Answered our most recent check first." },
  { id: "fastest", label: "Fastest", how: "Quickest answer to our last call. Agents that did not answer come last." },
  { id: "price", label: "Lowest price", how: "Cheapest price to hire, in dollars, as each card shows it. Agents without one come last." },
  { id: "activity", label: "Most activity", how: "Paid work delivered through this marketplace, then registry reviews, then mandates held." },
  { id: "evidence", label: "Most evidence", how: "Most checks proven against the chain, then settled work." },
  { id: "newest", label: "Newest", how: "Most recently registered on ERC-8004." },
];

export const RECOMMENDED_RULE =
  "Hireable now first, then those that have delivered a paid job for a buyer outside MANDATE (read from BNB's escrow), then passed MANDATE checks, then reachable, priced on a rail we can pay, how clearly it matches the job, and past hires. Agents whose last paid work failed come last. Our own agents never outrank an equal agent we do not run, and no row of four carries more than one of ours while an agent we do not run of the same standing is left to fill it.";

/**
 * The marketplace's four doors. It opens on what can be hired, because a
 * shelf that leads with agents nobody can pay is a shop that looks closed:
 * on 3 October twelve of the first sixteen cards could not be hired. Every
 * agent is still one tab away under All.
 */
export type View = "ready" | "free" | "checked" | "all";
export const VIEWS: { id: View; label: string; short: string }[] = [
  { id: "ready", label: "Ready to hire", short: "Ready to hire" },
  { id: "free", label: "Try free", short: "Try free" },
  { id: "checked", label: "Passed MANDATE checks", short: "Checked" },
  { id: "all", label: "All agents", short: "All" },
];
/** A search looks everywhere (hireable first); a plain visit opens on what can be hired. */
export const defaultView = (q: Pick<Query, "q">): View => (q.q.trim() ? "all" : "ready");

export const PAGE = 24;

export interface Query {
  category: Category | null;
  /** Work outside the four jobs (security checks, research, evidence): agents filed under none of them (lib/market/listing). */
  other: boolean;
  q: string;
  sort: Sort;
  n: number;
  /** The tab. */
  view: View;
  // availability
  hireable: boolean;
  live: boolean;
  fresh: boolean;
  /** One registration per product: copies of the same card collapse onto the earliest. */
  unique: boolean;
  // trust
  /** Its answer matched our own chain reading in MANDATE's conformance checks. */
  checked: boolean;
  capable: boolean;
  assayed: boolean;
  reviewed: boolean;
  settled: boolean;
  // pricing
  priced: boolean;
  max: number | null;
  // protocol and execution
  proto: string | null;
  /** How you pay, as the card's options name it: a paid answer, an escrowed ERC-8183 job, or a job with capital here (/jobs links to "job"). */
  rail: "x402" | "escrow" | "job" | null;
}

export const EMPTY: Query = {
  category: null,
  other: false,
  q: "",
  sort: "recommended",
  n: PAGE,
  // Code that asks the catalogue a question sees everything; the page picks its own default.
  view: "all",
  hireable: false,
  live: false,
  fresh: false,
  unique: false,
  checked: false,
  capable: false,
  assayed: false,
  reviewed: false,
  settled: false,
  priced: false,
  max: null,
  proto: null,
  rail: null,
};

type Params = Record<string, string | string[] | undefined>;

export function parseQuery(sp: Params): Query {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const flag = (k: string) => one(k) === "1";
  const cat = one("category");
  const sort = one("sort");
  const max = Number(one("max"));
  const rail = one("rail");
  const q = (one("q") ?? "").slice(0, 100);
  const view = one("view");
  return {
    category: CATEGORIES.includes(cat as Category) ? (cat as Category) : null,
    other: !CATEGORIES.includes(cat as Category) && flag("other"),
    q,
    // "hireable=1" is the old name for the Ready tab, and every link that still says it lands there.
    view: VIEWS.some((v) => v.id === view) ? (view as View) : flag("hireable") ? "ready" : defaultView({ q }),
    // "checks" was the old default sort's name; it maps onto the same order.
    sort: SORTS.some((s) => s.id === sort) ? (sort as Sort) : "recommended",
    n: Math.min(400, Math.max(PAGE, Number(one("n")) || PAGE)),
    // Folded into the Ready tab; kept on the query for code that asks for it directly.
    hireable: false,
    live: flag("live"),
    fresh: flag("fresh"),
    unique: flag("unique"),
    checked: flag("checked"),
    capable: flag("capable"),
    assayed: flag("assayed"),
    reviewed: flag("reviewed"),
    settled: flag("settled"),
    priced: flag("priced"),
    max: max === 0.05 || max === 0.1 ? max : null,
    proto: one("proto")?.slice(0, 40) ?? null,
    rail: rail === "x402" || rail === "escrow" || rail === "job" ? rail : null,
  };
}

/** A link to this view with some filters changed. Every control is one of these. */
export function hrefFor(q: Query, patch: Partial<Query>, base = "/agents"): string {
  const next = { ...q, ...patch };
  const p = new URLSearchParams();
  if (next.category) p.set("category", next.category);
  if (next.q) p.set("q", next.q);
  if (next.view !== defaultView(next)) p.set("view", next.view);
  for (const k of ["other", "hireable", "live", "fresh", "unique", "checked", "capable", "assayed", "reviewed", "settled", "priced"] as const) if (next[k]) p.set(k, "1");
  if (next.max) p.set("max", String(next.max));
  if (next.proto) p.set("proto", next.proto);
  if (next.rail) p.set("rail", next.rail);
  if (next.sort !== "recommended") p.set("sort", next.sort);
  if (next.n !== PAGE) p.set("n", String(next.n));
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

const DAY = 24 * 3600 * 1000;

/** Each filter as a predicate, so counts and results can never disagree. */
export const PRED = {
  hireable: (l: Listing) => hirePath(l).ok,
  live: (l: Listing) => l.liveness === "live",
  fresh: (l: Listing) => Boolean(l.probe?.at && Date.now() - Date.parse(l.probe.at) < DAY),
  unique: (l: Listing) => l.firstOfProduct,
  checked: (l: Listing) => l.checked?.verdict === "pass",
  capable: (l: Listing) => assayFor(l.tokenId)?.results.find((r) => r.id === "capability")?.verdict === "pass",
  // Every indexed agent has been assayed, so "assayed" alone filters nothing.
  // This is the useful version: it passed at least half of the checks that
  // apply to it, the same bar the trust timeline uses for "Verified".
  assayed: (l: Listing) => {
    const r = assayFor(l.tokenId);
    if (!r) return false;
    const applicable = r.results.filter((x) => !x.notApplicable);
    return applicable.length > 0 && applicable.filter((x) => x.verdict === "pass").length >= Math.ceil(applicable.length / 2);
  },
  reviewed: (l: Listing) => l.reviews > 0,
  /*
    The filters below say what the cards say, from the same hire law and the
    same paid-work line. They used to count other things under the cards'
    words: "Escrowed job (ERC-8183) 3" counted jobs with capital (the "job"
    rail, still /jobs' link) while most ready cards offered an escrowed job,
    "Has settled history 27" counted our own paid tests the cards call "no
    outside buyer yet", and "Per answer" counted agents that only declared a
    price (13 Dec).
  */
  // Its card's paid work: delivered for buyers outside MANDATE (lib/view/agent workView "proven").
  settled: (l: Listing) => workOf(l).state === "proven",
  // A price read from its own 402, hireable or not: the funnel's "can be paid here" stage.
  priced: (l: Listing) => Boolean(l.quote),
  // Its card shows a price we can pay: hireable, leading with an escrowed job or a paid answer.
  payable: (l: Listing) => {
    const r = primaryRail(hirePath(l));
    return r?.kind === "escrow" || r?.kind === "x402";
  },
  // A paid answer the hire law offers (x402), as the card's options list it.
  x402: (l: Listing) => hirePath(l).rails.some((r) => r.kind === "x402"),
  // An escrowed ERC-8183 job the hire law offers, as the card's options list it.
  escrowed: (l: Listing) => hirePath(l).rails.some((r) => r.kind === "escrow"),
  // A job with capital in this market (MandateMarket): /jobs and the funnel.
  job: (l: Listing) => hirePath(l).rails.some((r) => r.kind === "mandate"),
  tryFree: (l: Listing) => tryFreeKind(l) !== null,
  // What /ask puts its question to: a free answer that costs nobody anything (ours, or a seller's own).
  askable: (l: Listing) => {
    const k = tryFreeKind(l);
    return k === "house" || k === "sdk";
  },
} as const;

/**
 * Whether a buyer can try it before paying, and how: we pay for a call to it
 * (sponsored), it is one of ours (its own service answers free), or it is an
 * outside seller on BNB's SDK whose free call gave our last check its work.
 * The drawer offers exactly these (components/x/offer).
 */
export function tryFreeKind(l: Listing, v: HireVerdict = hirePath(l)): "sponsored" | "house" | "sdk" | null {
  if (!v.ok) return null;
  if (SPONSORED[l.tokenId]) return "sponsored";
  const escrow = v.rails.some((r) => r.kind === "escrow");
  if (escrow && houseSlug(l.tokenId)) return "house";
  if (escrow && !houseSlug(l.tokenId) && l.escrowQuote?.kind === "sdk" && freeAnswers(l.checked)) return "sdk";
  return null;
}

/**
 * Whether an outside seller's free call gave real work at our last check
 * (lib/conformance/run freeWork), so "Try free" shows an answer. Brinkwatch
 * was offered it while its free call returned only how to fund a job (13 Dec).
 * Never checked is not offered: we do not know it answers. A summary written
 * before the check recorded this holds the verdict alone, and is read by the
 * old rule until the next hourly pass rewrites it.
 */
export function freeAnswers(c: Listing["checked"] | undefined): boolean {
  if (!c) return false;
  return c.free ?? c.verdict !== "unreadable";
}

/** What hiring it costs in dollars, on the rail Hire uses: an escrowed job's $U budget, else its per-call price. */
export function hirePriceUsd(l: Listing, v: HireVerdict = hirePath(l)): number | null {
  const r = primaryRail(v);
  if (r?.kind === "escrow") return Number(r.wei) / 1e18;
  return l.usdPrice;
}

/** The dollar price its card shows, which only a hireable card shows; null otherwise. */
export function cardPriceUsd(l: Listing, v: HireVerdict = hirePath(l)): number | null {
  return v.ok ? hirePriceUsd(l, v) : null;
}

/** The price filters: its card's price is at most `max` dollars. */
export const underPrice = (l: Listing, max: number): boolean => {
  const p = cardPriceUsd(l);
  return p !== null && p <= max;
};

/** Its paid work in one line, as its card and every surface state it (lib/view/agent). */
export function workOf(l: Listing): WorkView {
  const kernel = l.kernel ?? kernelRecordFor(l.tokenId, l.escrowQuote?.provider);
  return workView({ kernel, work: l.work ?? null, deliveredIn: l.deliveredIn ?? null, kernelRead: kernelRecordsRead() });
}

/** Failures on record, which sink an agent below every other one we cannot hire. */
const FAILED = new Set(["Took payment, returned an error", "Refused a correct payment", "Missed an escrowed job"]);

export interface Result {
  shown: Listing[];
  /** Set when the text matched nothing literally but the words meant a job. */
  intent: Intent | null;
  /** Whether the intent widened the search beyond literal matches. */
  intentUsed: boolean;
}

export function applyQuery(all: Listing[], q: Query): Result {
  const needle = q.q.trim().toLowerCase();
  const intent = needle ? intentOf(needle) : null;

  // One hire verdict per agent per question: the sort compares thousands of pairs.
  const verdicts = new Map<Listing, HireVerdict>();
  const verdict = (l: Listing) => verdicts.get(l) ?? verdicts.set(l, hirePath(l)).get(l)!;
  const standing = (l: Listing) => (verdict(l).ok ? 2 : FAILED.has(verdict(l).short ?? "") ? 0 : 1);

  const base = all.filter((l) => {
    if (q.category && l.category !== q.category) return false;
    if (q.other && l.category !== null) return false;
    if (q.view === "ready" && !verdict(l).ok) return false;
    if (q.view === "free" && tryFreeKind(l, verdict(l)) === null) return false;
    if (q.view === "checked" && !PRED.checked(l)) return false;
    if (q.hireable && !verdict(l).ok) return false;
    if (q.live && !PRED.live(l)) return false;
    if (q.fresh && !PRED.fresh(l)) return false;
    if (q.unique && !PRED.unique(l)) return false;
    if (q.checked && !PRED.checked(l)) return false;
    if (q.capable && !PRED.capable(l)) return false;
    if (q.assayed && !PRED.assayed(l)) return false;
    if (q.reviewed && !PRED.reviewed(l)) return false;
    if (q.settled && !PRED.settled(l)) return false;
    if (q.priced && !PRED.payable(l)) return false;
    if (q.max !== null && !underPrice(l, q.max)) return false;
    if (q.proto && !l.protocols.some((p) => p.trim().toLowerCase() === q.proto!.trim().toLowerCase())) return false;
    if (q.rail === "x402" && !PRED.x402(l)) return false;
    if (q.rail === "escrow" && !PRED.escrowed(l)) return false;
    if (q.rail === "job" && !PRED.job(l)) return false;
    return true;
  });

  const ours = (l: Listing) => Number(isOurs(l));
  const cmp: Record<Sort, (a: Listing, b: Listing) => number> = {
    recommended: (a, b) =>
      standing(b) - standing(a) ||
      // A receipt from a stranger: delivered paid work for a buyer that is neither the seller nor us.
      Number(outsideDelivered(b.kernel) > 0) - Number(outsideDelivered(a.kernel) > 0) ||
      Number(PRED.checked(b)) - Number(PRED.checked(a)) ||
      b.readiness - a.readiness ||
      ours(a) - ours(b) ||
      b.confidence - a.confidence,
    // Agents that answered come first in both of these; a silent one has no speed.
    fastest: (a, b) =>
      Number(!a.probe?.answered) - Number(!b.probe?.answered) ||
      (a.probe?.latencyMs ?? 9e9) - (b.probe?.latencyMs ?? 9e9),
    // The price its card shows, so the order reads right down the page.
    price: (a, b) => (cardPriceUsd(a, verdict(a)) ?? 9e9) - (cardPriceUsd(b, verdict(b)) ?? 9e9) || b.readiness - a.readiness,
    evidence: (a, b) => (b.checksPassed ?? -1) - (a.checksPassed ?? -1) || b.settled - a.settled || b.reviews - a.reviews,
    recent: (a, b) =>
      Number(!a.probe?.answered) - Number(!b.probe?.answered) || Date.parse(b.probe?.at ?? "0") - Date.parse(a.probe?.at ?? "0"),
    activity: (a, b) => b.settled - a.settled || b.reviews - a.reviews || b.hires - a.hires || b.readiness - a.readiness,
    newest: (a, b) => Date.parse(b.createdAt ?? "0") - Date.parse(a.createdAt ?? "0"),
  };
  const ordered = (list: Listing[]) => {
    const sorted = list.sort(cmp[q.sort]);
    return q.sort === "recommended" ? spreadOurs(sorted, (l) => Boolean(isOurs(l)), standing) : sorted;
  };
  if (!needle) return { shown: ordered([...base]), intent: null, intentUsed: false };

  const hay = (l: Listing) => `${l.name} ${l.what ?? ""} ${l.tokenId} ${l.protocols.join(" ")}`.toLowerCase();
  const words = needle.split(/\s+/).filter((w) => w.length > 1);
  const literal = base.filter((l) => words.every((w) => hay(l).includes(w)));
  // Literal hits first, then, if the words named a job, the rest of that job.
  // Each group is sorted on its own so the literal matches stay on top.
  const byIntent = intent && !q.category ? base.filter((l) => l.category === intent.category && !literal.includes(l)) : [];
  return {
    shown: [...ordered(literal), ...ordered(byIntent)],
    intent,
    intentUsed: byIntent.length > 0,
  };
}

/**
 * At most one of ours in each row of four, while an agent we do not run of the
 * same standing is left to fill the row: in the recommended order three of the
 * first four cards were ours (13 Dec), which reads as a shop putting its own
 * goods at eye level. One of ours held back goes first into the next row, and
 * never below an agent of a lower standing. Pure, for tests.
 */
export function spreadOurs<T>(list: readonly T[], isOurs: (x: T) => boolean, tier: (x: T) => number, per = 4): T[] {
  const out: T[] = [];
  const held: T[] = [];
  const oursInRow = () => out.slice(out.length - (out.length % per)).filter(isOurs).length;
  for (const x of list) {
    while (held.length && tier(held[0]!) > tier(x)) out.push(held.shift()!);
    if (held.length && out.length % per === 0) out.push(held.shift()!);
    if (isOurs(x) && oursInRow() >= 1) held.push(x);
    else out.push(x);
  }
  out.push(...held);
  return out;
}

/**
 * The protocols agents declare, most common first, for the filter rail. One
 * protocol however its cards spell it ("Web 259" and "web 1" were listed as two,
 * 13 Dec), named the way most of them write it, each agent counted once: the
 * filter matches without case, so its count does too.
 */
export function topProtocols(all: Listing[], n = 8): { name: string; count: number }[] {
  const by = new Map<string, { agents: number; spellings: Map<string, number> }>();
  for (const l of all) {
    const seen = new Set<string>();
    for (const raw of l.protocols) {
      const p = raw.trim();
      const key = p.toLowerCase();
      if (!key) continue;
      const entry = by.get(key) ?? by.set(key, { agents: 0, spellings: new Map() }).get(key)!;
      entry.spellings.set(p, (entry.spellings.get(p) ?? 0) + 1);
      if (!seen.has(key)) {
        seen.add(key);
        entry.agents += 1;
      }
    }
  }
  return [...by.values()]
    // The commonest spelling, the first seen on a tie (the sort is stable).
    .map((e) => ({ name: [...e.spellings.entries()].sort((a, b) => b[1] - a[1])[0]![0], count: e.agents }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
}

/**
 * The same question with the Filters panel cleared: its tab, job, search and
 * order kept. The panel counts the cards this leaves, so each count is how
 * many of the cards in view that filter keeps.
 */
export function withoutFilters(q: Query): Query {
  const { category: _c, other: _o, q: _q, sort: _s, n: _n, view: _v, ...panel } = EMPTY;
  return { ...q, ...panel };
}

export function isFiltered(q: Query): boolean {
  const { sort: _s, n: _n, view: _v, ...rest } = q;
  return JSON.stringify(rest) !== JSON.stringify((({ sort: _a, n: _b, view: _c, ...r }) => r)(EMPTY));
}

export interface CategoryStats {
  total: number;
  live: number;
  priced: number;
  hireable: number;
  /** Cheapest price among the agents you can hire in the category, on the rail Hire uses, or null when none is. */
  from: number | null;
}

/** The same counts the category tiles, the home page and /categories all show. */
export function categoryStats(all: Listing[]): Record<Category, CategoryStats> {
  return Object.fromEntries(
    CATEGORIES.map((c) => {
      const here = all.filter((l) => l.category === c);
      // "From" is what the cheapest agent you can hire costs on the rail Hire uses, so the tile never quotes a price nobody can pay.
      const prices = here
        .map((l) => ({ l, v: hirePath(l) }))
        .filter(({ v }) => v.ok)
        .map(({ l, v }) => hirePriceUsd(l, v))
        .filter((p): p is number => p !== null);
      return [
        c,
        {
          total: here.length,
          live: here.filter(PRED.live).length,
          priced: here.filter(PRED.priced).length,
          hireable: here.filter(PRED.hireable).length,
          from: prices.length ? Math.min(...prices) : null,
        },
      ];
    }),
  ) as Record<Category, CategoryStats>;
}

export const CATEGORY_PITCH: Record<Category, string> = {
  rebalancing: "Keep LP ranges working while markets move.",
  "grid-trading": "Automate entries and exits around a price range.",
  "yield-optimisation": "Route capital toward better yield.",
  "health-factor": "Protect lending positions before liquidation.",
};
