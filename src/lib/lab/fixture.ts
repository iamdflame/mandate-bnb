/**
 * The lab's snapshot: real data read on 13 Dec 2026 by src/scripts/lab-data.ts
 * and GET /api/v1/pulse, kept in design/lab-data so every prototype starts
 * from the same truth and a capture is repeatable. A prototype page reads it
 * on the server and hands the browser only what it draws; the browser then
 * moves to the live pulse (useFeed) unless the URL asks for the snapshot.
 */

import type { CrewRun } from "@/lib/live/crew";
import type { Pulse } from "@/lib/view/pulse";
import pulseEnvelope from "../../../design/lab-data/pulse.json";
import turnsBySlug from "../../../design/lab-data/turns.json";
import actionsBySlug from "../../../design/lab-data/actions.json";
import marketRows from "../../../design/lab-data/market.json";

export type CrewSlug = "guard-1" | "range-1" | "yield-1" | "grid-1";
export const CREW_SLUGS: CrewSlug[] = ["guard-1", "range-1", "yield-1", "grid-1"];

/** One recorded turn of one of our agents. */
export type LabTurn = CrewRun & { id: number; slug: string };

/** The market's pulse as the API answered it at 15:40 UTC, 13 Dec 2026. */
export function snapshotPulse(): Pulse {
  return (pulseEnvelope as unknown as { data: Pulse }).data;
}

/** Our agent's last turns, newest first (up to 100; Grid-1 is paused and has none). */
export function snapshotTurns(slug: CrewSlug, limit = 100): LabTurn[] {
  const all = (turnsBySlug as unknown as Record<string, LabTurn[]>)[slug] ?? [];
  return all.slice(0, limit);
}

/** Our agent's last real action (a turn with transactions), or null when it has never acted. */
export function snapshotAction(slug: CrewSlug): LabTurn | null {
  return (actionsBySlug as unknown as Record<string, LabTurn | null>)[slug] ?? null;
}

/** What a prototype page passes to its client: the pulse, short turn lists, and the last actions. */
export interface LabSeed {
  pulse: Pulse;
  turns: Record<CrewSlug, LabTurn[]>;
  actions: Record<CrewSlug, LabTurn | null>;
}
export function labSeed(turnLimit = 24): LabSeed {
  const turns = {} as Record<CrewSlug, LabTurn[]>;
  const actions = {} as Record<CrewSlug, LabTurn | null>;
  for (const s of CREW_SLUGS) {
    turns[s] = snapshotTurns(s, turnLimit);
    actions[s] = snapshotAction(s);
  }
  return { pulse: snapshotPulse(), turns, actions };
}

/** Every listed agent's name, by token id, as the market listed it (outside agents' own words, unedited). */
export function snapshotNames(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of marketRows as unknown as { id: string; name: string }[]) out[r.id] = r.name;
  return out;
}
