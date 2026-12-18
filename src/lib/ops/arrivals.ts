/**
 * How people reach the Set and Earn pages, counted per day: from which ad
 * (its utm tags), which site (the referrer's host), or directly. Counts only,
 * kept in our own database: no cookie, no address, nothing about who came,
 * which is what the site's analytics promise. Link previewers and crawlers
 * are left out, so a count is a person following a link.
 */

import { after } from "next/server";
import { headers } from "next/headers";
import { sql as pg } from "@/lib/db/client";
import { ensureTables } from "@/lib/db/tables";
import { sourceOf } from "@/lib/ops/source";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora link|whatsapp|telegram|discord|vercel|curl|wget|python|node-fetch|headless/i;
export { sourceOf };

/** Counts this request as an arrival at `path`, after the page has been sent. */
/**
 * Only a visit to the site itself counts. A deployment's own address
 * (mandate-….vercel.app, the public preview) is ours to test on, and on 18 Dec
 * a test walk there was counted as a visitor arriving at /check. A local copy
 * counts into its own database.
 */
export const countedHost = (host: string | null | undefined): boolean => Boolean(host && /(^|\.)mandatemarkets\.com$|^(localhost|127\.0\.0\.1)$/i.test(host.replace(/:\d+$/, "")));

export async function countArrival(path: string, sp: Record<string, string | string[] | undefined>): Promise<void> {
  if (!pg) return;
  const h = await headers();
  if (!countedHost(h.get("x-forwarded-host") ?? h.get("host"))) return;
  if (BOT.test(h.get("user-agent") ?? "") || h.get("purpose") === "prefetch" || h.get("next-router-prefetch")) return;
  const source = sourceOf(sp, h.get("referer"), h.get("host") ?? "");
  try {
    after(async () => {
      await ensureTables();
      await pg!`insert into arrivals (day, path, source, n) values (current_date, ${path}, ${source}, 1) on conflict (day, path, source) do update set n = arrivals.n + 1`.catch(() => undefined);
    });
  } catch {
    /* outside a request: nothing to count */
  }
}

/** Marks an agent as checked today. */
export async function countCheck(tokenId: string): Promise<void> {
  if (!pg) return;
  await ensureTables();
  await pg`insert into checks_daily (day, token_id) values (current_date, ${tokenId}) on conflict do nothing`.catch(() => undefined);
}

/** The steps of a hire a visitor can reach, counted per day like arrivals: path "hire:<step>:<agent id>". */
export const FUNNEL_STEPS = ["open", "try", "funded", "paid"] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

/**
 * A visit, counted once a tab by the browser (lib/ops/funnel-client) on any page, cached or not:
 * path "visit:<landing page>", and also "back:<landing page>" when the browser first came in an earlier week.
 */
export async function countVisit(path: string, source: string, back: boolean): Promise<void> {
  if (!pg) return;
  await ensureTables();
  for (const key of back ? [`visit:${path}`, `back:${path}`] : [`visit:${path}`])
    await pg`insert into arrivals (day, path, source, n) values (current_date, ${key}, ${source}, 1) on conflict (day, path, source) do update set n = arrivals.n + 1`.catch(() => undefined);
}

/** A wallet connected by the visitor's press, once a tab: path "connect". */
export async function countConnect(source: string): Promise<void> {
  if (!pg) return;
  await ensureTables();
  await pg`insert into arrivals (day, path, source, n) values (current_date, 'connect', ${source}, 1) on conflict (day, path, source) do update set n = arrivals.n + 1`.catch(() => undefined);
}

export async function countStep(step: FunnelStep, tokenId: string, source: string): Promise<void> {
  if (!pg) return;
  await ensureTables();
  await pg`insert into arrivals (day, path, source, n) values (current_date, ${`hire:${step}:${tokenId}`}, ${source}, 1) on conflict (day, path, source) do update set n = arrivals.n + 1`.catch(() => undefined);
}

export { BOT };
