"use client";

/**
 * One escrowed job, from the buyer's own wallet: the ERC-8183 run that
 * components/x/EscrowHire did inside its own state, moved here so it keeps
 * going when the drawer closes and writes every move to the ask it belongs
 * to (lib/hire/asks).
 *
 * Five calls: open the job naming the agent's wallet as provider, bind it to
 * the optimistic policy, set the budget, approve exactly that budget of $U to
 * the escrow, and fund it. A wallet that batches takes all five in one
 * confirmation. To the person they are one step, "Put $0.01 in escrow", with
 * the five calls folded under it. The $U sits in the escrow, not with us or
 * the seller, until the agent delivers and the dispute window passes; it
 * comes back if the agent does not deliver in time.
 *
 * What is already on chain is kept per agent across a retry: a buyer who
 * rejects step three has an open job, and trying again carries on from step
 * three on that job rather than opening, and paying gas for, a second one.
 */

import { encodeFunctionData, formatUnits, parseEventLogs, type Address, type Hash } from "viem";
import { marketClient } from "@/lib/chain/market";
import { sendMarketTx, type TxState } from "@/lib/chain/wallet";
import { COMMERCE_ABI, DELIVERY_SECONDS, ESCROW, outsideDescription, ROUTER_ABI, TOKEN_ABI, VIA } from "@/lib/escrow/contracts";
import { NotBatchable, sendBatch } from "@/lib/escrow/batch";
import { planSwap, SWAP_ROUTER_ABI, type SwapPlan } from "@/lib/escrow/pay-with-bnb";
import { PROTOCOLS } from "@/lib/config";
import * as asks from "./asks";
import { escrowStopped } from "./words";
import { watchJob } from "./escrow-watch";
import { recordJob } from "./record";

export interface EscrowOffer {
  provider: string;
  budget: string;
  tokenId: string;
  name: string;
  /** Set for an outside seller that quoted over A2A; null for our own agents. */
  outside: null | { service: string | null; serviceName: string | null; etaSeconds: number | null; /** Answers its task free before a job is paid for (BNB's standard, and our last check got an answer). */ tryable?: boolean };
  /** One of ours: it answers a free try with the same service a paid job runs (/api/try). */
  tryable?: boolean;
}

/** Gas for all five steps with room to spare: they used 0.0000376 BNB at 0.05 gwei on job 56802. */
export const GAS_FOR_FIVE = 100_000_000_000_000n;

/*
  The five contract calls, in words a buyer reads under "Details" (R1b rank 43:
  "Bind it to the policy" meant nothing to anyone). Shown folded; one wallet
  confirmation covers all five where the wallet batches.
*/
export const CALLS = ["Open the job", "Put it under the escrow's rules (paid out after the dispute window)", "Set its price", "Allow the escrow to take exactly that price", "Move the money into escrow"] as const;

/** An outside agent's live quote: who to name, what to fund, the description it signed, and until when it stands. */
export interface LiveQuote {
  provider: Address;
  price: bigint;
  description: string;
  expiresAt: number | null;
}

interface Progress {
  id: bigint | null;
  expiredAt: bigint | null;
  steps: Set<number>;
  quote: LiveQuote | null;
  /** A price the buyer has seen and accepted, when the live quote differs from the listed one. */
  accepted: bigint | null;
  swapped: boolean;
}

const progress = new Map<string, Progress>();

/** What is on chain for the next hire of this agent from this page. */
export function progressOf(tokenId: string): Progress {
  let p = progress.get(tokenId);
  if (!p) {
    p = { id: null, expiredAt: null, steps: new Set(), quote: null, accepted: null, swapped: false };
    progress.set(tokenId, p);
  }
  return p;
}

/** Nothing of a previous attempt is on chain any more, or it was funded: the next hire starts clean. */
export function forgetProgress(tokenId: string): void {
  progress.delete(tokenId);
}

/** A job opened on chain and not yet funded, which a retry carries on. */
export function openJob(tokenId: string): string | null {
  const p = progress.get(tokenId);
  return p?.id != null ? p.id.toString() : null;
}

/**
 * An outside agent is asked for its price again now, not from the census: an
 * agent on BNB's SDK signs a quote that lasts minutes, and refuses a job
 * whose description does not carry it.
 */
export async function quoteEscrow(tokenId: string, inputs: Record<string, string>): Promise<LiveQuote> {
  const r = await fetch("/api/escrow/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tokenId, inputs }) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.data) throw new Error(j?.error ?? "The agent's seller did not quote just now.");
  return { provider: j.data.provider as Address, price: BigInt(j.data.price), description: String(j.data.description), expiresAt: j.data.expiresAt ?? null };
}

/** The steps of an escrowed job, before any has started: one the person sees for the money, the five calls folded under it. */
export function escrowSteps(agentName: string, price: string, withSwap: boolean, disputeSec: number | null): asks.AskStep[] {
  const window = disputeSec ? `${Math.round(disputeSec / 86_400) || 1} ${Math.round(disputeSec / 86_400) === 1 ? "day" : "days"}` : null;
  return [
    { key: "fund", label: `Put ${price} in escrow`, state: "todo" },
    { key: "work", label: `${agentName} is working`, state: "todo" },
    { key: "answer", label: "Answer delivered", state: "todo" },
    { key: "payout", label: window ? `Paid out to ${agentName}, ${window} after it delivers` : `Paid out to ${agentName} when the dispute window closes`, state: "todo" },
    ...(withSwap ? [{ key: "swap", label: "Swap BNB for the $U it is short of, on PancakeSwap", state: "todo" as const, minor: true }] : []),
    ...CALLS.map((label, i) => ({ key: `s${i}`, label, state: "todo" as const, minor: true })),
  ];
}

/** Where the money is once the job is funded. */
export function fundedWords(price: string, agentName: string, outside: boolean): string {
  return `Your ${price} is in BNB Chain's escrow, not with ${outside ? `${agentName}'s seller or us` : "us"}. It goes to ${agentName} after it delivers, or comes back to you if it does not deliver within ${DELIVERY_SECONDS / 60} minutes.`;
}

export interface EscrowRun {
  offer: EscrowOffer;
  subject: string | null;
  inputs: Record<string, string>;
  address: Address;
  disputeSec: number;
  /** The wallet takes the five calls as one atomic batch. */
  batch: boolean;
  /** Pay the $U the wallet is short of in BNB, swapped on PancakeSwap first. */
  withBnb: boolean;
}

/**
 * Funds the job, writing every move to the ask, then reads it back until the
 * agent delivers. Runs to the end whatever happens to the page that started it.
 */
export async function runEscrow(id: string, r: EscrowRun): Promise<void> {
  const { offer, address } = r;
  const d = progressOf(offer.tokenId);
  const a0 = asks.get(id);
  const price = a0?.price?.main ?? `${formatUnits(BigInt(offer.budget), 18)} $U`;
  let current = -1;
  let batchSent = false;
  const fundNote = (n: string | null) => asks.step(id, "fund", "now", { note: n });
  // The hash of a call the moment the wallet sends it, so it is linked while it confirms.
  const linked = (key: string) => (s: TxState) => {
    if (s.phase === "pending" && s.hash) asks.step(id, key, "now", { tx: s.hash });
  };
  const call = async (i: number, fn: (on: (s: TxState) => void) => Promise<Hash>) => {
    current = i;
    asks.step(id, `s${i}`, "now");
    fundNote(`${CALLS[i]}: confirm it in your wallet (${d.steps.size + 1} of 5).`);
    const h = await fn(linked(`s${i}`));
    d.steps.add(i);
    asks.step(id, `s${i}`, "done", { tx: h });
    return h;
  };
  try {
    asks.step(id, "fund", "now", { note: "Getting it ready." });
    d.expiredAt ??= BigInt(Math.floor(Date.now() / 1000)) + BigInt(r.disputeSec) + BigInt(DELIVERY_SECONDS);
    const about = r.subject ?? address;
    const budget = BigInt(offer.budget);
    const cost = d.quote?.price ?? budget;
    const provider = d.quote?.provider ?? (offer.provider as Address);
    // Paying in BNB: the shortfall is read again now, against the final price, and the pool's price with it.
    let swap: SwapPlan | null = null;
    if (r.withBnb && !d.swapped) {
      const held = (await marketClient.readContract({ address: ESCROW.paymentToken, abi: TOKEN_ABI, functionName: "balanceOf", args: [address] })) as bigint;
      if (held < cost) swap = await planSwap(marketClient, address, cost - held);
    }
    // An outside seller reads its task from the description; ours is the line any indexer can match.
    const description = d.quote?.description ?? (offer.outside ? outsideDescription(offer.outside.serviceName ?? offer.name, offer.outside.service, r.inputs) : `${VIA}: ${offer.name} (ERC-8004 #${offer.tokenId}) for ${about}`);
    const lapsed = () => Boolean(d.quote?.expiresAt && Math.floor(Date.now() / 1000) > d.quote.expiresAt - 20);
    let funded: Hash | null = null;
    let jobId: bigint | null = null;

    /*
      One confirmation, where the wallet batches: all five calls at once,
      naming the job number they will create. Only on a fresh start; a job
      already opened by the steps carries on by the steps.
    */
    if (r.batch && d.id === null && d.steps.size === 0) {
      if (lapsed()) {
        d.quote = null;
        throw new Error("The agent's signed quote ran out before you confirmed. Try again for a fresh one.");
      }
      const next = ((await marketClient.readContract({ address: ESCROW.commerce, abi: COMMERCE_ABI, functionName: "jobCounter" })) as bigint) + 1n;
      const allowance = (await marketClient.readContract({ address: ESCROW.paymentToken, abi: TOKEN_ABI, functionName: "allowance", args: [address, ESCROW.commerce] })) as bigint;
      const calls = [
        // The $U the job is short of, bought with BNB first, so the funding below can spend it.
        ...(swap ? [swap.call] : []),
        { to: ESCROW.commerce as Address, data: encodeFunctionData({ abi: COMMERCE_ABI, functionName: "createJob", args: [provider, ESCROW.router, d.expiredAt, description, ESCROW.router] }) },
        { to: ESCROW.router as Address, data: encodeFunctionData({ abi: ROUTER_ABI, functionName: "registerJob", args: [next, ESCROW.policy] }) },
        { to: ESCROW.commerce as Address, data: encodeFunctionData({ abi: COMMERCE_ABI, functionName: "setBudget", args: [next, cost, "0x"] }) },
        ...(allowance < cost ? [{ to: ESCROW.paymentToken as Address, data: encodeFunctionData({ abi: TOKEN_ABI, functionName: "approve", args: [ESCROW.commerce, cost] }) }] : []),
        { to: ESCROW.commerce as Address, data: encodeFunctionData({ abi: COMMERCE_ABI, functionName: "fund", args: [next, cost, "0x"] }) },
      ];
      fundNote(`Confirm once in your wallet: all ${swap ? "six" : "five"} calls go together, or none does.`);
      let hash: Hash | null = null;
      try {
        hash = await sendBatch(address, calls, () => {
          batchSent = true;
          asks.step(id, "fund", "now", { note: "Sent. Waiting for BNB Smart Chain to confirm it.", sent: true });
        });
      } catch (e) {
        if (!(e instanceof NotBatchable)) throw e;
        // The wallet said it could batch and then would not: the steps, from the start.
      }
      if (hash) {
        asks.step(id, "fund", "now", { tx: hash });
        const receipt = await marketClient.waitForTransactionReceipt({ hash });
        const fundedLog = parseEventLogs({ abi: COMMERCE_ABI, eventName: "JobFunded", logs: receipt.logs }).find((l) => l.args.client.toLowerCase() === address.toLowerCase());
        if (!fundedLog) throw new Error("The batch went through, but no funded job for this wallet is in it.");
        // The batch is atomic: a funded job in it means the swap in front of it went through too.
        if (swap) {
          d.swapped = true;
          asks.step(id, "swap", "done", { tx: hash });
        }
        jobId = fundedLog.args.jobId;
        d.id = jobId;
        [0, 1, 2, 3, 4].forEach((i) => {
          d.steps.add(i);
          asks.step(id, `s${i}`, "done", { tx: hash });
        });
        funded = hash;
      }
    }

    if (!funded) {
      // A wallet that cannot batch signs the swap on its own first; a retry never swaps twice.
      if (swap) {
        asks.step(id, "swap", "now");
        fundNote("Swap BNB for the $U it is short of: confirm it in your wallet.");
        const h = await sendMarketTx(address, "multicall", [swap.call.deadline, swap.call.inner], swap.call.value, linked("swap"), { address: PROTOCOLS.pancakeSmartRouter as Address, abi: SWAP_ROUTER_ABI });
        d.swapped = true;
        asks.step(id, "swap", "done", { tx: h });
      }
      if (d.id === null) {
        const created = await call(0, (on) => sendMarketTx(address, "createJob", [provider, ESCROW.router, d.expiredAt, description, ESCROW.router], undefined, on, { address: ESCROW.commerce, abi: COMMERCE_ABI }));
        const receipt = await marketClient.getTransactionReceipt({ hash: created });
        const log = parseEventLogs({ abi: COMMERCE_ABI, eventName: "JobCreated", logs: receipt.logs })[0];
        if (!log) throw new Error("The job opened, but its number could not be read from the receipt.");
        d.id = log.args.jobId;
        asks.patch(id, { jobId: d.id.toString() });
      }
      const jid = d.id;
      if (!d.steps.has(1)) await call(1, (on) => sendMarketTx(address, "registerJob", [jid, ESCROW.policy], undefined, on, { address: ESCROW.router, abi: ROUTER_ABI }));
      if (!d.steps.has(2)) await call(2, (on) => sendMarketTx(address, "setBudget", [jid, cost, "0x"], undefined, on, { address: ESCROW.commerce, abi: COMMERCE_ABI }));
      if (!d.steps.has(3)) {
        const allowance = (await marketClient.readContract({ address: ESCROW.paymentToken, abi: TOKEN_ABI, functionName: "allowance", args: [address, ESCROW.commerce] })) as bigint;
        if (allowance < cost) {
          await call(3, (on) => sendMarketTx(address, "approve", [ESCROW.commerce, cost], undefined, on, { address: ESCROW.paymentToken, abi: TOKEN_ABI }));
        } else {
          // Already approved for at least the budget: nothing to sign.
          d.steps.add(3);
          asks.step(id, "s3", "skipped", { note: "Already approved" });
        }
      }
      /*
        A signed quote stands for minutes, and the agent checks it at the block
        the job is funded in. Funding after it lapses would lock the budget in
        a job the agent will refuse, so the run stops here and starts over with
        a fresh quote instead; the unfunded job simply lapses.
      */
      if (lapsed()) {
        progress.delete(offer.tokenId);
        asks.patch(id, (a) => ({ jobId: null, steps: a.steps.map((s) => (s.minor ? { ...s, state: "todo" as const, tx: null } : s)) }));
        throw new Error("The agent's signed quote ran out before the job was funded, so it was not funded. Try again for a fresh quote.");
      }
      funded = await call(4, (on) => sendMarketTx(address, "fund", [jid, cost, "0x"], undefined, on, { address: ESCROW.commerce, abi: COMMERCE_ABI }));
      jobId = jid;
    }

    const job = jobId!.toString();
    const outside = Boolean(offer.outside);
    const body = JSON.stringify(outside ? { jobId: job, tx: funded, subject: r.subject, tokenId: offer.tokenId, inputs: r.inputs } : { jobId: job, tx: funded, subject: r.subject });
    // Funded: the next hire of this agent from this page is a new job.
    progress.delete(offer.tokenId);
    asks.step(id, "fund", "done", { tx: funded, note: null });
    asks.step(id, "work", "now");
    asks.patch(id, {
      status: "working",
      workAt: Date.now(),
      jobId: job,
      tx: funded,
      recordBody: body,
      money: fundedWords(price, offer.name, outside),
      job: { status: "FUNDED", expiredAt: Number(d.expiredAt), submittedAt: null, submitTx: null, settleTx: null, verified: null, deliverableUrl: null, disputeSec: r.disputeSec, outside },
    });
    void recordJob(body, offer.tokenId);
    watchJob(id, job, { outside, disputeSec: r.disputeSec, recordBody: body, tokenId: offer.tokenId });
  } catch (e) {
    const s = escrowStopped(e, { done: d.steps.size, jobId: d.id?.toString() ?? null, batchSent });
    // A cancel is the person's choice: the step goes back to waiting, not red.
    const end = s.cancelled ? "todo" : "failed";
    if (current >= 0 && !d.steps.has(current)) asks.step(id, `s${current}`, end);
    asks.step(id, "fund", end, { note: null });
    // A batch the wallet sent whose result was not read: trying again could fund a second job.
    asks.patch(id, { status: s.cancelled ? "cancelled" : "failed", error: s.why, money: s.money, jobId: d.id?.toString() ?? null, retryable: !batchSent });
  }
}
