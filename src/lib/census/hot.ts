/**
 * The hot set: every agent that answered us in the last day. They are called
 * every five minutes from the endpoint we already know (lib/census/refresh);
 * every other listed agent is called in turn. Kept apart from the census
 * itself so a page can count the set without loading the census.
 */

/** An agent that answered us within this long is called on every hot pass. */
export const HOT_WINDOW_MS = 24 * 3_600_000;
/** How often the hot set is called, for the copy that says so. */
export const HOT_EVERY_MINUTES = 5;

/** The agents that answered in the last day: the ones a buyer can hire, and the ones that just stopped answering. */
export function hotSet(results: { tokenId: string; answered: boolean; at: string; lastAnsweredAt?: string }[], now = Date.now()): string[] {
  return results
    .filter((r) => {
      const t = r.lastAnsweredAt ?? (r.answered ? r.at : null);
      return t !== null && now - Date.parse(t) < HOT_WINDOW_MS;
    })
    .map((r) => r.tokenId);
}
