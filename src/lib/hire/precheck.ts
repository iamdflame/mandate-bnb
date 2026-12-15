/**
 * A free look before paying an agent to look.
 *
 * People paid Guard-1 up to four times to be told "This wallet has no Venus
 * position" (R1b, rank 7, all nine reviewers), though the site reads that for
 * free (GET /api/v1/diagnose). Before Pay, the hire drawer reads the wallet
 * the question names; where the agent's job has nothing there to look at, it
 * says so and the button reads "Pay anyway". And a question already answered
 * a moment ago is offered again before it is paid for twice.
 *
 * A read that failed says nothing at all: a failed read is never a fact, and
 * an agent is never made to look useless by our own missed read. Pure, for
 * tests.
 */

import type { WalletCheck } from "@/lib/core/checks";
import type { Ask } from "@/lib/hire/asks";

export type PreCheck = { tone: "empty" | "ok"; text: string };

/** The parts of the wallet check each job looks at, by the names the check gives what it could not read. */
const UNREAD = { positions: "PancakeSwap positions", venus: "Venus borrowing" } as const;

/** The jobs whose answer is about what one wallet holds, so a free read can say first whether there is anything. */
export function looksAtWallet(category: string | null): boolean {
  return category === "health-factor" || category === "rebalancing";
}

/** What the free read says about this question, or null where it has nothing sure to say. */
export function preCheck(category: string | null, name: string, c: WalletCheck): PreCheck | null {
  if (category === "health-factor") {
    if (c.unread.includes(UNREAD.venus) || !c.venus) return null;
    const v = c.venus;
    if (v.active === false) return { tone: "empty", text: `This wallet has no Venus loan, so ${name} has nothing to read. Its answer would say just that.` };
    if (v.borrowUsd === 0) return { tone: "empty", text: `This wallet borrows nothing on Venus, so nothing can be liquidated and ${name} has nothing to guard.` };
    if (typeof v.borrowUsd === "number" && v.borrowUsd > 0) return { tone: "ok", text: `This wallet has a Venus loan, so ${name} has something to read.` };
    return null;
  }
  if (category === "rebalancing") {
    if (c.unread.includes(UNREAD.positions)) return null;
    const open = c.positions.filter((p) => !p.closed);
    if (c.positions.length === 0) return { tone: "empty", text: `This wallet holds no PancakeSwap V3 position, so ${name} has nothing to keep in range. Its answer would say just that.` };
    if (open.length === 0) return { tone: "empty", text: `Every PancakeSwap V3 position on this wallet is closed, so ${name} has nothing to keep in range.` };
    return { tone: "ok", text: `This wallet holds ${open.length === 1 ? "an open PancakeSwap V3 position" : `${open.length} open PancakeSwap V3 positions`}, so ${name} has something to read.` };
  }
  return null;
}

/** The wallet a question is about, when it names exactly one: the free read is of that wallet. */
export function walletOf(inputs: { name: string; kind?: string }[], sent: Record<string, string>): string | null {
  for (const i of inputs) {
    const v = sent[i.name];
    if (i.kind === "wallet" && v && /^0x[0-9a-fA-F]{40}$/.test(v)) return v;
  }
  return null;
}

const keyOf = (inputs: Record<string, string>) =>
  JSON.stringify(
    Object.entries(inputs)
      .filter(([, v]) => v.trim())
      .map(([k, v]) => [k, v.trim().toLowerCase()])
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

/** An answer this agent gave to this exact question within the hour, so it is not paid for twice by mistake. */
export const REPEAT_MS = 60 * 60_000;

export function repeatOf(list: Ask[], agentId: string, inputs: Record<string, string>, now = Date.now()): Ask | null {
  const k = keyOf(inputs);
  return list.find((a) => a.agentId === agentId && a.status === "answered" && a.endedAt !== null && now - a.endedAt < REPEAT_MS && keyOf(a.inputs) === k) ?? null;
}
