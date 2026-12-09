/**
 * The free previews agents publish, and the inputs their price challenges name, from the census.
 *
 * Kept out of `listing.ts` because a preview is a whole document rather than a
 * signal, and only the agent page ever wants one.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Preview } from "@/lib/x402/quote";
import { getProbes } from "@/lib/data/probes";

let cached: Record<string, Preview> | null = null;

/**
 * The live census's reading first, the committed one after it. This read only
 * the file committed with the code (September), so what the census learned
 * since, the inputs a seller's 402 names among it, never reached a hire (9 Dec).
 */
export function previewFor(tokenId: string): Preview | null {
  const live = getProbes().previews?.[tokenId] as Preview | undefined;
  if (live && Array.isArray(live.inputs)) return live;
  if (!cached) {
    try {
      const raw = JSON.parse(
        readFileSync(join(process.cwd(), "src/data/probe.json"), "utf8"),
      ) as { previews?: Record<string, Preview> };
      cached = raw.previews ?? {};
    } catch {
      cached = {};
    }
  }
  return cached[tokenId] ?? null;
}
