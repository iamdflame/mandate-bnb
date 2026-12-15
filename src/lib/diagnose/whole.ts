/**
 * One wallet as the desk reads it, for the check page.
 *
 * "Check a wallet" said "$1.65 idle, one thing needs doing" while the desk, for
 * the same address, said "$3.27 across 2 wallets", Yield-1 on duty (R1b rank
 * 12, eight of nine reviewers). Both were true: the check read that one
 * address's cash, and the desk added the passkey wallet its owner put an agent
 * on and the Venus supply. Here the check reads the same way the desk does
 * (lib/core/checks mergeChecks, lib/core/wallet accountOf), names what it
 * counted, and lists the agents at work on it with their last turn, so a
 * pasted address shows one picture wherever it is pasted (rank 15).
 *
 * Every part that could not be read stays a hole: a total missing a wallet is
 * not a total, and an unread leash record says nothing about agents.
 */

import { diagnose, type Diagnosis } from "@/lib/diagnose";
import { mergeChecks, ownedWallets, type CheckRead, type WalletCheck } from "@/lib/core/checks";
import { accountOf } from "@/lib/core/wallet";
import { leashesOf, runsOfLeash, type UserLeash } from "@/lib/leash/store";
import { HOUSE_CREW } from "@/lib/view/yours";

/** A diagnosis as the wallet check API serves it (GET /api/v1/diagnose), so both pages read one shape. */
export function checkOf(d: Diagnosis): WalletCheck {
  return {
    blockNumber: String(d.blockNumber),
    venus: d.venus ? (JSON.parse(JSON.stringify(d.venus, (_, v) => (typeof v === "bigint" ? v.toString() : v))) as WalletCheck["venus"]) : null,
    positions: d.positions.map((p) => ({ ...p, liquidity: p.liquidity.toString() })),
    idle: d.idle,
    unread: d.unread,
  };
}

const NAMES: Record<string, string> = Object.fromEntries(HOUSE_CREW.map((c) => [c.slug, c.name]));

export interface WholeAgent {
  name: string;
  slug: string;
  /** The wallet it acts on: this one, or a passkey wallet this one owns. */
  wallet: string;
  onThis: boolean;
  dailyUsdt: string;
  /** Its newest turn; null when it has taken none, or they could not be read. */
  last: { at: string; outcome: string; reason: string } | null;
}

/** A leash that ended lately: the desk still shows its agent's turns, so the check says when it stopped. */
export interface EndedLeash {
  name: string;
  slug: string;
  wallet: string;
  onThis: boolean;
  how: "revoked" | "expired";
  at: string;
}

export interface WholeWallet {
  /** This wallet alone, as the desk counts its money; null where a part was not read. */
  ownUsd: number | null;
  /** The passkey wallets it owns, each read on its own: null value where it could not be read. */
  owned: { address: string; who: string[]; valueUsd: number | null }[];
  /** Everything, this wallet and the ones it owns, as its desk adds it up; null when any part is a hole. */
  totalUsd: number | null;
  /** The agents on a leash in force here or on a wallet it owns. */
  agents: WholeAgent[];
  /** Leashes here or on a wallet it owns that ended in the last ENDED_MS, newest first, at most three; none while one is in force. */
  ended: EndedLeash[];
  /** This wallet is a passkey wallet another wallet owns: that owner's desk counts it with their own. */
  ownedBy: string | null;
  /** The leash record could not be read, so nothing is said about agents or owned wallets. */
  leashesUnread: boolean;
}

/** At most this many owned wallets are read for one check; past it the desk has the rest. */
const MAX_OWNED = 3;

/** How far back an ended leash is still said: a week, the desk's own reach for an agent's turns. */
const ENDED_MS = 7 * 86_400_000;

export async function wholeWallet(address: string, d: Diagnosis, now = Date.now()): Promise<WholeWallet> {
  const own: CheckRead<WalletCheck> = { state: "ok", data: checkOf(d), at: new Date(now).toISOString() };
  const ownUsd = accountOf(own.data)?.valueUsd ?? null;
  const leashes: UserLeash[] | null = await leashesOf(address).catch(() => null);
  if (!leashes) return { ownUsd, owned: [], totalUsd: null, agents: [], ended: [], ownedBy: null, leashesUnread: true };

  const owned = ownedWallets(leashes.map((l) => ({ ...l, runs: [] })), address, NAMES, now).slice(0, MAX_OWNED);
  const reads = await Promise.all(
    owned.map(async (o) => {
      const r = await diagnose(o.address).catch(() => null);
      const read: CheckRead<WalletCheck> = r ? { state: "ok", data: checkOf(r), at: new Date(now).toISOString() } : { state: "unread", why: "The chain did not answer for it just now." };
      return { ...o, read };
    }),
  );
  const merged = mergeChecks(own, "This wallet", reads, address);
  const totalUsd = owned.length && merged.state === "ok" ? (accountOf(merged.data)?.valueUsd ?? null) : ownUsd;

  const me = address.toLowerCase();
  const live = leashes.filter((l) => !l.revokedAt && l.expiry * 1000 > now && (l.wallet.toLowerCase() === me || l.owner?.toLowerCase() === me));
  const agents = await Promise.all(
    live.map(async (l) => {
      const runs = await runsOfLeash(l.id, 1).catch(() => null);
      const r = runs?.[0] ?? null;
      return {
        name: NAMES[l.slug] ?? l.slug,
        slug: l.slug,
        wallet: l.wallet.toLowerCase(),
        onThis: l.wallet.toLowerCase() === me,
        dailyUsdt: l.dailyUsdt,
        last: r ? { at: typeof r.at === "string" ? r.at : new Date(r.at).toISOString(), outcome: r.outcome, reason: r.reason } : null,
      };
    }),
  );

  const ended: EndedLeash[] = live.length
    ? []
    : leashes
        .filter((l) => l.wallet.toLowerCase() === me || l.owner?.toLowerCase() === me)
        .map((l) => {
          const revoked = l.revokedAt ? Date.parse(l.revokedAt) : NaN;
          const at = Number.isFinite(revoked) ? revoked : l.expiry * 1000;
          return { l, at, how: (Number.isFinite(revoked) ? "revoked" : "expired") as EndedLeash["how"] };
        })
        .filter((e) => e.at <= now && now - e.at <= ENDED_MS)
        .sort((a, b) => b.at - a.at)
        .slice(0, 3)
        .map(({ l, at, how }) => ({ name: NAMES[l.slug] ?? l.slug, slug: l.slug, wallet: l.wallet.toLowerCase(), onThis: l.wallet.toLowerCase() === me, how, at: new Date(at).toISOString() }));

  return {
    ownUsd,
    owned: reads.map((o) => ({ address: o.address, who: o.who, valueUsd: o.read.state === "ok" ? (accountOf(o.read.data)?.valueUsd ?? null) : null })),
    totalUsd,
    agents,
    ended,
    ownedBy: leashes.find((l) => l.wallet.toLowerCase() === me && l.owner && l.owner.toLowerCase() !== me)?.owner?.toLowerCase() ?? null,
    leashesUnread: false,
  };
}
