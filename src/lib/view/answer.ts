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

export type Drawn = DrawnHealth | DrawnRanking | DrawnGrid | DrawnRanges | DrawnPreview;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown, max = 240): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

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
      verdict: str(pick(o, ["verdict", "recommendation"])),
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
          note: str(pick(p, ["verdict", "note"]), 200),
        };
      })
      .filter((r): r is DrawnRanges["rows"][number] => r !== null && r.id !== "");
    if (rows.length) return { kind: "ranges", rows: rows.slice(0, 8) };
  }
  return null;
}

function preview(answer: unknown): DrawnPreview | null {
  if (!isObj(answer) || answer.preview !== true) return null;
  const returns = str(answer.returns, 400);
  if (!returns) return null;
  const examples = Array.isArray(answer.examples) ? answer.examples.map((e) => str(e, 160)).filter((e): e is string => Boolean(e)).slice(0, 4) : [];
  return { kind: "preview", returns, examples, note: str(answer.note, 240) };
}

/** Every shape an answer can be drawn as, most telling first. */
export function drawAnswer(raw: unknown): Drawn[] {
  const answer = parseAnswer(raw);
  const p = preview(answer);
  if (p) return [p];
  const found: (Drawn | null)[] = [health(answer), ranges(answer), grid(answer), ranking(answer)];
  return found.filter((d): d is Drawn => d !== null);
}
