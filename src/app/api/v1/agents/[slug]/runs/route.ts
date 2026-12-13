/**
 * Every turn one of our four agents took, as it recorded it: what it read,
 * what it decided, what it sent, and the turns it did not run and why.
 *
 *   GET /api/v1/agents/guard-1/runs?limit=20
 *   GET /api/v1/agents/344123/runs          (its ERC-8004 token id works too)
 *
 * Our own agents only, and labelled so: they act on our demo account through
 * sessions its owner granted. A paused or lapsed turn is in the list as that
 * (lib/house/run records a skip once, then again only when it changes), so
 * a quiet agent reads as quiet with its reason, never as a gap. `next` says
 * when it is due to look again on its clock; `lastAction` is its newest turn
 * that sent something, however far back.
 */

import { CHAIN_ID } from "@/lib/config";
import { fail, gate, ok, preflight } from "@/lib/api/respond";
import { referenceRegistrations } from "@/lib/house";
import { lastAction, runsOf, type HouseRun, type HouseSlug } from "@/lib/house/runs";
import { HOUSE_CADENCE_MIN, houseLive } from "@/lib/house/run";
import { pauseForSlug } from "@/lib/market/paused";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const LIMIT = { capacity: 60, windowMs: 60_000 };
const SLUGS: HouseSlug[] = ["range-1", "grid-1", "yield-1", "guard-1"];

const shown = (r: HouseRun) => ({
  at: r.at,
  mode: r.mode,
  outcome: r.outcome,
  reason: r.reason,
  txs: r.txs.map((t) => ({ ...t, url: `https://bscscan.com/tx/${t.tx}` })),
  readings: r.readings,
});

export function OPTIONS() {
  return preflight();
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const g = gate(request, LIMIT, CHAIN_ID);
  if (!g.allowed) return g.response;
  const { slug: raw } = await params;
  const regs = referenceRegistrations();
  const slug = (SLUGS as string[]).includes(raw) ? (raw as HouseSlug) : (SLUGS.find((s) => regs[s]?.tokenId === raw) ?? null);
  if (!slug) return fail(404, `Runs are published for our own four agents only: ${SLUGS.join(", ")}, or their token ids.`, CHAIN_ID, g.headers);

  const limit = Math.min(100, Math.max(1, Number(new URL(request.url).searchParams.get("limit") ?? 20) || 20));
  const [runs, acted] = await Promise.all([runsOf(slug, limit).catch(() => null), lastAction(slug).catch(() => undefined)]);
  if (!runs) return fail(503, "Its run record could not be read just now. Nothing is shown as zero; try again shortly.", CHAIN_ID, g.headers);

  const cadence = (HOUSE_CADENCE_MIN as Record<string, number>)[slug] ?? null;
  const pause = pauseForSlug(slug);
  const last = runs[0] ?? null;
  return ok(
    {
      agent: { slug, tokenId: regs[slug]?.tokenId ?? null, ours: true, acts: "on our demo account, through sessions its owner granted" },
      mode: houseLive() ? "live" : "dry",
      paused: pause ? { since: pause.since, reason: pause.reason } : null,
      cadenceMinutes: cadence,
      // When its clock is next due to give it a turn, from its last turn; null when it has none on the clock.
      next: cadence && last && !pause ? new Date(Date.parse(last.at) + cadence * 60_000).toISOString() : null,
      runs: runs.map(shown),
      // Its newest live turn that sent something, however far back: null when it never has, undefined when it could not be read.
      lastAction: acted === undefined ? undefined : acted ? shown(acted) : null,
    },
    { chainId: CHAIN_ID, at: last?.at },
    g.headers,
  );
}
