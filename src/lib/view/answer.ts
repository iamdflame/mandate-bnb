/**
 * What an agent's answer can be drawn as.
 *
 * Agents answer in JSON of their own design. Five shapes recur across the
 * ones that can be hired here (read from their answers on 9 Dec): a Venus
 * health factor, a ranking of rates, a grid's levels, liquidity positions
 * against their ranges, and a preview of what a paid job returns. Each is
 * found wherever the agent put it (at the top, or one level down, as in
 * Brain on BNB's `free_reading`), and drawn only from values the agent sent:
 * nothing here is computed about the agent's subject, only laid out.
 */

export interface DrawnHealth {
  kind: "health";
  /** Null with `noDebt` when the account borrows nothing. */
  hf: number | null;
  noDebt: boolean;
  collateralUsd: number | null;
  debtUsd: number | null;
  liquidationPriceUsd: number | null;
  target: number | null;
  account: string | null;
  verdict: string | null;
}

export interface DrawnRanking {
  kind: "ranking";
  rows: { label: string; pct: number }[];
}

export interface DrawnGrid {
  kind: "grid";
  levels: { price: number; side: "buy" | "sell" | null; usd: number | null }[];
  price: number | null;
}

export interface DrawnRanges {
  kind: "ranges";
  rows: { id: string; label: string | null; lower: number; upper: number; now: number; inRange: boolean; closed: boolean; offPct: number | null; note: string | null }[];
}

export interface DrawnPreview {
  kind: "preview";
  returns: string;
  examples: string[];
  note: string | null;
}

/** One venue recommended, with its rate: a yield agent's pick for the amount it was asked about. */
export interface DrawnPick {
  kind: "pick";
  venue: string;
  pct: number;
  /** Which rate it stated: "Net realised APR", "Net APR", "APY". */
  basis: string;
  sizeUsd: number | null;
  /** Its own reason for advising against a move, when it gave one. */
  declined: string | null;
}

export type Drawn = DrawnHealth | DrawnRanking | DrawnGrid | DrawnRanges | DrawnPreview | DrawnPick;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown, max = 240): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
/**
 * An agent's own sentence, kept whole: the page clamps it by lines, with Read all (components/k/Clamp).
 * It was cut at 200 to 400 characters, mid-word and unmarked, inside "In its words" (13 Dec). Only an
 * absurd length is cut, at a word, and marked; the exact bytes stay under the drawing either way.
 */
const PROSE_MAX = 4000;
const prose = (v: unknown): string | null => {
  if (typeof v !== "string" || !v.trim()) return null;
  const t = v.trim();
  if (t.length <= PROSE_MAX) return t;
  const cut = t.slice(0, PROSE_MAX);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), PROSE_MAX - 40)).trimEnd()}…`;
};

/** The first value under any of these keys, in the order given. */
function pick(o: Obj, keys: string[]): unknown {
  for (const k of keys) if (k in o) return o[k];
  return undefined;
}

/** The answer itself and the objects one level down, where agents nest the reading. */
function layers(answer: unknown): Obj[] {
  if (!isObj(answer)) return [];
  const out: Obj[] = [answer];
  for (const v of Object.values(answer)) {
    if (isObj(v)) {
      out.push(v);
      for (const w of Object.values(v)) if (isObj(w)) out.push(w);
    }
  }
  return out;
}

/** An answer that came as a JSON string is read as the JSON. */
export function parseAnswer(answer: unknown): unknown {
  if (typeof answer !== "string") return answer;
  const t = answer.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return answer;
  try {
    return JSON.parse(t);
  } catch {
    return answer;
  }
}

const HF = ["healthFactor", "health_factor", "hf"];

function health(answer: unknown): DrawnHealth | null {
  /*
    The layer that says the most: Brain on BNB puts the number at the top and
    the collateral and debt beside it one level down (free_reading.position),
    so the first layer with a health factor drew a gauge with no figures.
  */
  let best: DrawnHealth | null = null;
  let bestFacts = -1;
  for (const o of layers(answer)) {
    const key = HF.find((k) => k in o);
    if (!key) continue;
    const hf = num(o[key]);
    const status = str(pick(o, ["status"]));
    const noDebt = hf === null && (o[key] === null || /no.?debt/i.test(status ?? ""));
    if (hf === null && !noDebt) continue;
    const d: DrawnHealth = {
      kind: "health",
      hf,
      noDebt,
      collateralUsd: num(pick(o, ["collateralUsd", "collateral_usd", "totalCollateralUsd"])),
      debtUsd: num(pick(o, ["borrowUsd", "borrowed_usd", "debtUsd", "debt_usd", "totalDebtUsd"])),
      liquidationPriceUsd: num(pick(o, ["primaryLiquidationPriceUsd", "liquidationPriceUsd", "liquidation_price_usd"])),
      target: num(pick(o, ["targetHealthFactor", "target_health_factor", "trigger"])),
      account: str(pick(o, ["wallet", "account", "address"]), 42),
      verdict: prose(pick(o, ["verdict", "recommendation"])),
    };
    const facts = [d.collateralUsd, d.debtUsd, d.liquidationPriceUsd, d.target, d.verdict].filter((x) => x !== null).length;
    if (facts > bestFacts) {
      best = d;
      bestFacts = facts;
    }
  }
  return best;
}

const LABEL = ["venue", "symbol", "name", "market", "protocol", "asset", "pool"];
const RATE = ["netRealisedAprPct", "realisedAprPct", "supply_apy_pct", "supplyApyPct", "apyPct", "aprPct", "apy_pct", "apr_pct", "rate_pct", "ratePct", "apy", "apr"];

const TICKER = /^(usdt|usdc|usd1|busd|fdusd|dai|usde|bnb|wbnb|eth|btc|btcb|cake|xvs|u|vai)$/i;

/** A key as a name: venusUsdt is "Venus USDT". A label the agent already capitalised (USDe, FDUSD) is kept as sent. */
function nice(key: string): string {
  if (/^[A-Z][A-Za-z0-9]{0,9}$/.test(key)) return key;
  return key
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .split(/\s+/)
    .map((w) => (TICKER.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

function ranking(answer: unknown): DrawnRanking | null {
  for (const o of layers(answer)) {
    // A list of venues, each with its rate.
    for (const [k, v] of Object.entries(o)) {
      if (!Array.isArray(v) || v.length < 2 || !/rank|venue|market|rate|pool|option/i.test(k)) continue;
      const rows = v
        .filter(isObj)
        .map((r) => {
          const label = str(pick(r, LABEL), 40);
          const rk = RATE.find((x) => num(r[x]) !== null);
          if (!label || !rk) return null;
          const val = num(r[rk])!;
          // A rate named apy or apr without "pct" is a fraction when it is under one.
          const pct = /pct/i.test(rk) || Math.abs(val) >= 1 ? val : val * 100;
          return { label, pct };
        })
        .filter((r): r is { label: string; pct: number } => r !== null);
      if (rows.length >= 2) return { kind: "ranking", rows: rows.sort((a, b) => b.pct - a.pct).slice(0, 10) };
    }
    // A map of names to rates, as in {"FDUSD": 5.29, "USDT": 3.33}.
    for (const [k, v] of Object.entries(o)) {
      if (!isObj(v) || !/rate|apy|apr/i.test(k)) continue;
      const pctKey = /pct|percent/i.test(k);
      const rows = Object.entries(v)
        .map(([label, x]) => {
          const val = num(x);
          if (val === null || !/^[A-Za-z0-9 ._-]{1,32}$/.test(label)) return null;
          // Inside a rates object, a key that names a rate is one; any other number (a block count) is not.
          if (!pctKey && !/apr|apy|rate/i.test(label)) return null;
          const pct = pctKey || Math.abs(val) >= 1 ? val : val * 100;
          return { label: nice(label.replace(/(Apr|Apy|Rate)$/, "")), pct };
        })
        .filter((r): r is { label: string; pct: number } => r !== null);
      if (rows.length >= 2) return { kind: "ranking", rows: rows.sort((a, b) => b.pct - a.pct).slice(0, 10) };
    }
  }
  return null;
}

function grid(answer: unknown): DrawnGrid | null {
  for (const o of layers(answer)) {
    const levels = o.levels;
    if (!Array.isArray(levels) || levels.length < 2) continue;
    const rows = levels
      .filter(isObj)
      .map((l) => {
        const price = num(pick(l, ["price", "priceUsd", "price_usd"]));
        if (price === null) return null;
        const side = str(l.side)?.toLowerCase();
        return { price, side: side === "buy" || side === "sell" ? side : null, usd: num(pick(l, ["allocation_usd", "allocationUsd", "usd", "sizeUsd"])) } as DrawnGrid["levels"][number];
      })
      .filter((l): l is DrawnGrid["levels"][number] => l !== null);
    if (rows.length < 2) continue;
    return { kind: "grid", levels: rows.sort((a, b) => b.price - a.price), price: num(pick(o, ["current_price", "currentPrice", "priceUsdtPerBnb", "price"])) };
  }
  return null;
}

function ranges(answer: unknown): DrawnRanges | null {
  for (const o of layers(answer)) {
    const list = o.positions;
    if (!Array.isArray(list) || !list.length) continue;
    const rows = list
      .filter(isObj)
      .map((p) => {
        const range = Array.isArray(p.range) ? p.range : null;
        const lower = num(pick(p, ["tick_lower", "tickLower"])) ?? num(range?.[0]);
        const upper = num(pick(p, ["tick_upper", "tickUpper"])) ?? num(range?.[1]);
        const now = num(pick(p, ["current_tick", "tick", "currentTick"]));
        if (lower === null || upper === null || now === null) return null;
        const inRange = typeof p.in_range === "boolean" ? p.in_range : typeof p.inRange === "boolean" ? p.inRange : now >= lower && now < upper;
        const room = isObj(p.room) ? p.room : null;
        const below = num(room?.to_lower_pct);
        const above = num(room?.to_upper_pct);
        // How far out, as the agent stated it: the distance to the nearer edge when it gave one.
        const offPct = !inRange && below !== null && above !== null ? Math.min(Math.abs(below), Math.abs(above)) : null;
        return {
          id: String(pick(p, ["position", "tokenId", "id"]) ?? ""),
          label: str(pick(p, ["pair", "pool_name"]), 40),
          lower,
          upper,
          now,
          inRange,
          closed: p.closed === true,
          offPct,
          note: prose(pick(p, ["verdict", "note"])),
        };
      })
      .filter((r): r is DrawnRanges["rows"][number] => r !== null && r.id !== "");
    if (rows.length) return { kind: "ranges", rows: rows.slice(0, 8) };
  }
  return null;
}

function preview(answer: unknown): DrawnPreview | null {
  if (!isObj(answer) || answer.preview !== true) return null;
  const returns = prose(answer.returns);
  if (!returns) return null;
  const examples = Array.isArray(answer.examples) ? answer.examples.map((e) => prose(e)).filter((e): e is string => Boolean(e)).slice(0, 4) : [];
  return { kind: "preview", returns, examples, note: prose(answer.note) };
}

/** A pick's rate keys, the net figure first: what the money would earn after the cost of moving it. */
const PICK_RATE: [string, string][] = [
  ["netRealisedAprPct", "Net realised APR"],
  ["net_realised_apr_pct", "Net realised APR"],
  ["netAprPct", "Net APR"],
  ["net_apr_pct", "Net APR"],
  ["netApyPct", "Net APY"],
  ["net_apy_pct", "Net APY"],
  ["realisedAprPct", "Realised APR"],
  ["aprPct", "APR"],
  ["apr_pct", "APR"],
  ["apyPct", "APY"],
  ["apy_pct", "APY"],
  ["supplyApyPct", "Supply APY"],
  ["supply_apy_pct", "Supply APY"],
];

/** A venue as sent; one sent all in lower case ("venus") gets its capital, nothing else. */
const venueName = (v: string) => (v === v.toLowerCase() ? v.charAt(0).toUpperCase() + v.slice(1) : v);

function pickOf(answer: unknown): DrawnPick | null {
  for (const o of layers(answer)) {
    const venue = str(pick(o, ["venue", "recommendedVenue", "recommended_venue"]), 48);
    if (!venue) continue;
    const rk = PICK_RATE.find(([k]) => num(o[k]) !== null);
    if (!rk) continue;
    return {
      kind: "pick",
      venue: venueName(venue),
      pct: num(o[rk[0]])!,
      basis: rk[1],
      sizeUsd: num(pick(o, ["sizeUsd", "size_usd", "amountUsd", "amount_usd"])),
      declined: prose(pick(o, ["declineReason", "decline_reason"])),
    };
  }
  return null;
}

/** Every shape an answer can be drawn as, most telling first. */
export function drawAnswer(raw: unknown): Drawn[] {
  const answer = parseAnswer(raw);
  const p = preview(answer);
  if (p) return [p];
  // A ranking of two or more says more than one pick; a pick stands in when there is no ranking.
  const found: (Drawn | null)[] = [health(answer), ranges(answer), grid(answer), ranking(answer) ?? pickOf(answer)];
  return found.filter((d): d is Drawn => d !== null);
}

/** The one figure an answer leads with, for lining several agents' answers up. */
export interface Headline {
  label: string;
  value: string;
  /** The number itself, for telling whether agents agree; null when the figure is not one number. */
  n: number | null;
  /** Positions: how many it counted, beside how many of them are in range (`n`). */
  of?: number;
}

const fig = (n: number, digits = 2) => n.toLocaleString("en-US", { maximumFractionDigits: digits });

/**
 * What an answer leads with, from its first drawing: a health factor, the best
 * rate, a grid's span, how many positions sit in range. A preview of paid work
 * leads with no figure. Every value is one the agent sent.
 */
export function headline(drawn: Drawn[]): Headline | null {
  const d = drawn[0];
  if (!d) return null;
  switch (d.kind) {
    case "health":
      if (d.noDebt || d.hf === null) return { label: "Health factor", value: "No debt", n: null };
      // Two places, as the gauge draws it.
      return { label: "Health factor", value: d.hf.toFixed(2), n: d.hf };
    case "ranking": {
      const top = d.rows[0];
      return top ? { label: "Best rate", value: `${fig(top.pct)}% ${top.label}`, n: top.pct } : null;
    }
    case "grid": {
      const hi = d.levels[0]!.price;
      const lo = d.levels[d.levels.length - 1]!.price;
      return { label: "Grid", value: `${d.levels.length} levels, ${fig(lo)} to ${fig(hi)}`, n: d.levels.length };
    }
    case "ranges": {
      const open = d.rows.filter((r) => !r.closed);
      const inside = open.filter((r) => r.inRange).length;
      return { label: "In range", value: `${inside} of ${open.length}`, n: inside, of: open.length };
    }
    case "pick":
      return { label: "Best rate", value: `${fig(d.pct)}% ${d.venue}`, n: d.pct };
    case "preview":
      return null;
  }
}

/** Numbers that agree: every one within half a percent of the middle one. Needs two or more. */
export function agree(values: number[]): boolean | null {
  if (values.length < 2) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s[Math.floor(s.length / 2)]!;
  return s.every((v) => Math.abs(v - mid) <= Math.max(Math.abs(mid) * 0.005, 1e-9));
}

/** The figures that are facts about the wallet, which agents asked the same question should agree on. */
export const FACTS = new Set(["Health factor", "In range"]);

/**
 * What agents asked the same question agree on, from their headlines:
 *
 *   same    every one read the same figure (a health factor within half a
 *           percent, "No debt" only with "No debt"; positions by both counts)
 *   counts  positions: the same number in range, out of different counts
 *           (one agent counts closed positions, another does not)
 *   split   they read different figures
 *
 * Null when fewer than two read it, or when the figure is a choice each agent
 * makes (a best rate, a grid) rather than a fact about the wallet.
 */
export type Consensus = { kind: "same"; value: string } | { kind: "counts"; inside: number; totals: number[] } | { kind: "split" };

export function consensus(heads: Headline[]): Consensus | null {
  if (heads.length < 2) return null;
  const first = heads[0]!;
  if (!FACTS.has(first.label) || heads.some((h) => h.label !== first.label)) return null;
  if (first.label === "Health factor") {
    const nums = heads.map((h) => h.n);
    if (nums.every((n) => n === null)) return { kind: "same", value: first.value };
    if (nums.some((n) => n === null)) return { kind: "split" };
    if (!agree(nums as number[])) return { kind: "split" };
    // Agreeing within half a percent can still differ in the last place shown: say the span, not one of them.
    const lo = Math.min(...(nums as number[])).toFixed(2);
    const hi = Math.max(...(nums as number[])).toFixed(2);
    return { kind: "same", value: lo === hi ? lo : `${lo} to ${hi}` };
  }
  if (new Set(heads.map((h) => h.n)).size > 1) return { kind: "split" };
  const totals = [...new Set(heads.map((h) => h.of ?? 0))].sort((a, b) => a - b);
  return totals.length === 1 ? { kind: "same", value: first.value } : { kind: "counts", inside: first.n ?? 0, totals };
}

/** Whether they agree outright: true only when every one read the same figure. */
export function agreeOn(heads: Headline[]): boolean | null {
  const c = consensus(heads);
  return c === null ? null : c.kind === "same";
}
