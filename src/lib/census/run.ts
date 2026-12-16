/**
 * The census as a function: call agents, record what came back, merge.
 *
 * `src/scripts/probe-all.ts` did this as a one-shot script that wrote a
 * file. That is right on a laptop and impossible on a serverless function,
 * which has sixty seconds, no writable filesystem, and no scheduler behind
 * it now that GitHub Actions is locked and the Railway worker has stopped.
 *
 * So the census is now incremental and budgeted. A run takes the `limit`
 * agents whose reading is oldest, re-resolves their cards, calls them, and
 * merges the results into the previous reading. Six runs of sixty agents
 * refresh the whole classified set; a judge's own visits (`after()` on the
 * judge-facing pages) and the daily cron are what trigger them. From a
 * laptop `limit` is unbounded and it is the old full census.
 *
 * Two rules from the script survive. A card that would not resolve is *our*
 * failure and is never recorded as "no endpoint"; when we already know the
 * endpoint it named, we call that instead, so a flaky card host does not
 * freeze an agent's reading for days. And an agent that publishes nothing to
 * call is recorded as publishing nothing, a finding rather than a gap.
 *
 * An agent whose card lists an A2A seller that prices work for ERC-8183
 * escrow is also asked its price, and the quote is kept beside the x402 ones.
 */

import { readRegistryEntry } from "@/lib/sources/registry";
import { probeAll, type ProbeResult } from "@/lib/probe";
import { readQuote, readPreview, type Quote } from "@/lib/x402/quote";
import { getAgentIndex } from "@/lib/data/agents";
import type { ProbeIndex } from "@/lib/data/probes";
import { warmRegistry } from "@/lib/registry/tail";
import { escrowSeller, negotiate, type EscrowQuote } from "@/lib/escrow/a2a";

export interface CensusOptions {
  previous: ProbeIndex | null;
  /** How many agents to refresh this run. Unbounded when omitted. */
  limit?: number;
  /** Wall-clock budget; the run stops taking new work past it. */
  budgetMs?: number;
  resolveConcurrency?: number;
  probeConcurrency?: number;
  /** Refresh only these token ids (a category, a judge pick). */
  only?: string[];
  /**
   * Call the endpoint we already know rather than reading the registration
   * card first: the hot set, called every five minutes. The rotation still
   * reads each card in turn (ProbeResult.resolvedAt).
   */
  reuseEndpoints?: boolean;
  log?: (...a: unknown[]) => void;
}

/** What the calls so far say about an agent: when it last answered, and how many calls in a row it has missed since. */
export function carryAnswers(fresh: ProbeResult, prev: ProbeResult | undefined): Pick<ProbeResult, "lastAnsweredAt" | "misses" | "tools"> {
  if (fresh.answered) return { lastAnsweredAt: fresh.at, misses: 0 };
  const lastAnsweredAt = prev?.lastAnsweredAt ?? (prev?.answered ? prev.at : undefined);
  const before = prev?.misses ?? (prev && !prev.answered ? 1 : 0);
  /*
    A call that got no reply learned nothing about its tools, so what it
    offered when it last answered stands: the hire law's grace for one missed
    call (lib/market/hire-law GRACE_MINUTES) still checks them against its job.
  */
  const tools = noReply(fresh) && !fresh.tools && prev?.tools ? { tools: prev.tools } : {};
  return { ...(lastAnsweredAt ? { lastAnsweredAt } : {}), misses: before + 1, ...tools };
}

/** The call got no reply at all (a timeout, a refused connection), as opposed to a reply that said something. */
const noReply = (r: ProbeResult): boolean => !r.answered && r.status === null && !r.refused && Boolean(r.endpoint);

/** How many silent agents one slice calls a second time, at most. */
export const RETRY_MAX = 40;

/**
 * The calls worth making once more before they count as misses: no reply at
 * all, from an agent that answered within the last day. On 16 Dec one round
 * timed out on all three of ours together while each answered in half a
 * second when called by hand: a first call can wake a cold server that the
 * second finds awake. An agent silent for longer is not called twice.
 */
export function retryable(results: ProbeResult[], prev: (id: string) => ProbeResult | undefined, nowMs: number): ProbeResult[] {
  return results
    .filter((r) => {
      if (!noReply(r)) return false;
      const p = prev(r.tokenId);
      const last = p?.lastAnsweredAt ?? (p?.answered ? p.at : undefined);
      return last !== undefined && nowMs - Date.parse(last) <= 86_400_000;
    })
    .slice(0, RETRY_MAX);
}

export interface CensusRun {
  index: ProbeIndex;
  /** The calls this pass made, for the record of how often each agent answers (lib/census/days). */
  fresh: ProbeResult[];
  refreshed: number;
  resolvedFailed: number;
  ms: number;
}

/**
 * The endpoint a card offers: its x402 endpoint first, then an MCP or A2A
 * service, then the first http service it lists. A card that lists a job
 * endpoint or a web page before its agent protocol is still called where the
 * agent speaks.
 */
export function endpointFor(e: Awaited<ReturnType<typeof readRegistryEntry>>): string | null {
  if (!e) return null;
  if (e.x402Endpoint) return e.x402Endpoint;
  const http = (e.services ?? []).filter((s) => typeof s.endpoint === "string" && /^https?:/i.test(s.endpoint));
  return (http.find((s) => /^(mcp|a2a)$/i.test(s.name ?? "")) ?? http[0])?.endpoint ?? null;
}

/**
 * Agents outside our four jobs that read-only sweeps (13 and 16 Dec) found answering
 * in an agent protocol with a price, or naming ERC-8183 escrow: called first,
 * the first time, so the market need not wait a day for the rotation to reach
 * them. Each still passes every check before it is listed or offered.
 */
export const OTHER_FIRST: ReadonlySet<string> = new Set(["365554", "338265", "365555", "338165", "198999", "212840", "213332", "705", "113284", "320743", "338110", "49467", "204789", "372022", "374115", "341557"]);

/** An agent that answered when last called is called again before any stranger once this long has passed: inside the day its answer counts for. */
const RECALL_AFTER_MS = 20 * 3_600_000;

/**
 * One slice of the rolling census, in the order it calls: our four jobs first,
 * longest since read first, and a quarter of the slice for every other agent.
 * Of those, the head start above goes first while it has never been read, then
 * any that answered when last called and has not been called for most of a day.
 * Without that second rule an agent we stopped calling waits behind every
 * agent never called: on 16 Dec five sellers stood behind 4,336 of them, four
 * days away, and the market said they had gone quiet when it was us. Pure, for tests.
 */
export function censusSlice<T extends { tokenId: string; category: unknown }>(registered: T[], lastTry: (id: string) => string, limit?: number, answeredLast: (id: string) => boolean = () => false, now = Date.now()): T[] {
  const byTry = (a: T, b: T) => lastTry(a.tokenId).localeCompare(lastTry(b.tokenId));
  const first = (a: T) => {
    const t = lastTry(a.tokenId);
    if (!t) return OTHER_FIRST.has(a.tokenId) ? 0 : 2;
    return answeredLast(a.tokenId) && now - Date.parse(t) > RECALL_AFTER_MS ? 1 : 2;
  };
  const filed = registered.filter((a) => a.category).sort(byTry);
  const other = registered.filter((a) => !a.category).sort((a, b) => first(a) - first(b) || byTry(a, b));
  if (!limit) return [...filed, ...other];
  const share = other.slice(0, Math.max(1, Math.floor(limit / 4)));
  return [...filed.slice(0, limit - share.length), ...share];
}

export async function runCensus(opts: CensusOptions): Promise<CensusRun> {
  const started = Date.now();
  // New agents from the registry tail are probed too, not only the committed crawl.
  await warmRegistry().catch(() => undefined);
  const log = opts.log ?? (() => undefined);
  const budget = opts.budgetMs ?? Number.POSITIVE_INFINITY;
  const overBudget = () => Date.now() - started > budget;

  const prev = opts.previous;
  const prevResults = new Map<string, ProbeResult>((prev?.results ?? []).map((r) => [r.tokenId, r]));
  const prevQuotes: Record<string, Quote> = { ...(prev?.quotes ?? {}) };
  const prevPreviews: Record<string, unknown> = { ...(prev?.previews ?? {}) };
  const prevEscrow: Record<string, EscrowQuote> = { ...(prev?.escrowQuotes ?? {}) };

  // Longest since we last read its card first, never-read first of all. The
  // last attempt, not the last reading: see ProbeResult.attemptedAt. The hot
  // set's calls every five minutes do not read the card, so they do not move
  // an agent back in this queue (ProbeResult.resolvedAt).
  const lastTry = (id: string) => {
    const r = prevResults.get(id);
    return r?.resolvedAt ?? r?.attemptedAt ?? r?.at ?? "";
  };
  const byTry = (a: { tokenId: string }, b: { tokenId: string }) => lastTry(a.tokenId).localeCompare(lastTry(b.tokenId));
  const registered = getAgentIndex().agents;
  let agents: typeof registered;
  if (opts.only?.length) {
    // A named set (the hot set, a judge's pick) is called whatever job it is filed under.
    const want = new Set(opts.only);
    agents = registered.filter((a) => want.has(a.tokenId)).sort(byTry);
    if (opts.limit) agents = agents.slice(0, opts.limit);
  } else {
    /*
      Our four jobs first, and a quarter of each slice for every other agent
      on the registry: an agent doing work outside the four (security checks,
      research, evidence) is called too, and listed under More jobs once it
      answers with a price (lib/market/listing). Until 13 Dec they were never
      called at all, so a working agent another marketplace hires was simply
      missing here.
    */
    agents = censusSlice(registered, lastTry, opts.limit, (id) => Boolean(prevResults.get(id)?.answered && prevResults.get(id)?.protocol !== "http"));
  }
  log(`${agents.length} agents to refresh`);

  const targets: { tokenId: string; name: string; endpoint: string | null; unread: boolean; resolved: boolean; services: { name?: string; endpoint?: string }[]; signers: string[] }[] = [];
  const queue = [...agents];
  await Promise.all(
    Array.from({ length: opts.resolveConcurrency ?? 8 }, async () => {
      for (;;) {
        if (overBudget()) return;
        const a = queue.shift();
        if (!a) return;
        const knownEndpoint = prevResults.get(a.tokenId)?.endpoint ?? null;
        if (opts.reuseEndpoints && knownEndpoint) {
          targets.push({ tokenId: a.tokenId, name: a.name ?? "", endpoint: knownEndpoint, unread: false, resolved: false, services: [], signers: [] });
          continue;
        }
        const e = await readRegistryEntry(a.tokenId).catch(() => null);
        const unread = e === null || e.cardSource === "unresolved";
        // An unreadable card says nothing new, but the endpoint it named last time can still be called.
        const known = unread ? (prevResults.get(a.tokenId)?.endpoint ?? null) : null;
        targets.push({
          tokenId: a.tokenId,
          name: a.name ?? "",
          endpoint: known ?? endpointFor(e),
          unread: unread && !known,
          resolved: true,
          services: e?.services ?? [],
          // The wallets its registration names. Quotes are asked by lib/census/quotes now, which also reads the on-chain agent wallet; an RPC read per agent here only slowed every slice.
          signers: [e?.owner, typeof e?.card?.agentWallet === "string" ? e.card.agentWallet : null].filter((w): w is string => Boolean(w)),
        });
      }
    }),
  );

  const now = new Date().toISOString();
  const callable = targets.filter((t) => !t.unread && t.endpoint);
  log(`${callable.length} of ${targets.length} advertise an endpoint; calling them`);
  // A slow host must not hold the slice: past the budget no new agent is started.
  const first = overBudget() ? [] : await probeAll(callable, opts.probeConcurrency ?? 8, started + budget - 2_000);
  // No reply from an agent that answered within the day: called once more, and only a second silence is a miss (retryable).
  const again = overBudget() ? [] : retryable(first, (id) => prevResults.get(id), Date.now());
  const second = again.length ? await probeAll(again.map((r) => ({ tokenId: r.tokenId, endpoint: r.endpoint })), opts.probeConcurrency ?? 8, started + budget - 2_000) : [];
  const answeredAgain = new Map(second.filter((r) => r.answered).map((r) => [r.tokenId, r]));
  if (again.length) log(`${again.length} silent agents that answered within the day called again; ${answeredAgain.size} answered`);
  const results = first.map((r) => answeredAgain.get(r.tokenId) ?? r);

  const fresh = new Map<string, ProbeResult>(results.map((r) => [r.tokenId, r]));
  let resolvedFailed = 0;
  for (const t of targets) {
    if (t.unread) {
      // Our read failed. Keep what we knew, but note that we tried, so this
      // agent goes to the back of the queue rather than heading it forever.
      resolvedFailed += 1;
      const known = prevResults.get(t.tokenId);
      prevResults.set(
        t.tokenId,
        known
          ? { ...known, attemptedAt: now, resolvedAt: now }
          : {
              tokenId: t.tokenId,
              endpoint: null,
              answered: false,
              status: null,
              latencyMs: null,
              error: "the card did not resolve on this read; not a finding about the agent",
              at: now,
              attemptedAt: now,
              resolvedAt: now,
            },
      );
      continue;
    }
    if (!t.endpoint) {
      prevResults.set(t.tokenId, {
        tokenId: t.tokenId,
        endpoint: null,
        answered: false,
        status: null,
        latencyMs: null,
        error: "the card advertises no endpoint",
        at: now,
        attemptedAt: now,
        resolvedAt: now,
      });
      continue;
    }
    const r = fresh.get(t.tokenId);
    const before = prevResults.get(t.tokenId);
    if (r) {
      prevResults.set(t.tokenId, {
        ...r,
        attemptedAt: now,
        // A call from the endpoint we already knew leaves the card's reading time where it was.
        ...(t.resolved ? { resolvedAt: now } : before?.resolvedAt ? { resolvedAt: before.resolvedAt } : {}),
        ...carryAnswers(r, before),
      });
    }
  }

  // Anything that answered 402 is asked what it charges, eight at a time: one by one, they took most of a pass (9 Dec).
  const priced = results.filter((r) => r.status === 402 && r.endpoint);
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (;;) {
        if (overBudget()) return;
        const r = priced.shift();
        if (!r) return;
        const [q, pv] = await Promise.all([readQuote(r.endpoint!).catch(() => null), readPreview(r.endpoint!).catch(() => null)]);
        if (q) prevQuotes[r.tokenId] = q;
        if (pv) prevPreviews[r.tokenId] = pv;
      }
    }),
  );

  /*
    Prices for escrowed jobs are asked by their own job now (lib/census/quotes):
    here they were asked last, inside this budget, one at a time in the same
    order, and the probes spent the budget first. The older readings ride along.
  */

  const all = [...prevResults.values()];
  const index: ProbeIndex = {
    at: now,
    probed: all.filter((r) => r.endpoint).length,
    answered: all.filter((r) => r.answered).length,
    quotes: prevQuotes,
    previews: prevPreviews,
    escrowQuotes: prevEscrow,
    results: all,
  };
  return { index, fresh: results, refreshed: results.length, resolvedFailed, ms: Date.now() - started };
}
