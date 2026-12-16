/**
 * The hot set: every agent that answered us in the last day. They are called
 * on a schedule from the endpoint we already know (lib/census/refresh);
 * every other listed agent is called in turn. Kept apart from the census
 * itself so a page can count the set without loading the census.
 */

/** An agent that answered us within this long is called on every hot pass. */
export const HOT_WINDOW_MS = 24 * 3_600_000;
/** The wait the schedule asks for after one hot pass ends, before the next. */
export const HOT_WAIT_MINUTES = 5;
/**
 * How often that comes to, for the copy that says so. The tick comes every
 * five minutes and a pass ends a little after the tick that started it, so it
 * is due again at the second tick, not the next: the records show each agent
 * called 116 to 127 times a day (11 to 15 Dec), one call in eleven minutes.
 */
export const HOT_EVERY_MINUTES = 10;

/** The agents that answered in the last day: the ones a buyer can hire, and the ones that just stopped answering. */
export function hotSet(results: { tokenId: string; answered: boolean; at: string; lastAnsweredAt?: string }[], now = Date.now()): string[] {
  return results
    .filter((r) => {
      const t = r.lastAnsweredAt ?? (r.answered ? r.at : null);
      return t !== null && now - Date.parse(t) < HOT_WINDOW_MS;
    })
    .map((r) => r.tokenId);
}
