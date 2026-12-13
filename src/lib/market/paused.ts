/**
 * Agents we have stopped offering, and why.
 *
 * A pause is a decision with a reason, recorded here and enforced everywhere
 * from here. It used to be a sentence: the agent page said Grid-1 "is paused"
 * while its session was live and every surface still offered it for hire. A
 * state that only lives in copy is a claim, so the hire law reads this before
 * anything an agent says or does, the lease renewer never renews a paused
 * leash, the scheduled runner never acts for one, and its x402 endpoint stops
 * taking money.
 *
 * The session is left to run out rather than revoked. Nothing acts through it
 * once the runner skips it, and a revocation is a mainnet transaction that
 * would change nothing a buyer can see.
 */

import { referenceRegistrations } from "@/lib/house";

export interface Pause {
  slug: "range-1" | "grid-1" | "yield-1" | "guard-1";
  /**
   * What stops. "all": nothing about it can be hired. "trading": it stops
   * acting on the account (no runs, no renewed leash, no escrowed jobs) while
   * its paid answer, which moves nobody's money, can still be bought.
   */
  scope: "all" | "trading";
  /** The day the decision was taken, UTC. */
  since: string;
  /** Why, without the date: for a page that states the date beside it. */
  why: string;
  /** The whole reason, the date first, for the agent page and the API. */
  reason: string;
  /** A few words, for a tile. */
  short: string;
}

/** A pause's day as every page writes it: "23 Sept 2026". */
export const pausedOn = (p: Pick<Pause, "since">): string =>
  new Date(`${p.since}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A pause with its reason written from its date and its why, so the two never disagree. */
const pause = (p: Omit<Pause, "reason">): Pause => ({ ...p, reason: `Paused by us on ${pausedOn(p)}: ${p.why}` });

export const PAUSED: Pause[] = [
  pause({
    slug: "grid-1",
    /*
      Trading stopped on 23 Sep; on 9 Dec it came off the market altogether.
      Selling a grid plan while its own grid stood still read as a job we had
      left behind, and five grid agents built by others are hireable.

      The reason carries no figure and no other date: it once said "lost
      $0.057" and "on 11 Sep" beside a performance section reading "+$0.1006,
      beat holding", and three pages gave three pause dates (13 Dec). The
      window's result is lib/market/performance gridRecord's, and the date
      is `since`.
    */
    scope: "all",
    since: "2026-09-23",
    why: "its trading window lost to simply holding, almost all of it to gas on very small trades. It is off the market until a new window beats holding, and the losing record stays public on What failed.",
    short: "Paused: lost to holding",
  }),
];

export const pauseForSlug = (slug: string): Pause | null => PAUSED.find((p) => p.slug === slug) ?? null;

let tokens: { at: number; bySlug: Record<string, string | undefined> } | null = null;

/** The pause on an ERC-8004 token, if that token is one of ours and paused. */
export function pauseFor(tokenId: string): Pause | null {
  // The hire law runs for every listing on every render; the registrations file is read once a minute.
  if (!tokens || Date.now() - tokens.at > 60_000) {
    const regs = referenceRegistrations();
    tokens = { at: Date.now(), bySlug: Object.fromEntries(Object.entries(regs).map(([slug, r]) => [slug, r.tokenId])) };
  }
  return PAUSED.find((p) => tokens!.bySlug[p.slug] === tokenId) ?? null;
}

/** The pause that stops a hire: only one that stops everything. A trading pause leaves the paid answer on sale. */
export function hirePauseFor(tokenId: string): Pause | null {
  const p = pauseFor(tokenId);
  return p && p.scope === "all" ? p : null;
}

/** The same, by slug, for our own routes. */
export const hirePauseForSlug = (slug: string): Pause | null => {
  const p = pauseForSlug(slug);
  return p && p.scope === "all" ? p : null;
};
