/**
 * The finding about who owns our markets, worded from what the chain says now.
 *
 * It sat on /evidence as "the owner of every contract is a single key" until
 * 10 December 2026, when v2, the market new mandates open on, moved to a Safe.
 * The superseded markets move on their own transactions, so the wording
 * follows the reads, never a date written into the page. A failed read is said
 * as one: it is not "one key" and it is not "a Safe".
 */

import type { MarketOwner, OwnerKind } from "@/lib/chain/safe";
import { CANONICAL } from "@/lib/chain/deployments";

export interface OwnersFinding {
  /** "hold" once every market is owned by a Safe taking 2 or more signers. */
  tone: "hold" | "open";
  title: string;
  body: string;
  command: string;
  href: string;
  hrefLabel: string;
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const and = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
/** A sentence that opens with "the superseded" takes a capital; one that opens with a label (v2) keeps it as the ledgers write it. */
const cap = (s: string) => (s.startsWith("the ") ? `T${s.slice(1)}` : s);
const multisig = (k: OwnerKind) => k.kind === "safe" && k.threshold >= 2;

function what(k: OwnerKind): string {
  if (k.kind === "safe") return `a Safe that takes ${k.threshold} of its ${k.signers.length} signers`;
  if (k.kind === "contract") return "a contract that is not a Safe";
  return k.delegated ? "one key, an EIP-7702 account" : "one key";
}

/** "v2, the market new mandates open on, and the superseded v1 and v0, which still hold real mandates," */
function which(rows: MarketOwner[]): string {
  const now = rows.filter((r) => r.status === "canonical").map((r) => `${r.label}, the market new mandates open on,`);
  const old = rows.filter((r) => r.status !== "canonical").map((r) => r.label);
  const then = old.length ? `the superseded ${and(old)}, which still ${old.length > 1 ? "hold" : "holds"} real mandates,` : "";
  return now.length && then ? `${now.join(" ")} and ${then}` : now.join(" ") || then;
}

/** "are each owned by 0x2940…2f8A, a Safe that takes 2 of its 3 signers", or each one's owner when they differ. */
function ownedBy(rows: MarketOwner[]): string {
  if (rows.length === 1) return `is owned by ${short(rows[0].owner)}, ${what(rows[0].kind)}`;
  if (new Set(rows.map((r) => r.owner.toLowerCase())).size === 1) return `are each owned by ${short(rows[0].owner)}, ${what(rows[0].kind)}`;
  return `are owned by ${rows.map((r) => `${short(r.owner)} (${r.label}), ${what(r.kind)}`).join("; ")}`;
}

const POWERS =
  "The owner can pause a market, set its parameters and resolve its challenges; it cannot move a principal's capital or an agent's bond.";

export function ownersFinding(rows: MarketOwner[] | null): OwnersFinding {
  const command = `cast call ${CANONICAL.address} "owner()(address)" --rpc-url https://bsc-dataseed.bnbchain.org`;
  if (!rows || !rows.length) {
    return {
      tone: "open",
      title: "Who owns our markets was not read on this render",
      body: "The owner of each market is read from the chain when this page is built, and the read did not answer this time. That is not an answer either way: /adopt reads the canonical market's owner on every visit, and the command below reads it from any machine.",
      command,
      href: "/adopt",
      hrefLabel: "Read it on /adopt",
    };
  }

  const safe = rows.filter((r) => multisig(r.kind));
  const rest = rows.filter((r) => !multisig(r.kind));

  if (!rest.length) {
    const one = new Set(rows.map((r) => r.owner.toLowerCase())).size === 1;
    const k = rows[0].kind;
    return {
      tone: "hold",
      title:
        one && k.kind === "safe"
          ? `Every market we deployed is owned by a Safe that takes ${k.threshold} of its ${k.signers.length} signers`
          : "Every market we deployed is owned by a Safe that takes at least 2 signers",
      body: `Read from the chain on this render: ${which(rows)} ${ownedBy(rows)}. Ownership is one step on these contracts, with no accept, so each move was checked before it was sent: the new owner had to be a Safe the chain answers for, taking at least 2 signers, none of them the key giving it up. ${POWERS}`,
      command,
      href: one ? `https://bscscan.com/address/${rows[0].owner}` : "/adopt",
      hrefLabel: one ? "The Safe on BscScan" : "Read it on /adopt",
    };
  }

  const labels = (rs: MarketOwner[]) => and(rs.map((r) => r.label));
  const subject = rest.length === rows.length ? "Our markets are" : `${rest.length > 1 ? "Markets" : "Market"} ${labels(rest)} ${rest.length > 1 ? "are" : "is"}`;
  const title = `${subject} ${safe.length ? "still " : ""}${rest.every((r) => r.kind.kind === "key") ? "owned by a single key" : "not owned by a multisig"}`;
  const moved = safe.length ? `${which(safe)} ${ownedBy(safe)}. ` : "";
  const next = safe.length
    ? `The checked transfer that moved ${labels(safe)} moves ${rest.length > 1 ? "them" : "it"} to the same Safe; it has not been sent yet.`
    : "A 2-of-3 Safe and a checked transfer to it are ready; docs/MULTISIG.md has the steps.";
  return {
    tone: "open",
    title,
    body: `Read from the chain on this render: ${moved}${moved ? cap(which(rest)) : which(rest)} ${ownedBy(rest)}. ${POWERS} ${next}`,
    command,
    href: "/adopt",
    hrefLabel: "Read it on /adopt",
  };
}
