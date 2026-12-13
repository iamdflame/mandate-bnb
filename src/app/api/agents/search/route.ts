/**
 * Search across the full index, server side.
 *
 * The index is ~2MB. Handing it to a client component would serialise all of
 * it into the RSC payload and ship it to every visitor to support a text box.
 * The page therefore receives only the classified agents it renders, and
 * search queries the rest here, ranked (lib/market/search): the agent named
 * first, then agents ready to hire, then the rest.
 */

import { live } from "@/lib/data/live";
import { searchRanked } from "@/lib/market/search";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  if (q.trim().length < 2) return Response.json({ agents: [] });
  // Who is ready to hire comes from the same readings every page uses.
  await live();
  const hits = await searchRanked(q, 48);
  return Response.json(
    { agents: hits.map((h) => ({ ...h.agent, short: h.short, ours: h.short !== null, hireable: h.hireable })) },
    { headers: { "cache-control": "public, max-age=60" } },
  );
}
