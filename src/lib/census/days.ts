/**
 * Every call the census makes, kept by agent and day: how often an agent
 * answers us, and how fast, over a week and a month.
 *
 * The census keeps only each agent's latest reading, which says whether it
 * answered the last call and nothing about the hundred before it. A buyer
 * choosing between two agents wants the record ("answered 2,004 of 2,016
 * calls this week, in 153 ms"), and it is the record BNB's data-quality
 * criterion asks for: richer than a total, live, and checkable.
 */

import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";
import type { ProbeResult } from "@/lib/probe";

/** Response times kept per agent per day: one a pass at five minutes is 288. */
const SAMPLES_PER_DAY = 288;

/** One census pass, counted. A failed write is reported, never retried into a double count. */
export async function recordCalls(results: Pick<ProbeResult, "tokenId" | "answered" | "latencyMs">[]): Promise<number> {
  if (!pg || !results.length) return 0;
  await ensureTables();
  // One row per agent per statement: a second would make the upsert touch a row twice and fail.
  results = [...new Map(results.map((r) => [r.tokenId, r])).values()];
  const ids = results.map((r) => r.tokenId);
  const answered = results.map((r) => (r.answered ? 1 : 0));
  // -1 where there is no time to keep: a call that was not answered has none.
  const ms = results.map((r) => (r.answered && typeof r.latencyMs === "number" && Number.isFinite(r.latencyMs) ? Math.max(0, Math.round(r.latencyMs)) : -1));
  await pg`
    insert into agent_days (day, token_id, calls, answers, ms)
    select current_date, t, 1, a, case when m < 0 then '{}'::int[] else array[m] end
    from unnest(${pg.array(ids)}::text[], ${pg.array(answered)}::int[], ${pg.array(ms)}::int[]) as x(t, a, m)
    on conflict (day, token_id) do update set
      calls = agent_days.calls + 1,
      answers = agent_days.answers + excluded.answers,
      ms = case when cardinality(agent_days.ms) >= ${SAMPLES_PER_DAY} then agent_days.ms else agent_days.ms || excluded.ms end
  `;
  return results.length;
}

export interface ReplyStats {
  /** Calls and answers over the last seven days, and the last thirty. */
  calls7: number;
  answers7: number;
  calls30: number;
  answers30: number;
  /** Median response time over seven days, in milliseconds; null with nothing answered. */
  p50Ms: number | null;
  /** The first day on record, so a young record says it is young. */
  since: string;
}

/** Every agent's record, computed in two queries. */
export async function readReplyStats(): Promise<Record<string, ReplyStats>> {
  if (!pg) return {};
  await ensureTables();
  const [counts, medians] = await Promise.all([
    pg`
      select token_id,
        coalesce(sum(calls) filter (where day > current_date - 7), 0)::int as calls7,
        coalesce(sum(answers) filter (where day > current_date - 7), 0)::int as answers7,
        sum(calls)::int as calls30,
        sum(answers)::int as answers30,
        min(day)::text as since
      from agent_days
      where day > current_date - 30
      group by token_id
    ` as unknown as Promise<{ token_id: string; calls7: number; answers7: number; calls30: number; answers30: number; since: string }[]>,
    pg`
      select token_id, percentile_cont(0.5) within group (order by m)::int as p50
      from agent_days, unnest(ms) as m
      where day > current_date - 7
      group by token_id
    ` as unknown as Promise<{ token_id: string; p50: number | null }[]>,
  ]);
  const p50 = new Map(medians.map((r) => [r.token_id, r.p50]));
  const out: Record<string, ReplyStats> = {};
  for (const r of counts) out[r.token_id] = { calls7: r.calls7, answers7: r.answers7, calls30: r.calls30, answers30: r.answers30, p50Ms: p50.get(r.token_id) ?? null, since: r.since };
  return out;
}

/** Fewer calls than this, and a rate says too little to show. */
export const MIN_CALLS = 20;

/** "answers 98% of our calls", from a record big enough to mean it; null otherwise. Pure, for tests. */
export function replyRate(s: Pick<ReplyStats, "calls7" | "answers7" | "calls30" | "answers30"> | null | undefined): { pct: number; calls: number; answers: number; window: 7 | 30 } | null {
  if (!s) return null;
  if (s.calls7 >= MIN_CALLS) return { pct: (s.answers7 / s.calls7) * 100, calls: s.calls7, answers: s.answers7, window: 7 };
  if (s.calls30 >= MIN_CALLS) return { pct: (s.answers30 / s.calls30) * 100, calls: s.calls30, answers: s.answers30, window: 30 };
  return null;
}
