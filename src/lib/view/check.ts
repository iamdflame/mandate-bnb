/**
 * The wallet check's words (/diagnose), decided once and tested.
 *
 * The live audit of 13 Dec found the page saying "Nothing needs doing" over a
 * wallet that holds nothing, as if it were healthy; its error 300 px under the
 * field without saying what to fix; nine Hire buttons in one group; and a
 * Venus loan's dollars at the end of a sentence. These decide instead what an
 * input is wrong with, what an empty wallet was read to hold, which dollar
 * figure a finding leads with (only one the check computed), and the one
 * button each job's group gets.
 *
 * Pure (types and formatting only), so a test reads what the page prints.
 */

import { isAddress } from "viem";
import type { Category } from "@/lib/config";
import type { Diagnosis, Finding } from "@/lib/diagnose";
import type { VenusReading } from "@/lib/diagnose/positions";
import { hireWords, payOptions, usdText, type PayOption } from "./agent";

/* ------------------------------------------------------------ the input */

/**
 * What was typed, as the check reads it: trimmed, a position's "#" dropped,
 * an upper-case "0X" read as "0x". Anything else is left for inputProblem to
 * name, never silently changed.
 */
export function cleanInput(raw: string): string {
  const s = raw.trim().slice(0, 64);
  if (/^#\d+$/.test(s)) return s.slice(1);
  if (/^0X[0-9a-fA-F]{40}$/.test(s)) return `0x${s.slice(2)}`;
  return s;
}

/**
 * Why the check cannot read this input, in words that say what to fix; null
 * when it can (a wallet the chain would accept, or a position number). The
 * same rules the check itself applies: an address in mixed case must carry
 * its checksum.
 */
export function inputProblem(q: string): string | null {
  const s = q.trim();
  if (!s || /^\d+$/.test(s) || isAddress(s)) return null;
  if (/^0x/i.test(s)) {
    const body = s.slice(2);
    const bad = body.match(/[^0-9a-fA-F]/)?.[0];
    if (bad) return `A wallet address has only the digits 0 to 9 and the letters a to f after 0x, and this one has “${bad}”. Copy it again from your wallet.`;
    if (body.length !== 40) {
      return `A wallet address has exactly 40 characters after 0x, and this one has ${body.length}. Copy it again from your wallet: it was ${body.length < 40 ? "cut short" : "joined to something else"}.`;
    }
    return "The capital letters in that address do not match its checksum, so a character is probably wrong. Copy it again from your wallet, or paste it all in lower case.";
  }
  if (/\.(bnb|eth)$/i.test(s)) return "Names like that are not read here yet. Paste the wallet's 0x address instead.";
  return "That is not a wallet address or a position number. A wallet is 0x followed by 40 letters and digits; a PancakeSwap V3 position is a plain number, like 1857423.";
}

/* --------------------------------------------------------- the verdict */

/** The heading over a check: what needs doing, never "nothing" over a wallet that holds nothing. */
export function verdictWords(d: Pick<Diagnosis, "findings" | "unread">): string {
  const bad = d.findings.filter((f) => f.severity !== "fine").length;
  if (bad === 1) return "One thing needs doing";
  if (bad > 1) return `${bad} things need doing`;
  if (d.unread.length) return "Nothing so far, but this is only part of it";
  if (!d.findings.length) return "Nothing for an agent to do yet";
  return "Nothing needs doing";
}

/** A balance in dollars, to the cent, as the check's own sentences write it. */
export function moneyText(n: number): string {
  if (!Number.isFinite(n)) return "";
  if (n > 0 && n < 0.005) return "under $0.01";
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** The library's names for what it could not read (lib/diagnose). */
const UNREAD = { positions: "PancakeSwap positions", venus: "Venus borrowing", idle: "wallet balances" } as const;

/**
 * What a wallet with no findings was read to hold: "no Venus loan, no
 * PancakeSwap V3 position and no stablecoins or BNB". Only what was read is
 * named, and `complete` says whether that was all three. Null for a position
 * number, which always has a finding.
 */
export function nothingFound(d: Pick<Diagnosis, "kind" | "positions" | "venus" | "idle" | "unread">): { found: string; complete: boolean } | null {
  if (d.kind !== "wallet") return null;
  const parts: string[] = [];
  if (!d.unread.includes(UNREAD.venus) && d.venus && !d.venus.active) parts.push("no Venus loan");
  if (!d.unread.includes(UNREAD.positions) && d.positions.length === 0) parts.push("no PancakeSwap V3 position");
  if (!d.unread.includes(UNREAD.idle) && d.idle) {
    parts.push(d.idle.holdings.length === 0 ? "no stablecoins or BNB" : `only ${moneyText(d.idle.totalUsd)} of stablecoins and BNB, too little to put to work`);
  }
  if (!parts.length) return null;
  return { found: list(parts), complete: parts.length === 3 };
}

/**
 * The dollars a Venus finding leads with, both priced by Venus's own oracle:
 * its collateral, and the debt against it. Null when either was not read,
 * because an unread figure is not zero.
 */
export function loanMoney(v: Pick<VenusReading, "collateralUsd" | "borrowUsd" | "suppliedUsd"> | null | undefined): { lead: string; rest: string } | null {
  if (!v || typeof v.collateralUsd !== "number" || typeof v.borrowUsd !== "number") return null;
  // Supply outside the collateral markets is the account's money on Venus too.
  if (v.borrowUsd <= 0) return { lead: moneyText(v.collateralUsd + (v.suppliedUsd ?? 0)), rest: "supplied, with no debt against it" };
  return { lead: moneyText(v.collateralUsd), rest: `of collateral against ${moneyText(v.borrowUsd)} of debt` };
}

/** The dollar figure a finding leads with, when the check computed one: a Venus loan's. Idle cash already leads with its own. */
export function findingMoney(f: Finding, d: Pick<Diagnosis, "venus">): { lead: string; rest: string } | null {
  return f.pair === "Venus" ? loanMoney(d.venus) : null;
}

/**
 * The dollars behind what needs doing, in one line under the verdict:
 * "$3.89 of collateral on a Venus loan close to liquidation, and $22.41
 * idle". Positions are not priced by the check, so they add nothing here
 * rather than a guess. Null when nothing that needs doing has a figure.
 */
export function atStake(d: Pick<Diagnosis, "findings" | "venus" | "idle">): string | null {
  const parts: string[] = [];
  for (const f of d.findings) {
    if (f.severity === "fine") continue;
    if (f.kind === "idle-cash" && d.idle) parts.push(`${moneyText(d.idle.totalUsd)} idle in the wallet`);
    else if (f.pair === "Venus" && typeof d.venus?.collateralUsd === "number" && (d.venus.borrowUsd ?? 0) > 0) {
      const how = f.kind === "liquidatable" ? "that can be liquidated now" : f.severity === "act" ? "close to liquidation" : "with thin headroom";
      parts.push(`${moneyText(d.venus.collateralUsd)} of collateral on a Venus loan ${how}`);
    }
  }
  return parts.length ? `${list(parts).replace(/^./, (c) => c.toUpperCase())}.` : null;
}

/* ------------------------------------------------------------ the fix */

/** The card shape a fixer arrives in (lib/market/market-api), as much of it as the button needs. */
export interface FixerIn {
  tokenId: string;
  name: string;
  hireable: boolean;
  price: string | null;
  priceUsd: number | null;
  how?: ("escrow" | "x402" | "mandate")[];
  offers?: PayOption[];
}

/** The option a fixer's button opens on: the API's lead offer, or for a card captured before offers were served, one rebuilt from its price. */
export function leadOffer(a: FixerIn): PayOption | null {
  if (a.offers?.length) return a.offers[0]!;
  if (!a.hireable) return null;
  if (a.how?.[0] === "mandate") return payOptions(a.tokenId, [{ kind: "mandate" }], null)[0]!;
  const escrow = a.how?.[0] === "escrow";
  const usd = typeof a.priceUsd === "number" ? a.priceUsd : null;
  return {
    kind: escrow ? "escrow" : "x402",
    usd,
    price: usd !== null ? usdText(usd) : a.price,
    token: a.price,
    per: escrow ? "a job" : "an answer",
    how: escrow ? "held in escrow until it delivers" : "one signature",
    protectedPay: escrow,
    hash: escrow ? "#escrow" : "#answer",
    href: `/agents/${a.tokenId}${escrow ? "#escrow" : "#answer"}`,
  };
}

/** A Hire button that names the agent and what it costs: "Hire Mandate Range-1 for $0.01 a job". */
export function hireNamed(name: string, lead: PayOption | null): string {
  if (!lead) return `Hire ${name}`;
  if (lead.kind === "mandate") return `Hire ${name} for a job`;
  const words = hireWords(lead);
  return words.startsWith("Hire for ") ? words.replace(/^Hire /, `Hire ${name} `) : `Hire ${name}`;
}

/**
 * The one button a job's group gets: the best agent for it, by name and price,
 * opening its page on the option the price names, with what was checked
 * carried along (`?about=`), so the drawer is already about this wallet.
 */
export function fixLink(a: FixerIn, about: string): { href: string; words: string; lead: PayOption | null } {
  const lead = leadOffer(a);
  return { href: `/agents/${a.tokenId}?about=${encodeURIComponent(about)}${lead?.hash ?? ""}`, words: hireNamed(a.name, lead), lead };
}

/** The quiet link beside it: every agent a buyer could hire for the job, the marketplace's own Ready view. */
export function allLink(job: Category, total: number): { href: string; words: string } | null {
  return total > 1 ? { href: `/agents?category=${job}`, words: `See all ${total} agents for this` } : null;
}
