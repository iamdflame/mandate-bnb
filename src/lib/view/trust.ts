/**
 * The record a visitor should see before trusting anything here: what failed,
 * kept, with whose fault it was.
 */
import { withTimeout } from "@/lib/cache";
import { listPaidCalls, type PaidCallRecord } from "@/lib/market/paid-calls";
import { strangerHires } from "@/lib/market/stranger-hires";
import { graveyard, type Grave } from "@/lib/market/graveyard";
import { fixture } from "./fixtures";

export interface GraveCounts {
  took: number;
  refused: number;
  unchecked: number;
  /** Failures that were ours, of any kind: counted inside took and refused above. */
  ours: number;
  /**
   * The same records without ours: what the sellers did. Figures shown side
   * by side use these beside `ours`, so no record is counted twice (13 Dec:
   * "112 refused" stood beside "82 were our own mistakes", and the 82 were
   * among the 112). Null when the reading cannot tell them apart.
   */
  theirs: { took: number; refused: number } | null;
}

/** Pure, for tests: the counts from the graveyard's rows. */
export function graveCounts(graves: Pick<Grave, "kind" | "ours">[]): GraveCounts {
  const n = (f: (g: Pick<Grave, "kind" | "ours">) => boolean) => graves.filter(f).length;
  return {
    took: n((g) => g.kind === "took"),
    refused: n((g) => g.kind === "refused"),
    unchecked: n((g) => g.kind === "unchecked"),
    ours: n((g) => g.ours),
    theirs: { took: n((g) => g.kind === "took" && !g.ours), refused: n((g) => g.kind === "refused" && !g.ours) },
  };
}

/** The record's figures, or null when the calls could not be read in time: an unread record is never a record of nothing. */
export async function viewGraveCounts(): Promise<GraveCounts | null> {
  // A design fixture holds the totals only, so it cannot say which of ours were refusals.
  const f = fixture<{ graveyard: { took_and_failed: number; refused: number; unverifiable: number; ours: number } }>("pack.json");
  if (f) return { took: f.graveyard.took_and_failed, refused: f.graveyard.refused, unchecked: f.graveyard.unverifiable, ours: f.graveyard.ours, theirs: null };
  // A read that ran out of time used to count as no calls, and the home page said "0 took payment" (13 Dec).
  const calls = await withTimeout(listPaidCalls().catch((): PaidCallRecord[] | null => null), 6_000);
  if (!calls) return null;
  return graveCounts(graveyard(calls, strangerHires()));
}
