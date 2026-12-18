/**
 * The browser's half of the funnel: where this visit came from, noted once
 * when it lands and counted then (a visit, by landing page and source), then
 * a count when a wallet connects, and when a visitor opens a hire, tries an
 * agent free, or pays. Counts only, the same as arrivals: no cookie, no
 * address, nothing about who it is.
 *
 * A returning visitor is told apart without an identity: the browser keeps
 * the week of its first visit (the same number for everyone who came that
 * week) and says only whether this visit is in a later week.
 */

import { landingPath, sourceOf, weekIndex } from "@/lib/ops/source";

const KEY = "landing:source";
const FIRST_WEEK = "mandate:first-week";
type Step = "open" | "try" | "funded" | "paid";

function send(body: Record<string, unknown>): void {
  const json = JSON.stringify(body);
  try {
    if (navigator.sendBeacon?.("/api/v1/funnel", new Blob([json], { type: "application/json" }))) return;
  } catch {
    /* fall back to fetch */
  }
  void fetch("/api/v1/funnel", { method: "POST", headers: { "content-type": "application/json" }, body: json, keepalive: true }).catch(() => undefined);
}

function landedFrom(): string {
  try {
    return sessionStorage.getItem(KEY) ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** Whether this browser first came in an earlier week; the first visit records its week. */
function cameBefore(): boolean {
  try {
    const now = weekIndex(Date.now());
    const first = Number(localStorage.getItem(FIRST_WEEK));
    if (Number.isFinite(first) && first > 0) return first < now;
    localStorage.setItem(FIRST_WEEK, String(now));
  } catch {
    /* No storage: counted as a first visit. */
  }
  return false;
}

/** Notes the visit's source on its first page, and counts the visit; later pages in the tab keep it and count nothing. */
export function rememberLanding(): void {
  let source: string;
  try {
    if (sessionStorage.getItem(KEY)) return;
    source = sourceOf(Object.fromEntries(new URLSearchParams(window.location.search)), document.referrer || null, window.location.host);
    sessionStorage.setItem(KEY, source);
  } catch {
    /* No storage: nothing to keep the visit to one count, so none is sent. */
    return;
  }
  // A browser driven by a program (Playwright, Selenium, a headless crawler) says so; our own screenshot runs counted four visits on 18 Dec.
  if (navigator.webdriver) return;
  send({ step: "visit", path: landingPath(window.location.pathname), source, back: cameBefore() });
}

/** A wallet connected by the visitor's own press, counted once a tab. */
export function trackConnect(): void {
  if (navigator.webdriver) return;
  try {
    if (sessionStorage.getItem("funnel:connect")) return;
    sessionStorage.setItem("funnel:connect", "1");
  } catch {
    return;
  }
  send({ step: "connect", source: landedFrom() });
}

export function track(step: Step, tokenId: string): void {
  if (navigator.webdriver) return;
  send({ step, tokenId, source: landedFrom() });
}
