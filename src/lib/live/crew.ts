/**
 * Our agents on duty, as poses: the one place that turns what each of them
 * recorded into how it is drawn and said.
 *
 * The marketplace draws every agent from our census call (lib/view/state
 * poseOf). An agent on duty on an account has more to show than whether it
 * answered: whether it is due, whether what it watches is in trouble, whether
 * its last attempt failed. Every pose here is a fact from its own record:
 *
 *   asleep    paused, its leash lapsed or revoked, no turn on record, or two
 *             of its cadences gone by with no turn (then also `late`). Never
 *             drawn as work.
 *   alarmed   what it watches is in trouble at its last look: a loan under
 *             its trigger, a position out of its range.
 *   failed    its last attempt to act did not land.
 *   on-duty   none of the above: looking on its clock, nothing to do.
 *
 * A beat is what a newly landed run plays once on top of the pose: checking
 * (a look, nothing sent), acting (it sent something), celebrating (what it
 * sent landed and did what it said), failing (it did not). Pure, for tests
 * and for the client and server alike.
 */

export type CrewPose = "asleep" | "alarmed" | "failed" | "on-duty";
export type CrewBeat = "checking" | "acting" | "celebrating" | "failing";

import { bnbAgainstRange } from "@/lib/house/range-words";

/** A recorded run, as lib/house/runs keeps it (structurally, so this file stays pure). */
export interface CrewRun {
  at: string;
  mode: "live" | "dry";
  outcome: "nothing" | "acted" | "would-act" | "partial" | "skipped" | "failed";
  reason: string;
  readings: Record<string, unknown>;
  txs: { step: string; tx: string }[];
}

export interface CrewInput {
  slug: string;
  /** Minutes between its turns on the clock; null when it has none. */
  cadenceMin: number | null;
  paused: { reason: string } | null;
  /** Its session on the account: undefined when not read, null when it holds none. */
  session?: { expiry: number; revokedAt?: string | null } | null;
  /** Newest first. */
  runs: CrewRun[];
  now: number;
}

export interface CrewState {
  slug: string;
  pose: CrewPose;
  /** One sentence: why it stands that way, from its record. */
  why: string;
  /** Two cadences have passed with no turn: due, and said as late, never as working. */
  late: boolean;
  /** When it last took a turn, of any kind. */
  lastAt: string | null;
  /** When its clock is next due to give it a turn; null when paused or without a clock. */
  nextDue: string | null;
  /** Its newest run that sent something, live. */
  lastAction: { at: string; txs: { step: string; tx: string }[] } | null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

/** Whether what it watches was in trouble at this look, from the readings it recorded; null when they do not say. */
export function alarmOf(run: CrewRun): string | null {
  const r = run.readings ?? {};
  const hf = num(r.healthFactor);
  const trigger = num(r.trigger);
  if (hf !== null && trigger !== null && hf < trigger) return `The loan it guards is at a health factor of ${hf.toFixed(2)}, under its ${trigger.toFixed(2)} trigger.`;
  const tick = num(r.tick);
  const range = Array.isArray(r.range) ? r.range.map(num) : null;
  if (tick !== null && range && range.length === 2 && range[0] !== null && range[1] !== null && (tick < range[0] || tick >= range[1])) {
    return `The position it keeps is out of range: ${bnbAgainstRange(tick, range[0], range[1])}.`;
  }
  return null;
}

export function crewState(input: CrewInput): CrewState {
  const { runs, now } = input;
  const last = runs[0] ?? null;
  const attempts = runs.filter((r) => r.mode === "live" && r.outcome !== "skipped");
  const action = runs.find((r) => r.mode === "live" && (r.outcome === "acted" || r.outcome === "partial")) ?? null;
  const cadenceMs = input.cadenceMin ? input.cadenceMin * 60_000 : null;
  const lastAt = last?.at ?? null;
  const nextDue = cadenceMs && lastAt && !input.paused ? new Date(Date.parse(lastAt) + cadenceMs).toISOString() : null;
  const base = { slug: input.slug, lastAt, nextDue, lastAction: action ? { at: action.at, txs: action.txs } : null };

  if (input.paused) return { ...base, pose: "asleep", why: input.paused.reason, late: false, nextDue: null };
  const s = input.session;
  if (s === null) return { ...base, pose: "asleep", why: "It holds no session on the account, so it cannot act.", late: false };
  if (s && s.revokedAt) return { ...base, pose: "asleep", why: "Its session was revoked, so it cannot act.", late: false };
  if (s && s.expiry * 1000 <= now) return { ...base, pose: "asleep", why: `Its leash lapsed on ${new Date(s.expiry * 1000).toISOString().slice(0, 10)}, so it cannot act.`, late: false };
  if (!last) return { ...base, pose: "asleep", why: "No turn on record yet.", late: false };
  /*
    A turn it recorded as skipped says why (lib/house/run writes one once, then
    again only when it changes): a lapsed or revoked leash, or a pause, is
    sleep, and the stop after failed attempts is a failure. Read before the
    late check, which a skip written six-hourly would otherwise trip.
  */
  if (last.outcome === "skipped") {
    if (/^Stopped after/.test(last.reason)) return { ...base, pose: "failed", why: last.reason, late: false };
    if (/lapsed|revoked|holds no session|^Paused by us/.test(last.reason)) return { ...base, pose: "asleep", why: last.reason, late: false };
  }
  if (cadenceMs && now - Date.parse(last.at) > 2 * cadenceMs) {
    return { ...base, pose: "asleep", late: true, why: `Late: its clock gives it a turn every ${input.cadenceMin} min, and its last was ${Math.round((now - Date.parse(last.at)) / 60_000)} min ago.` };
  }
  const latest = attempts[0] ?? null;
  if (latest && latest.outcome === "failed") return { ...base, pose: "failed", why: latest.reason, late: false };
  // Its latest look decides: an older alarm it has since seen clear is not an alarm now.
  const look = runs.find((r) => r.outcome !== "skipped") ?? last;
  const alarm = alarmOf(look);
  if (alarm) return { ...base, pose: "alarmed", why: alarm, late: false };
  return { ...base, pose: "on-duty", why: last.reason, late: false };
}

/** What a newly landed run plays, once, on top of the pose. */
export function beatOf(run: CrewRun): CrewBeat | null {
  if (run.mode !== "live") return run.outcome === "skipped" ? null : "checking";
  if (run.outcome === "failed") return "failing";
  if (run.outcome === "acted") return "celebrating";
  if (run.outcome === "partial") return "acting";
  if (run.outcome === "skipped") return null;
  return "checking";
}

/** How long each beat plays, in ms; under reduced motion a beat is a highlighted row instead. */
export const BEAT_MS: Record<CrewBeat, number> = { checking: 1200, acting: 2400, celebrating: 1600, failing: 1600 };
