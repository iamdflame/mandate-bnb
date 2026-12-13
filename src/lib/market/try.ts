/**
 * Trying an agent free: its own endpoint, asked exactly the task a paid job
 * would carry, on the buyer's behalf. Shared by /api/try (one agent) and
 * /api/ask (every agent in a job), so both ask the same way.
 *
 * Our own four answer from their services, about the wallet named or our demo
 * account. An agent on BNB's SDK is asked over A2A. One that answers only
 * paid jobs says so, and that is reported as such, not as an error.
 */

import { escrowQuoteMap } from "@/lib/data/probes";
import { warm } from "@/lib/data/snapshots";
import { findAgent } from "@/lib/data/agents";
import { FreeRefused, NoFreeAnswer, tryFree } from "@/lib/escrow/a2a";
import { taskFor } from "@/lib/escrow/task";
import { HOUSE_SERVICES, poolNow } from "@/lib/house/services";
import { errorOnly } from "@/lib/conformance/run";
import { houseSlug } from "@/lib/market/performance";
import { DEMO_ADDRESS } from "@/lib/demo";

export type TryResult =
  | { kind: "answer"; task: string; answer: unknown }
  | { kind: "paid-only"; task: string; reason: string }
  | { kind: "refused"; reason: string }
  | { kind: "error"; reason: string }
  | { kind: "none"; reason: string };

/** Inputs as a try takes them: declared names only, plain strings, a task allowed to be long. */
export function tryInputs(given: unknown): Record<string, string> {
  return Object.fromEntries(
    Object.entries(given && typeof given === "object" ? (given as Record<string, unknown>) : {})
      .filter((e): e is [string, string] => /^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(e[0]) && typeof e[1] === "string")
      .map(([k, v]) => [k, v.slice(0, k === "task" ? 2_000 : 240)]),
  );
}

/** Whether a free try exists for this agent: one of ours, or a seller on BNB's SDK. Needs the escrow quotes warmed. */
export function canTry(tokenId: string): boolean {
  const slug = houseSlug(tokenId);
  if (slug && HOUSE_SERVICES[slug]) return true;
  return escrowQuoteMap()[tokenId]?.kind === "sdk";
}

/**
 * Asks one agent free. `as` names the job and the agent when the caller holds
 * them (an ask holds the market's card); otherwise the registry is read, and
 * an agent it cannot place is asked by name alone.
 */
export async function tryAgent(tokenId: string, inputs: Record<string, string>, as: { category?: string | null; name?: string } = {}): Promise<TryResult> {
  const slug = houseSlug(tokenId);
  const service = slug ? HOUSE_SERVICES[slug] : undefined;
  if (service) {
    const named = inputs.position && /^\d{1,10}$/.test(inputs.position) ? { position: inputs.position } : null;
    const wallet = (inputs.wallet ?? inputs.address) && /^0x[0-9a-fA-F]{40}$/.test(inputs.wallet ?? inputs.address ?? "") ? (inputs.wallet ?? inputs.address)! : null;
    const input = named ?? { wallet: wallet ?? DEMO_ADDRESS };
    const refused = service.validate(input);
    if (refused) return { kind: "refused", reason: refused };
    const task = `${service.name} for ${named ? `position ${named.position}` : wallet ? wallet : `the demo account ${DEMO_ADDRESS}, since no wallet was named`}`;
    try {
      return { kind: "answer", task, answer: await service.run(input) };
    } catch (e) {
      return { kind: "error", reason: `It could not answer just now: ${String((e as Error).message).slice(0, 120)}` };
    }
  }
  await warm(["probe", "escrow-quotes"]);
  const q = escrowQuoteMap()[tokenId];
  if (!q || q.kind !== "sdk") return { kind: "none", reason: "This agent has no free call to try." };
  const agent = as.category && as.name ? null : findAgent(tokenId);
  const category = as.category ?? agent?.category ?? null;
  const bnbUsd = category === "grid-trading" ? await poolNow().then((p) => p.usdtPerBnb, () => null) : null;
  const task = q.task ? inputs.task?.trim() || q.task : taskFor(category, as.name ?? agent?.name ?? `Agent ${tokenId}`, inputs, { bnbUsd });
  let answer: unknown;
  try {
    answer = await tryFree(q.a2a, task);
  } catch (e) {
    const said = String((e as Error).message).slice(0, 160);
    // Up, and with nothing free to give: its work comes with a paid job, and that is what it sells. Its own words are quoted whole.
    if (e instanceof NoFreeAnswer) return { kind: "paid-only", task, reason: `It answers only paid jobs: ${e.message}.` };
    if (e instanceof FreeRefused) return { kind: "paid-only", task, reason: `It answered, and turned a free question down: "${said}"` };
    return { kind: "error", reason: `The agent did not answer just now: ${said}` };
  }
  const refused = errorOnly(answer);
  if (refused) return { kind: "paid-only", task, reason: `It answers only paid jobs (${refused}).` };
  return { kind: "answer", task, answer };
}
