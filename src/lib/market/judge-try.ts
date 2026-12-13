/**
 * The agent the judge walk's third beat sends a visitor to: one that answered
 * our latest call, within the last hour, and offers a free try, read at render
 * time.
 *
 * The beat named Muster (#342377) for weeks. When Muster stopped answering,
 * the beat still sent judges to it, and its Try free did nothing (13 Dec).
 * Now the beat asks the market's own rules, the hire law (lib/market/hire-law)
 * and its free try (lib/market/catalogue tryFreeKind), which agent can be
 * tried free right now, and names that one.
 *
 * The order: an agent we do not run before ours, because the beat is about a
 * stranger; a call Mandate pays for (a real payment, settled on chain) before
 * a free answer from the seller's own server; then the most recent answer, then
 * the quickest. With none, one of ours stands in, and the page says so.
 */

import type { Listing } from "@/lib/market/listing";
import { hirePath } from "@/lib/market/hire-law";
import { tryFreeKind } from "@/lib/market/catalogue";

/** Range-1, ours: the stand-in when no agent we do not run can be tried free right now. */
export const FREE_TRY_FALLBACK = "344119";

/*
  How recent "recently" is. The hire law already drops an agent whose latest
  call went unanswered (Muster's did), so this only guards against a census
  that stopped. Fifteen minutes was too tight: production's census reached
  every ready agent about fifteen minutes apart on 13 Dec, so the beat would
  have swung to the stand-in between passes.
*/
export const RECENT_MINUTES = 60;

export interface FreeTryCandidate {
  tokenId: string;
  name: string;
  ours: boolean;
  /** How it can be tried free, from tryFreeKind; null when it cannot. */
  kind: "sponsored" | "house" | "sdk" | null;
  /** Minutes since it last answered our call, from the hire law; null when it has not. */
  answeredMinutesAgo: number | null;
  latencyMs: number | null;
}

export interface FreeTryPick {
  pick: FreeTryCandidate;
  /** No agent we do not run qualified, so one of ours stands in. */
  fallback: boolean;
}

const KIND_ORDER = { sponsored: 0, sdk: 1, house: 2 } as const;

/** Pure, for tests: the best candidate that answered within RECENT_MINUTES and offers a free try, else the stand-in. */
export function pickFreeTry(cands: readonly FreeTryCandidate[], fallbackId = FREE_TRY_FALLBACK): FreeTryPick {
  const fresh = cands
    .filter((c) => !c.ours && c.kind !== null && c.answeredMinutesAgo !== null && c.answeredMinutesAgo <= RECENT_MINUTES)
    .sort(
      (a, b) =>
        KIND_ORDER[a.kind!] - KIND_ORDER[b.kind!] ||
        a.answeredMinutesAgo! - b.answeredMinutesAgo! ||
        (a.latencyMs ?? Infinity) - (b.latencyMs ?? Infinity) ||
        a.tokenId.localeCompare(b.tokenId),
    );
  if (fresh[0]) return { pick: fresh[0], fallback: false };
  const stand = cands.find((c) => c.tokenId === fallbackId);
  return { pick: stand ?? { tokenId: fallbackId, name: "Range-1", ours: true, kind: null, answeredMinutesAgo: null, latencyMs: null }, fallback: true };
}

/** Every listing as a candidate, read through the same hire law and free try the market uses. */
export function freeTryCandidates(all: readonly Listing[], now = Date.now()): FreeTryCandidate[] {
  return all.map((l) => {
    const v = hirePath(l, { now });
    return { tokenId: l.tokenId, name: l.name, ours: v.ours, kind: tryFreeKind(l, v), answeredMinutesAgo: v.answeredMinutesAgo, latencyMs: l.probe?.latencyMs ?? null };
  });
}
