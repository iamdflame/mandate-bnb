/**
 * The site's funnel over a stretch of days, from the arrivals table's rows:
 * visits (by landing page and source), visits from browsers that first came
 * in an earlier week, wallets connected, and the hire drawer's steps. Pure,
 * so the weekly report and its test read the same arithmetic.
 *
 * Rows as lib/ops/arrivals files them: "visit:<page>", "back:<page>",
 * "connect", "hire:<step>:<agent>" (a testnet agent is "hire:<step>:97:<id>"),
 * and the server-counted "/check" and "/quest" kept from before 18 Dec.
 * A visit whose referrer is our own site ("internal": a link opened in a new
 * tab) is counted apart, not as an arrival.
 */

export interface ArrivalRow {
  day: string;
  path: string;
  source: string;
  n: number;
}

export interface SourceRow {
  source: string;
  visits: number;
  back: number;
  connects: number;
  open: number;
  tried: number;
  funded: number;
  paid: number;
}

export interface SiteFunnel {
  visits: number;
  back: number;
  /** Visits that began on a link from our own pages, in a new tab: not arrivals. */
  internal: number;
  connects: number;
  open: number;
  tried: number;
  funded: number;
  paid: number;
  testnet: { open: number; funded: number };
  /** Most visits first. */
  bySource: SourceRow[];
  /** Most visits first. */
  byLanding: { path: string; visits: number }[];
}

const STEP = /^hire:(open|try|funded|paid):(97:)?\d+$/;

export function siteFunnel(rows: ArrivalRow[]): SiteFunnel {
  const out: SiteFunnel = { visits: 0, back: 0, internal: 0, connects: 0, open: 0, tried: 0, funded: 0, paid: 0, testnet: { open: 0, funded: 0 }, bySource: [], byLanding: [] };
  const sources = new Map<string, SourceRow>();
  const landing = new Map<string, number>();
  const src = (s: string) => sources.get(s) ?? sources.set(s, { source: s, visits: 0, back: 0, connects: 0, open: 0, tried: 0, funded: 0, paid: 0 }).get(s)!;
  for (const r of rows) {
    if (r.path.startsWith("visit:")) {
      if (r.source === "internal") {
        out.internal += r.n;
        continue;
      }
      out.visits += r.n;
      src(r.source).visits += r.n;
      const page = r.path.slice("visit:".length);
      landing.set(page, (landing.get(page) ?? 0) + r.n);
    } else if (r.path.startsWith("back:")) {
      if (r.source === "internal") continue;
      out.back += r.n;
      src(r.source).back += r.n;
    } else if (r.path === "connect") {
      out.connects += r.n;
      src(r.source).connects += r.n;
    } else {
      const m = r.path.match(STEP);
      if (!m) continue;
      const step = m[1] as "open" | "try" | "funded" | "paid";
      if (m[2]) {
        if (step === "open") out.testnet.open += r.n;
        if (step === "funded") out.testnet.funded += r.n;
        continue;
      }
      const key = step === "try" ? "tried" : step;
      out[key] += r.n;
      src(r.source)[key] += r.n;
    }
  }
  out.bySource = [...sources.values()].sort((a, b) => b.visits - a.visits || b.paid - a.paid || a.source.localeCompare(b.source));
  out.byLanding = [...landing.entries()].map(([path, visits]) => ({ path, visits })).sort((a, b) => b.visits - a.visits || a.path.localeCompare(b.path));
  return out;
}
