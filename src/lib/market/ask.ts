/**
 * Ask every agent: one question, put free to every agent in a job that
 * answers free, all at once, so a buyer compares what they actually say
 * before choosing whom to hire.
 *
 * The agents asked are exactly the ones /agents lists under "Try free" for
 * the job (hireable now, and either one of ours or a seller on BNB's SDK
 * whose free answer our last check could read), in the page's own order. A
 * call MANDATE pays for (sponsored) is left out: asking every agent must not
 * spend anything. Each is asked the task a paid job would carry; when its card
 * prices only its own example form, that form is sent, with the buyer's wallet
 * in place of the example's address where it has one, and the page shows each
 * agent's task beside its answer.
 */

import { CATEGORIES, type Category } from "@/lib/config";
import { marketByJob, type MarketCard } from "@/lib/market/market-api";
import { tryAgent, type TryResult } from "@/lib/market/try";
import { escrowQuoteMap } from "@/lib/data/probes";
import { withTimeout } from "@/lib/cache";
import { DEMO_ADDRESS } from "@/lib/demo";
import { DEFAULT_AMOUNT } from "@/lib/market/ask-terms";

/** At most this many agents in one ask: a job has had four to six. */
export const ASK_MAX = 8;
/** Longer than a free try's own 20 s, so a slow agent's answer is still read. */
export const ASK_TIMEOUT_MS = 24_000;

export const isJob = (x: unknown): x is Category => typeof x === "string" && (CATEGORIES as readonly string[]).includes(x);

const asks = (a: MarketCard) => a.hireable && (a.tryFree === "house" || a.tryFree === "sdk");

/** The agents an ask puts the question to, for every job, in the order /agents shows them. */
export async function askableByJob(): Promise<Record<Category, MarketCard[]>> {
  const by = await marketByJob("free");
  return Object.fromEntries(CATEGORIES.map((c) => [c, by[c].filter(asks).slice(0, ASK_MAX)])) as Record<Category, MarketCard[]>;
}

/** The agents an ask puts the question to, in the order /agents shows them. */
export async function askable(job: Category): Promise<MarketCard[]> {
  return (await askableByJob())[job];
}

export interface AskInputs {
  /** A 0x address; the demo account when none is named. */
  wallet: string;
  /** Whether the wallet is the demo account because none was named. */
  demo: boolean;
  /** Yield and grid: the amount asked about, in US dollars, when one was named. */
  amount?: string;
}

export function askInputs(given: { wallet?: unknown; amount?: unknown; capital?: unknown }): AskInputs {
  const w = typeof given.wallet === "string" && /^0x[0-9a-fA-F]{40}$/.test(given.wallet.trim()) ? given.wallet.trim() : null;
  const raw = given.amount ?? given.capital;
  const c = typeof raw === "string" && /^\d{1,9}(\.\d{1,2})?$/.test(raw.trim()) && Number(raw) > 0 ? raw.trim() : undefined;
  return { wallet: w ?? DEMO_ADDRESS, demo: !w, ...(c ? { amount: c } : {}) };
}

const ADDRESS = /0x[0-9a-fA-F]{40}/g;

/**
 * The inputs one agent is asked with. A card that prices only its own example
 * form gets that form; an address in it becomes the buyer's wallet, so it is
 * asked about the same wallet as every other agent. A form with no address is
 * sent as it is, and the page shows it. Our own agents read a wallet for every
 * job; a yield seller is asked about the amount, a grid seller for a plan.
 */
export function inputsFor(tokenId: string, job: Category, a: AskInputs): Record<string, string> {
  const amount = a.amount ?? DEFAULT_AMOUNT;
  if (job === "grid-trading") return { capital: amount };
  const own = escrowQuoteMap()[tokenId]?.task ?? null;
  const base: Record<string, string> = job === "yield-optimisation" ? { wallet: a.wallet, task: `${amount} USDT on BNB Smart Chain` } : { wallet: a.wallet };
  return own ? { ...base, task: own.replace(ADDRESS, a.wallet) } : base;
}

export interface Asked {
  tokenId: string;
  /** Milliseconds from sending the question to reading the answer. */
  ms: number;
  result: TryResult;
}

/** Asks one agent, as the job's agent it is listed as, never for longer than ASK_TIMEOUT_MS. */
export async function askOne(agent: { tokenId: string; name: string }, job: Category, a: AskInputs): Promise<Asked> {
  const t0 = Date.now();
  const r = await withTimeout(tryAgent(agent.tokenId, inputsFor(agent.tokenId, job, a), { category: job, name: agent.name }), ASK_TIMEOUT_MS);
  return {
    tokenId: agent.tokenId,
    ms: Date.now() - t0,
    result: r ?? { kind: "error", reason: `It did not answer within ${Math.round(ASK_TIMEOUT_MS / 1000)} seconds.` },
  };
}
