/**
 * How the desk says a hire, a job with capital and an amount.
 *
 * The 13 Dec audit read the desk as the least true page on the site: jobs our
 * own clock halted in September drawn at work, "0.0002" with no unit, "Ahead
 * of the benchmark by -1.42%", one agent under three names. Each rule is
 * written once here, pure, so the browser, the server and a test agree.
 */

import { formatUnits } from "viem";
import { FOUNDERS } from "@/components/builders/house";
import { shortHex } from "./format";

/* -------------------------------------------------------------- amounts */

interface Token {
  symbol: string;
  decimals: number;
  /** A dollar stablecoin: said in dollars, with the token in small type. */
  dollar: boolean;
}

const BNB: Token = { symbol: "BNB", decimals: 18, dollar: false };

/** The tokens a hire here is paid in, by lowercase address (all 18 decimals on BNB Smart Chain). */
const TOKENS: Record<string, Token> = {
  "0x8d0d000ee44948fc98c9b98a4fa4921476f08b0d": { symbol: "USD1", decimals: 18, dollar: true },
  "0x55d398326f99059ff775485246999027b3197955": { symbol: "USDT", decimals: 18, dollar: true },
  "0xce24439f2d9c6a2289f741120fe202248b666666": { symbol: "$U", decimals: 18, dollar: true },
  "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d": { symbol: "USDC", decimals: 18, dollar: true },
  "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c": { symbol: "WBNB", decimals: 18, dollar: false },
};

/** The token a hire was paid in, by its address ("BNB" or the zero address for BNB); an unknown one by its short address. */
export function tokenOf(asset: string | null | undefined): Token {
  if (!asset || /^bnb$/i.test(asset) || /^0x0{40}$/i.test(asset)) return BNB;
  return TOKENS[asset.toLowerCase()] ?? { symbol: `token ${shortHex(asset)}`, decimals: 18, dollar: false };
}

/** A token amount as a person reads it: at most four decimals, and "under 0.0001" rather than a misleading 0. */
export function numberText(v: number): string {
  if (!Number.isFinite(v)) return "";
  if (v > 0 && v < 0.0001) return "under 0.0001";
  return v.toLocaleString("en-GB", { maximumFractionDigits: 4 });
}

/** Dollars: cents always shown, up to four decimals for a price under a cent, "under $0.0001" below that. */
export function dollarText(v: number): string {
  if (!Number.isFinite(v)) return "";
  if (v > 0 && v < 0.0001) return "under $0.0001";
  const places = v.toFixed(4).replace(/0+$/, "").split(".")[1]?.length ?? 0;
  return `$${v.toLocaleString("en-GB", { minimumFractionDigits: Math.max(2, places), maximumFractionDigits: Math.max(2, places) })}`;
}

/**
 * An amount in its unit. A dollar stablecoin reads "$0.05" with its token
 * ("USD1") to set in small type beside it; anything else reads "0.0002 BNB".
 * Null for exactly zero: what zero means differs by place (nothing yet,
 * nothing left), so the caller says it in words.
 */
export function amountText(raw: string | bigint | null | undefined, asset: string | null | undefined): { main: string; token: string | null } | null {
  if (raw === null || raw === undefined || raw === "") return null;
  let wei: bigint;
  try {
    wei = BigInt(raw);
  } catch {
    return null;
  }
  if (wei === 0n) return null;
  const t = tokenOf(asset);
  const v = Number(formatUnits(wei, t.decimals));
  return t.dollar ? { main: dollarText(v), token: t.symbol } : { main: `${numberText(v)} ${t.symbol}`, token: null };
}

/** BNB in wei, in one string: "0.0002 BNB", "under 0.0001 BNB"; `zero` says what nothing means here. */
export function bnbText(wei: string | bigint, zero = "None"): string {
  return amountText(wei, "BNB")?.main ?? zero;
}

/* ------------------------------------------------------ jobs with capital */

export interface JobLike {
  id: number;
  state: number;
  canonical: boolean;
}

/**
 * Our own September tests (#0 to #4 on the canonical market) still read
 * Active on chain, but the clock no longer marks them (lib/market/epochs), so
 * they are halted, not running. The same test /jobs uses.
 */
export function isHalted(m: JobLike, epochsFrom: number): boolean {
  return m.canonical && m.state === 1 && m.id < epochsFrom;
}

/** The pose a job's agent is drawn in: at work only while the job is really running. */
export function jobPose(m: JobLike, epochsFrom: number): "working" | "ready" | "dozing" {
  if (m.canonical && m.state === 1 && !isHalted(m, epochsFrom)) return "working";
  if (m.canonical && m.state === 0) return "ready";
  return "dozing";
}

const STATE_WORD = ["Waiting for an agent", "Running", "Finished", "Cancelled", "Ended early"] as const;

/** What a job is, in one or two words, as its tag says it. */
export function jobStatus(m: JobLike & { deployment: string }, epochsFrom: number): string {
  if (!m.canonical) return `Left on ${m.deployment}`;
  if (isHalted(m, epochsFrom)) return "Halted";
  return STATE_WORD[m.state] ?? `State ${m.state}`;
}

/** Cumulative alpha against the benchmark, signed in words, never "ahead by -1.42%". */
export function alphaWords(bps: number): string {
  const pct = (Math.abs(bps) / 100).toFixed(2);
  if (pct === "0.00") return "Level with the benchmark";
  return bps < 0 ? `Behind the benchmark by ${pct}%` : `Ahead of the benchmark by ${pct}%`;
}

/* ----------------------------------------------------------------- hires */

export interface HireLike {
  kind: "paid-call" | "market-job" | "escrow-job";
  agentId: string;
  agentName: string | null;
  tx: string | null;
  completed: boolean;
  onChain: boolean;
  at: string | null;
  sponsored: boolean;
}

/** A wallet's own hires: the calls we paid for a visitor are ours, not theirs. The desk and the wallet menu count the same list. */
export function ownHires<T extends { sponsored: boolean }>(list: T[]): T[] {
  return list.filter((h) => !h.sponsored);
}

/**
 * An agent's name as the desk shows it. Our four by the names they go by
 * (FOUNDERS), always marked ours; anyone else by the name the registry, or
 * the hire's own record, gives; an id with no name as "Agent #id"; and never
 * "Agent #" with nothing after it.
 */
export function agentLabel(agentId: string | null | undefined, name: string | null | undefined, ours: ReadonlySet<string> = new Set()): { name: string; ours: boolean; named: boolean } {
  const id = agentId?.trim() ?? "";
  const founder = id ? FOUNDERS.find((f) => f.id === id) : undefined;
  if (founder) return { name: founder.name, ours: true, named: true };
  const n = name?.trim();
  if (n) return { name: n, ours: ours.has(id), named: true };
  if (id) return { name: `Agent #${id}`, ours: ours.has(id), named: false };
  return { name: "An agent we could not name", ours: false, named: false };
}

/**
 * Where "Rate this hire" goes: once per agent, on its latest hire that can be
 * rated (a delivered call or escrowed job with its transaction on chain) and
 * has not been. Returns those hires' transactions, lowercase.
 */
export function rateTargets(hires: HireLike[], ratedHireTxs: Iterable<string | null | undefined>): Set<string> {
  const rated = new Set([...ratedHireTxs].filter((t): t is string => Boolean(t)).map((t) => t.toLowerCase()));
  const latest = new Map<string, HireLike>();
  for (const h of hires) {
    const can = (h.kind === "paid-call" || (h.kind === "escrow-job" && h.completed)) && h.tx && h.onChain && !h.sponsored && h.agentId && !rated.has(h.tx.toLowerCase());
    if (!can) continue;
    const seen = latest.get(h.agentId);
    if (!seen || (h.at ?? "") > (seen.at ?? "")) latest.set(h.agentId, h);
  }
  return new Set([...latest.values()].map((h) => h.tx!.toLowerCase()));
}

/* --------------------------------------------------------------- network */

const CHAINS: Record<number, string> = { 1: "Ethereum", 10: "OP Mainnet", 56: "BNB Smart Chain", 97: "BNB Smart Chain testnet", 137: "Polygon", 204: "opBNB", 8453: "Base", 42161: "Arbitrum" };

/** The network a wallet is on, in words a person recognises. */
export function chainName(id: number | null): string {
  if (id === null) return "Unknown network";
  return CHAINS[id] ?? `Another network (chain ${id})`;
}
