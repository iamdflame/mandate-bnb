/**
 * A position, what is wrong with it, and who answered when we called them.
 *
 * The two halves of this product have never been joined. One half knows that
 * roughly a quarter of live PancakeSwap V3 positions are sitting outside their
 * range earning nothing; the other half knows which agents answer the phone.
 * Nobody has ever been able to walk in with a position and walk out with an
 * agent, which is the entire transaction this marketplace exists to host.
 *
 * The findings here are deliberately conservative. A position we cannot price
 * is still reported as in or out of range, and a position whose pool we cannot
 * read is reported as unknown rather than guessed at.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isAddress, type Address } from "viem";
import type { Category } from "@/lib/config";
import {
  currentBlock,
  positionIdsOf,
  readPositions,
  readIdle,
  readVenus,
  HF_BANDS,
  rangeInPrices,
  showPrice,
  type IdleReading,
  type PositionReading,
  type VenusReading,
} from "./positions";

export type Finding =
  | {
      kind: "out-of-range";
      severity: "act" | "watch";
      tokenId: string;
      pair: string;
      ticksOut: number;
      title: string;
      detail: string;
      category: Category;
    }
  | {
      kind: "in-range";
      severity: "fine";
      tokenId: string;
      pair: string;
      title: string;
      detail: string;
      category: Category;
    }
  | {
      kind: "closed";
      severity: "fine";
      tokenId: string;
      pair: string;
      title: string;
      detail: string;
      category: Category;
    }
  | {
      kind: "unknown";
      severity: "watch";
      tokenId: string;
      pair: string;
      title: string;
      detail: string;
      category: Category;
    }
  | {
      kind: "not-found";
      severity: "watch";
      tokenId: string;
      pair: string;
      title: string;
      detail: string;
      category: Category;
    }
  | {
      kind: "idle-cash";
      severity: "watch";
      tokenId: null;
      pair: string;
      title: string;
      detail: string;
      category: Category;
    }
  | {
      kind: "liquidatable" | "thin-headroom" | "healthy" | "venus-partial";
      severity: "act" | "watch" | "fine";
      tokenId: null;
      pair: string;
      title: string;
      detail: string;
      category: Category;
    };

export interface Diagnosis {
  input: string;
  kind: "wallet" | "position";
  blockNumber: string;
  positions: PositionReading[];
  venus: VenusReading | null;
  idle: IdleReading | null;
  findings: Finding[];
  /** Categories worth hiring for, most urgent first. */
  needed: Category[];
  /** What could not be read this time, in words: findings are silent about these, not clear of them. */
  unread: string[];
  /** Population context, from the committed report. */
  population: { outOfRange: number; live: number; share: number; anchorBlock: number; anchorDate: string | null } | null;
}

/**
 * When each anchor block was mined, read once from the chain, so the figure
 * says when it was measured rather than leaving a block number to decode. An
 * anchor missing here shows its block alone.
 */
const ANCHOR_DATES: Record<number, string> = { 119939676: "2026-09-04T15:06:09.000Z" };

/** The one committed figure this page leans on, read rather than retyped. */
export function population(): Diagnosis["population"] {
  try {
    const raw = JSON.parse(
      readFileSync(join(process.cwd(), "docs/advantage/results/EXPLORE.json"), "utf8"),
    ) as { live?: number; outOfRange?: number; anchorBlock?: number };
    if (!raw.live || !raw.outOfRange) return null;
    return {
      outOfRange: raw.outOfRange,
      live: raw.live,
      share: (raw.outOfRange / raw.live) * 100,
      anchorBlock: raw.anchorBlock ?? 0,
      anchorDate: raw.anchorBlock ? (ANCHOR_DATES[raw.anchorBlock] ?? null) : null,
    };
  } catch {
    return null;
  }
}

const pairOf = (p: PositionReading) =>
  `${p.symbol0 ?? p.token0.slice(0, 6)}/${p.symbol1 ?? p.token1.slice(0, 6)} ${p.fee / 10_000}%`;

/** One position in words. Pure, for tests. */
export function positionFinding(p: PositionReading): Finding {
  const pair = pairOf(p);
  const r = rangeInPrices(p);
  if (p.closed) {
    return {
      kind: "closed",
      severity: "fine",
      tokenId: p.tokenId,
      pair,
      title: `Position #${p.tokenId} is closed`,
      detail: "Its liquidity is zero, so there is nothing in it to manage.",
      category: "rebalancing",
    };
  }
  if (p.inRange === null) {
    return {
      kind: "unknown",
      severity: "watch",
      tokenId: p.tokenId,
      pair,
      title: `Position #${p.tokenId} could not be checked`,
      detail:
        "Its pool would not answer, so we cannot say whether it is in range. That is our reading failing, not a finding about the position.",
      category: "rebalancing",
    };
  }
  if (!p.inRange) {
    return {
      kind: "out-of-range",
      severity: "act",
      tokenId: p.tokenId,
      pair,
      ticksOut: p.ticksOut,
      title: `Position #${p.tokenId} is out of range and earning nothing`,
      detail: r
        ? `${r.base} is at ${showPrice(r.now)} ${r.quote}, ${Math.max(0.1, r.outBy * 100).toFixed(1)}% ${r.side} its range of ${showPrice(r.low)} to ${showPrice(r.high)} ${r.quote}. Liquidity outside the range collects no fees.`
        : `The ${pair} pool is trading ${p.ticksOut.toLocaleString("en-GB")} ticks outside its range of ${p.tickLower.toLocaleString("en-GB")} to ${p.tickUpper.toLocaleString("en-GB")}. Liquidity outside the range collects no fees.`,
      category: "rebalancing",
    };
  }
  return {
    kind: "in-range",
    severity: "fine",
    tokenId: p.tokenId,
    pair,
    title: `Position #${p.tokenId} is in range`,
    detail: r
      ? `${r.base} is at ${showPrice(r.now)} ${r.quote}, inside its range of ${showPrice(r.low)} to ${showPrice(r.high)} ${r.quote}, so it is earning fees. A rebalancer would watch it rather than move it.`
      : `The ${pair} pool is inside its range, so it is earning fees. A rebalancer would watch it rather than move it.`,
    category: "rebalancing",
  };
}

/** "Health factor 2.40 ($0.25 collateral, $0.08 debt)", or nothing when unread. */
function hfLine(v: VenusReading): string {
  if (v.healthFactor === undefined) return "";
  if (v.healthFactor === null) return " It has no debt, so there is no health factor to watch.";
  return ` Health factor ${v.healthFactor.toFixed(2)}: $${(v.collateralUsd ?? 0).toFixed(2)} of collateral against $${(v.borrowUsd ?? 0).toFixed(2)} of debt, priced by Venus's own oracle. Below 1.00 it can be liquidated.`;
}

/** A Venus account in words. Pure, for tests. */
export function venusFinding(v: VenusReading): Finding | null {
  if (!v.active) return null;
  if (v.shortfallUsd > 0 || (typeof v.healthFactor === "number" && v.healthFactor < 1)) {
    return {
      kind: "liquidatable",
      severity: "act",
      tokenId: null,
      pair: "Venus",
      title: "This Venus position is already liquidatable",
      detail: `It is $${v.shortfallUsd.toFixed(2)} underwater. Anybody can liquidate it right now, and the penalty comes out of its collateral.${hfLine(v)}`,
      category: "health-factor",
    };
  }
  /*
    Severity follows the health factor, the one number that says how close a
    loan is to liquidation. It used to follow spare borrowing capacity in
    dollars (under $50 was "very little headroom"), so a $4 loan at health
    factor 51 was flagged and a $1m loan at 1.05 was not (9 Dec).
  */
  const hf = v.healthFactor;
  // Supplied to a market without entering it: earning, not collateral, nothing borrowed (how Yield-1 supplies).
  if (hf === null && v.assetsIn === 0 && (v.suppliedUsd ?? 0) > 0) {
    const what = [...new Set((v.supplies ?? []).map((s) => s.symbol))].join(" and ");
    return {
      kind: "healthy",
      severity: "fine",
      tokenId: null,
      pair: "Venus",
      title: "Supplied to Venus, with no loan",
      detail: `$${(v.suppliedUsd ?? 0).toFixed(2)}${what ? ` of ${what}` : ""} is supplied to Venus and earns its interest. None of it is collateral and nothing is borrowed, so nothing can be liquidated.`,
      category: "health-factor",
    };
  }
  if (hf === null) {
    return {
      kind: "healthy",
      severity: "fine",
      tokenId: null,
      pair: "Venus",
      title: "This Venus position has no debt",
      detail: `It supplies collateral and borrows nothing, so it cannot be liquidated. Spare borrowing capacity is $${v.liquidityUsd.toFixed(2)}.`,
      category: "health-factor",
    };
  }
  if (hf === undefined) {
    return {
      kind: "venus-partial",
      severity: "watch",
      tokenId: null,
      pair: "Venus",
      title: "This Venus loan is not liquidatable now",
      detail: `Venus reports no shortfall and $${v.liquidityUsd.toFixed(2)} of spare borrowing capacity, but its health factor could not be read this time, so we cannot say how close it is. Check again in a minute.`,
      category: "health-factor",
    };
  }
  if (hf < HF_BANDS.danger) {
    return {
      kind: "thin-headroom",
      severity: "act",
      tokenId: null,
      pair: "Venus",
      title: "This Venus loan is close to liquidation",
      detail: `A small move in the wrong direction makes it liquidatable, and liquidation is automatic.${hfLine(v)}`,
      category: "health-factor",
    };
  }
  if (hf < HF_BANDS.thin) {
    return {
      kind: "thin-headroom",
      severity: "watch",
      tokenId: null,
      pair: "Venus",
      title: "This Venus loan has thin headroom",
      detail: `If its collateral fell about ${Math.round((1 - 1 / hf) * 100)}% while its debt held still, it could be liquidated.${hfLine(v)}`,
      category: "health-factor",
    };
  }
  return {
    kind: "healthy",
    severity: "fine",
    tokenId: null,
    pair: "Venus",
    title: "This Venus loan is healthy",
    detail: `No shortfall, and plenty of room before liquidation. A monitor would watch it rather than act.${hfLine(v)}`,
    category: "health-factor",
  };
}

/** A dollar of idle cash is noise; five is a finding. */
const IDLE_THRESHOLD_USD = 1;

/** "43,352.37": the same grouping the check page's totals use, so one figure never shows two ways. */
const dollars = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function idleFinding(i: IdleReading): Finding | null {
  if (i.totalUsd < IDLE_THRESHOLD_USD) return null;
  const list = i.holdings
    .sort((a, b) => b.usd - a.usd)
    .map((h) => `${h.symbol} ${h.amount < 0.01 ? h.amount.toFixed(6) : dollars(h.amount)} ($${dollars(h.usd)})`)
    .join(", ");
  return {
    kind: "idle-cash",
    severity: "watch",
    tokenId: null,
    pair: "Wallet",
    title: `$${dollars(i.totalUsd)} is sitting in the wallet doing nothing`,
    detail: `${list}. Held, not supplied or pooled anywhere, so it earns nothing. Keep some BNB for gas; the rest is what a yield agent would place. BNB priced at $${dollars(i.bnbUsd)} from the WBNB/USDT pool.`,
    category: "yield-optimisation",
  };
}

export async function diagnose(input: string, hires?: Map<string, number>): Promise<Diagnosis | null> {
  const trimmed = input.trim();
  const isWallet = isAddress(trimmed);
  const isPosition = /^\d+$/.test(trimmed);
  if (!isWallet && !isPosition) return null;

  const blockNumber = (await currentBlock().catch(() => 0n)).toString();

  let positions: PositionReading[] = [];
  let venus: VenusReading | null = null;
  let idle: IdleReading | null = null;

  /*
    What could not be read is said, never left to look like an empty wallet. A
    node that failed once made every read here come back blank, and the page
    told the owner "Nothing needs doing" (status beat 1, 5 Nov). Each is asked
    twice; the chain failing outright throws, which the page words as that.
  */
  const unread: string[] = [];
  if (isWallet) {
    const read = async <T,>(what: string, fn: () => Promise<T | null>): Promise<T | null> => {
      const first = await fn().catch(() => null);
      if (first !== null) return first;
      await new Promise((ok) => setTimeout(ok, 400));
      const second = await fn().catch(() => null);
      if (second === null) unread.push(what);
      return second;
    };
    const wallet = trimmed as Address;
    const [p, v, i] = await Promise.all([
      read("PancakeSwap positions", async () => readPositions(await positionIdsOf(wallet))),
      read("Venus borrowing", () => readVenus(wallet)),
      read("wallet balances", () => readIdle(wallet)),
    ]);
    if (unread.length === 3) throw new Error("the chain did not answer");
    positions = p ?? [];
    venus = v;
    idle = i;
    // Venus answered but not with what was supplied outside the collateral markets: a hole, so a total is never short.
    if (v && v.suppliedUsd === undefined) unread.push("Venus supply");
  } else {
    // A failed read throws here: only a position manager that answered and refused the id means "not recognised" below.
    positions = await readPositions([BigInt(trimmed)]);
  }

  const findings: Finding[] = positions.map(positionFinding);

  /*
    An id the position manager will not answer for is a finding, not a blank.

    A burned NFT reverts `positions(tokenId)`, and dropping the row left the
    page showing nothing at all for an id somebody had just typed in. An empty
    result that looks identical to "we found no problems" is the worst possible
    answer to a question about money.
  */
  if (isPosition && positions.length === 0) {
    findings.push({
      kind: "not-found",
      severity: "watch",
      tokenId: trimmed,
      pair: "PancakeSwap V3",
      title: `PancakeSwap does not recognise position #${trimmed}`,
      detail:
        "The position manager will not answer for that id. That usually means the position was closed and its NFT burned, or the number belongs to a different chain. Check the number on the position itself.",
      category: "rebalancing",
    });
  }
  const v = venus ? venusFinding(venus) : null;
  if (v) findings.push(v);
  const i = idle ? idleFinding(idle) : null;
  if (i) findings.push(i);

  const rank = { act: 0, watch: 1, fine: 2 } as const;
  findings.sort((a, b) => rank[a.severity] - rank[b.severity]);

  const needed = [
    ...new Set(findings.filter((f) => f.severity !== "fine").map((f) => f.category)),
  ];

  return {
    input: trimmed,
    kind: isWallet ? "wallet" : "position",
    blockNumber,
    positions,
    venus,
    idle,
    findings,
    needed,
    unread,
    population: population(),
  };
}
