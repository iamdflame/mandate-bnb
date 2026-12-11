/**
 * MANDATE on Altana, read live: what runs on Altana's Smart Agentic Wallet,
 * every session our agents act through with the KeyStore's own answer beside
 * it, what they did through those sessions, and the leashes users granted on
 * their own wallets. /altana renders it and /api/v1/altana serves it.
 *
 * Every figure is read from the chain or from our records as it is served.
 * A read that fails is null and is said to be unread, never shown as zero.
 * Our agents act on our demo account, an EIP-7702 Altana account; their own
 * paid-at wallets are plain accounts, and nothing here says otherwise.
 */

import { formatUnits, parseAbi, type Address, type Hex } from "viem";
import { withTimeout } from "@/lib/cache";
import { marketClient } from "@/lib/chain/market";
import { listSessions, type SessionRecord } from "@/lib/chain/session-store";
import { comparePolicy, KEYSTORE, KEYSTORE_CONTROLLER, type PolicyMatch } from "@/lib/chain/keystore";
import { HOUSE_LEASHES, houseSessionId } from "@/lib/chain/house";
import { USDT, WBNB } from "@/lib/chain/leash";
import { houseActions, houseTotals, type HouseRun } from "@/lib/house/runs";
import { leashTotals, recentLeashes, type LeashTotals } from "@/lib/leash/store";
import { LEASH_POLICIES } from "@/lib/leash/policy";
import { pauseForSlug } from "@/lib/market/paused";
import { poolNow } from "@/lib/house/services";
import { snapshot } from "@/lib/data/snapshots";
import type { GridWindow } from "@/lib/grid/window";
import { isTeam } from "@/lib/team";
import { DEMO_ADDRESS } from "@/lib/demo";
import { PROTOCOLS, type Category } from "@/lib/config";

export const ALTANA = {
  docs: "https://docs.altana.network",
  relay: "https://relay.altana.network",
} as const;

/** Our four agents, by the token id they are registered under. */
const IDS: Record<string, string> = { "range-1": "344119", "grid-1": "344121", "yield-1": "344122", "guard-1": "344123" };
const NAMES: Record<string, string> = { "range-1": "Range-1", "grid-1": "Grid-1", "yield-1": "Yield-1", "guard-1": "Guard-1" };
const TOKEN: Record<string, string> = { [USDT.toLowerCase()]: "USDT", [WBNB.toLowerCase()]: "WBNB" };

export interface AgentSession {
  slug: string;
  tokenId: string;
  name: string;
  job: Category;
  /** live: registered and unexpired; lapsed: past its expiry; paused: our decision, left to lapse; missing: none on record. */
  state: "live" | "lapsed" | "paused" | "missing";
  expiry: number | null;
  /** The calls it may make: contract and function, each one. */
  calls: number;
  /** What it may move, as its session granted it, with each limit's period. */
  caps: string[];
  registrationTx: string | null;
  /** The KeyStore's answer now; null when it could not be read. */
  keystore: PolicyMatch["verdict"] | null;
  acted: number | null;
  txs: number | null;
  lastActed: string | null;
  looked: number | null;
}

export interface UserLeashView {
  agent: string;
  wallet: string;
  dailyUsdt: string;
  grantedAt: string;
  grantTx: string | null;
  expiry: number;
  revokedAt: string | null;
  revokeTx: string | null;
  /** The first thing its agent did through it. */
  firstActTx: string | null;
  firstActAt: string | null;
  /** Granted by one of our own wallets: a test, never counted as a user. */
  ours: boolean;
}

export interface AltanaReport {
  at: string;
  /** The demo account: an EIP-7702 account delegated to Altana's wallet code, read now. */
  account: { address: string; delegate: string | null };
  contracts: { name: string; address: string; role: string; by: "Altana" | "MANDATE" }[];
  agents: AgentSession[];
  totals: { looked: number; acted: number; txs: number; since: string | null } | null;
  grid: { fills: number; roundTrips: number; readAt: string } | null;
  latest: HouseRun[] | null;
  leashes: LeashTotals | null;
  /** The latest leashes on users' own wallets, newest first; ours are marked. */
  recent: UserLeashView[] | null;
  /**
   * What a session costs our account to grant: Altana's registration fee, as
   * the KeyStore controller quotes it now, plus the gas of our newest grant
   * from its receipt. The fee is most of it (about 0.0011 BNB on 11 Dec 2026,
   * against 0.00003 BNB of gas); gas alone understated the cost thirtyfold.
   */
  grantCost: { tx: string; gas: number; gasBnb: number; feeBnb: number; bnb: number; usd: number | null } | null;
}

type Spend = { limit: string; token?: string; period?: string };
const per = (period: string | undefined) => (period === "day" ? " a day" : period === "week" ? " a week" : period ? ` a ${period}` : " in all");

/**
 * What a session may move, as it was granted (its own spend list), each with
 * its period; the policy we would grant again stands in only when there is no
 * session on record. The BNB limit pays the relay that executes its calls.
 */
const capsOf = (s: SessionRecord | null, leash: (typeof HOUSE_LEASHES)[number]): string[] => {
  const spend = ((s?.permissions as { spend?: Spend[] } | null)?.spend ?? null) as Spend[] | null;
  if (spend?.length) {
    // Tokens first; the BNB that pays its relay last.
    const sorted = [...spend.filter((x) => x.token), ...spend.filter((x) => !x.token)];
    return sorted.map((x) => (x.token ? `${formatUnits(BigInt(x.limit), 18)} ${TOKEN[x.token.toLowerCase()] ?? "tokens"}${per(x.period)}` : `${formatUnits(BigInt(x.limit), 18)} BNB${per(x.period)} for its relay`));
  }
  return [...leash.tokenSpend.map((t) => `${formatUnits(t.limit, 18)} ${TOKEN[t.token.toLowerCase()] ?? "tokens"} a day`), `${formatUnits(leash.nativeSpendWei, 18)} BNB a day for its relay`];
};

async function delegateOf(address: string): Promise<string | null> {
  const code = await marketClient.getCode({ address: address as Address });
  return code && code.startsWith("0xef0100") ? `0x${code.slice(8, 48)}` : null;
}

const FEE_ABI = parseAbi(["function getRegistrationFeeInWei() view returns (uint256)"]);

/** Throws when the fee cannot be read: gas alone is not what a grant costs, so it is never shown as if it were. */
async function costOf(tx: string): Promise<AltanaReport["grantCost"]> {
  const [r, fee, price] = await Promise.all([
    marketClient.getTransactionReceipt({ hash: tx as Hex }),
    marketClient.readContract({ address: KEYSTORE_CONTROLLER, abi: FEE_ABI, functionName: "getRegistrationFeeInWei" }),
    poolNow().then((p) => p.usdtPerBnb, () => null),
  ]);
  const gasBnb = Number(r.gasUsed * r.effectiveGasPrice) / 1e18;
  const feeBnb = Number(fee) / 1e18;
  const bnb = gasBnb + feeBnb;
  return { tx, gas: Number(r.gasUsed), gasBnb, feeBnb, bnb, usd: price ? bnb * price : null };
}

export async function altanaReport(): Promise<AltanaReport> {
  const [sessions, totals, latest, leashes, delegate, recent] = await Promise.all([
    withTimeout(listSessions(), 6_000).catch(() => null),
    withTimeout(houseTotals(), 6_000).catch(() => null),
    withTimeout(houseActions(8), 6_000).catch(() => null),
    withTimeout(leashTotals(isTeam), 6_000).catch(() => null),
    withTimeout(delegateOf(DEMO_ADDRESS), 5_000).catch(() => null),
    withTimeout(recentLeashes(6), 6_000).catch(() => null),
  ]);
  const now = Math.floor(Date.now() / 1000);
  const current = (slug: string): SessionRecord | null => sessions?.find((s) => s.id === houseSessionId(slug) && !s.revokedAt) ?? null;

  const agents = await Promise.all(
    HOUSE_LEASHES.map(async (leash): Promise<AgentSession> => {
      const s = current(leash.slug);
      const t = totals?.find((x) => x.slug === leash.slug) ?? null;
      const verdict = s
        ? ((await withTimeout(comparePolicy({ wallet: s.walletAddress as Address, publicKey: s.publicKey as Hex, expiry: s.expiry, registered: s.registered, revoked: false }), 6_000).catch(() => null))?.verdict ?? null)
        : null;
      const state: AgentSession["state"] = pauseForSlug(leash.slug) ? "paused" : !s ? "missing" : s.expiry > now ? "live" : "lapsed";
      return {
        slug: leash.slug,
        tokenId: IDS[leash.slug]!,
        name: NAMES[leash.slug]!,
        job: leash.category,
        state,
        expiry: s?.expiry ?? null,
        calls: s?.allowlist.length ?? leash.calls.length,
        caps: capsOf(s, leash),
        registrationTx: s?.registrationTx ?? null,
        keystore: verdict,
        acted: totals ? (t?.acted ?? 0) : null,
        txs: totals ? (t?.txs ?? 0) : null,
        lastActed: t?.lastActed ?? null,
        looked: totals ? (t?.looked ?? 0) : null,
      };
    }),
  );

  // The newest registration on record, for what a grant really costs.
  const newest = [...(sessions ?? [])].filter((s) => s.registrationTx).sort((a, b) => b.grantedAt.localeCompare(a.grantedAt))[0];
  const grantCost = newest?.registrationTx ? await withTimeout(costOf(newest.registrationTx), 6_000).catch(() => null) : null;
  const gw = snapshot<GridWindow>("grid-window")?.payload ?? null;

  return {
    at: new Date().toISOString(),
    account: { address: DEMO_ADDRESS, delegate },
    contracts: [
      { name: "Session KeyStore", address: KEYSTORE, role: "Holds each session an agent acts through: which calls, how much, until when. Anyone can read it; a revoke ends the key at once.", by: "Altana" },
      { name: "KeyStore controller", address: KEYSTORE_CONTROLLER, role: "Registers and revokes those sessions.", by: "Altana" },
      ...(delegate ? [{ name: "Smart Agentic Wallet code", address: delegate, role: "The code our demo account runs as an EIP-7702 account: it checks every call a session key makes against the session.", by: "Altana" as const }] : []),
      { name: "RecipientBound", address: PROTOCOLS.recipientBound, role: "Our guard under Range-1's session: whatever it withdraws can only be paid to the account it works for.", by: "MANDATE" },
      { name: "SwapBound", address: PROTOCOLS.swapBound, role: "Our guard under Grid-1's session: a swap can only pay the account it works for.", by: "MANDATE" },
    ],
    agents,
    totals: totals
      ? {
          looked: totals.reduce((n, t) => n + t.looked, 0),
          acted: totals.reduce((n, t) => n + t.acted, 0),
          txs: totals.reduce((n, t) => n + t.txs, 0),
          since: totals.map((t) => t.since).filter((x): x is string => Boolean(x)).sort()[0] ?? null,
        }
      : null,
    grid: gw ? { fills: gw.fills.length, roundTrips: gw.roundTrips.length, readAt: gw.readAt } : null,
    latest,
    leashes,
    recent: recent
      ? recent.map((l) => ({
          agent: LEASH_POLICIES[l.slug]?.name ?? l.slug,
          wallet: l.wallet,
          dailyUsdt: l.dailyUsdt,
          grantedAt: l.grantedAt,
          grantTx: l.grantTx,
          expiry: l.expiry,
          revokedAt: l.revokedAt,
          revokeTx: l.revokeTx,
          firstActTx: l.firstActTx,
          firstActAt: l.firstActAt,
          ours: isTeam(l.wallet) || (l.owner !== null && isTeam(l.owner)),
        }))
      : null,
    grantCost,
  };
}
