/**
 * What an agent's share card says (app/agents/[tokenId]/opengraph-image).
 *
 * A card is fetched by X, Telegram and the rest when a link is shared, and
 * kept by them for days, so every live fact on it carries the time it was
 * read, and the pose is the agent's real state then (lib/view/state poseOf),
 * never a mood. Only what is true goes on it: no price unless it quotes one
 * we can pay, no record unless the chain holds a decided paid job. Pure, so a
 * test can hold the words.
 */

import { CATEGORY_LABEL, type Category } from "@/lib/config";
import { poseOf } from "@/lib/view/state";
import type { CharacterState } from "@/components/characters/Agent";

export interface CardIn {
  tokenId: string;
  name: string | null;
  category: Category | null;
  /** One of Mandate's own four agents: labelled "Ours". */
  ours: boolean;
  /** The hire law's verdict (lib/market/hire-law). */
  ok: boolean;
  short: string | null;
  reason: string | null;
  answeredMinutesAgo: number | null;
  /** Its latest check against the chain: "pass", "fail", or null when unchecked. */
  checked: string | null;
  /** Its own 402 price as a buyer reads it ("0.05 USDT"), when it quotes one. */
  priceLabel: string | null;
  /** How a buyer pays it here, the hire law's first rail: per answer (x402), into escrow, or a job with capital. */
  rail: "x402" | "escrow" | "mandate" | null;
  /** Its record on BNB Chain's ERC-8183 escrow, from any marketplace's buyers. */
  /** `agents` above 1: the wallet it is paid at is shared by that many of one operator's agents, so the record is theirs together. */
  kernel: { delivered: number; decided: number; buyers: number; agents: number } | null;
  at: Date;
}

export interface Card {
  pose: CharacterState;
  name: string;
  job: string | null;
  ours: boolean;
  idLine: string;
  state: { tone: "ready" | "warn" | "err"; text: string };
  record: string | null;
  asOf: string;
}

const MAX_NAME = 42;

function readyText(a: CardIn): string {
  if (a.rail === "x402") return a.priceLabel ? `Ready to hire at ${a.priceLabel} a call` : "Ready to hire, paid per answer";
  if (a.rail === "mandate") return "Ready to hire for a job with capital";
  return "Ready to hire, paid through escrow";
}

export function agentCardOf(a: CardIn): Card {
  const pose = poseOf({ hireable: a.ok, answeredMinutesAgo: a.answeredMinutesAgo, checked: a.checked, whyNot: a.ok ? null : { short: a.short, reason: a.reason ?? "" } });
  const raw = a.name?.trim() || `Agent ${a.tokenId}`;
  const name = raw.length > MAX_NAME ? `${raw.slice(0, MAX_NAME - 1).trimEnd()}…` : raw;
  const state: Card["state"] =
    pose === "graveyard"
      ? { tone: "err", text: `Not ready to hire. ${a.short ?? "It took a payment and did not deliver"}.` }
      : a.ok
        ? { tone: "ready", text: readyText(a) }
        : { tone: "warn", text: `Not ready to hire. ${a.short ?? "It cannot be hired here now"}.` };
  const k = a.kernel;
  const record =
    k && k.decided > 0
      ? `${k.agents > 1 ? `Its operator's ${k.agents} agents delivered` : "Delivered"} ${k.delivered} of ${k.decided} paid ${k.decided === 1 ? "job" : "jobs"}${k.buyers ? ` for ${k.buyers} ${k.buyers === 1 ? "buyer" : "buyers"}` : ""}`
      : a.checked === "pass"
        ? "Its answer matched the chain when we checked"
        : null;
  const asOf = `As of ${a.at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}, ${a.at.toISOString().slice(11, 16)} UTC`;
  return {
    pose,
    name,
    job: a.category ? CATEGORY_LABEL[a.category] : null,
    ours: a.ours,
    idLine: `Agent ${a.tokenId} on BNB Smart Chain`,
    state,
    record,
    asOf,
  };
}
