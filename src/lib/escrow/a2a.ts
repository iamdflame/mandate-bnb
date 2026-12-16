/**
 * Outside agents that sell through ERC-8183 escrow, priced over A2A.
 *
 * Some sellers on this registry do not answer a paid call. They publish an A2A
 * agent card with two skills, `negotiate` and `notify_funded`: ask for a
 * price and you get the wallet to name as the job's provider and the budget to
 * fund; fund a job on the kernel against that wallet, tell them its number,
 * and they read the job from the chain, do the work, and submit its hash.
 * The buyer's money waits in the escrow, not with the seller, and comes back
 * if nothing is submitted before the job expires.
 *
 * This reads that card, asks for the price in the seller's own words, and
 * keeps the quote only when it can be funded as it stands: in $U, on the same
 * kernel our escrow uses, on BNB Smart Chain. Every call goes through the
 * same guard as a probe, since the URL is whatever the registrant wrote.
 *
 * Two quote styles are in use. BNB's own agent SDK, which Agent Studio agents
 * are built on, answers with a quote the agent signs (see ./sdk.ts); the
 * provider is whoever signed it, and it must be a wallet the agent's
 * registration names. Older sellers answer with a plain {provider, price}.
 * One request carries the fields both read.
 */

import { getAddress, isAddress, recoverMessageAddress, type Address, type Hex } from "viem";
import { safeFetch } from "@/lib/net/safe-fetch";
import { ESCROW, ESCROW_TESTNET } from "./contracts";
import { checkSdkQuote, isSdkQuote, type SdkQuote } from "./sdk";

export interface EscrowQuote {
  /** The seller's A2A JSON-RPC endpoint: where the price came from and where a funded job is announced. */
  a2a: string;
  /** The wallet to name as the job's provider. */
  provider: Address;
  /** The budget to fund, in $U's smallest unit. */
  price: string;
  /** The seller's name for the service quoted, when it gave one. */
  service: string | null;
  serviceName: string | null;
  /** What the seller needs to do the work, in its own words: name to description. */
  needs: Record<string, string> | null;
  etaSeconds: number | null;
  at: string;
  /** Why a buyer here cannot fund it as quoted, when they cannot. */
  unpayable: string | null;
  /** "sdk": a signed quote in BNB's standard form, anchored in the job's description. "simple": a plain price. Absent on quotes taken before the SDK was read. */
  kind?: "sdk" | "simple";
  /** Whether the seller wants to be told a job is funded; SDK agents watch the chain instead. */
  notify?: boolean;
  /** The negotiation skill id its card lists, when not plain "negotiate". */
  skill?: string;
  /**
   * The task that earned this quote, when it was the card's own example
   * rather than our wording: a hire sends a task in that same form.
   */
  task?: string | null;
  /** Why the seller turned down every sample task we could form, when it did. */
  declined?: string | null;
  /** When we last asked it. */
  askedAt?: string;
}

/** A seller's answer that turned the task down, with its reason, as distinct from a broken answer. */
export class Declined extends Error {}

/** What we ask for in a quote's quality terms; an SDK agent refuses a request without any. */
const QUALITY = "Figures read from BNB Smart Chain at delivery, internally consistent, with their sources stated.";
const NOBODY = "0x0000000000000000000000000000000000000000" as Address;

const TIMEOUT = 12_000;

async function rpc(url: string, data: Record<string, unknown>): Promise<unknown> {
  const res = await safeFetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "message/send",
      params: { message: { role: "user", kind: "message", messageId: crypto.randomUUID(), parts: [{ kind: "data", data }] } },
    }),
    timeoutMs: TIMEOUT,
  });
  let j: { result?: unknown; error?: { code?: number; message?: string } } | null = null;
  try {
    j = JSON.parse(res.text);
  } catch {
    j = null;
  }
  // "Invalid params" names what the task lacked: the seller turning our wording down, not a broken seller.
  if (j?.error?.code === -32602) throw new Declined((j.error.message ?? "it rejected the task's parameters").slice(0, 240));
  if (res.status >= 400) throw new Error(`it answered ${res.status}`);
  if (!j) throw new Error("its answer was not JSON");
  if (j.error) throw new Error(j.error.message ?? "it answered with an error");
  return j.result;
}

/**
 * The first object in an A2A answer that carries the named fields, wherever
 * the seller put it: straight in the result, or in a task's artifacts or a
 * message's parts. Both shapes are in use on this registry.
 */
export function findData(v: unknown, has: (o: Record<string, unknown>) => boolean, depth = 0): Record<string, unknown> | null {
  if (!v || typeof v !== "object" || depth > 6) return null;
  if (!Array.isArray(v) && has(v as Record<string, unknown>)) return v as Record<string, unknown>;
  for (const x of Array.isArray(v) ? v : Object.values(v)) {
    const hit = findData(x, has, depth + 1);
    if (hit) return hit;
  }
  return null;
}

/** The seller's A2A endpoint, from its agent card, when the card says it sells through escrow, and whether it wants telling. */
export async function escrowSeller(services: { name?: string; endpoint?: string }[]): Promise<{ url: string; notify: boolean; skill: string; examples: string[] } | null> {
  /*
    A registration that is itself an A2A agent card names its endpoint as
    the card's `url`, not as an "a2a" service: Agent Souk's Health Guard
    (#404603) sells escrowed jobs that way, and was never asked for a price
    (9 Dec). An endpoint whose path ends in /a2a is taken for one.
  */
  const endsA2a = (u: string | undefined) => {
    try {
      return Boolean(u) && /\/a2a\/?$/i.test(new URL(u!).pathname);
    } catch {
      return false;
    }
  };
  const a2a =
    services.find((s) => /^a2a$/i.test(s.name ?? "") && /^https:/i.test(s.endpoint ?? ""))?.endpoint ??
    services.find((s) => /^(url|endpoint)$/i.test(s.name ?? "") && /^https:/i.test(s.endpoint ?? "") && endsA2a(s.endpoint))?.endpoint;
  if (!a2a) return null;
  const listed = services.find((s) => /agent.?card/i.test(s.name ?? "") && /^https:/i.test(s.endpoint ?? ""))?.endpoint;
  const at = new URL(a2a);
  const origin = at.origin;
  /*
    A query on the registered endpoint chooses something, usually the network
    (our testnet identities register /a2a/<agent>?chain=97). The card is read
    from the path without it, and the query is kept on the endpoint the card
    names: it used to land mid-path, and the card's own URL then dropped it,
    so a testnet seller was asked for a mainnet price.
  */
  const query = at.search;
  const bare = query ? a2a.slice(0, a2a.length - query.length) : a2a;
  // Some cards list the agent card itself as the A2A service.
  const isCard = /\/\.well-known\/agent(-card)?\.json$/i.test(bare);
  // The agent's own card before its host's: one host can serve several agents, each under its own path.
  // Beside the endpoint too: Agent Souk serves /api/souk-grid/a2a with its card at /api/souk-grid/.well-known (9 Dec).
  const trimmed = bare.replace(/\/$/, "");
  const parent = trimmed.replace(/\/[^/]+$/, "");
  const tries = [
    listed,
    isCard ? a2a : null,
    `${trimmed}/.well-known/agent-card.json`,
    !isCard && parent.length > origin.length ? `${parent}/.well-known/agent-card.json` : null,
    `${origin}/.well-known/agent-card.json`,
  ].filter(Boolean) as string[];
  let read = false;
  for (const url of tries) {
    const res = await safeFetch(url, { timeoutMs: TIMEOUT, headers: { accept: "application/json" } }).catch(() => null);
    if (!res || res.status !== 200) continue;
    let card: { url?: string; skills?: { id?: string; examples?: unknown }[]; supportedInterfaces?: { url?: string }[] };
    try {
      card = JSON.parse(res.text);
    } catch {
      continue;
    }
    read = true;
    const skills = new Set((card.skills ?? []).map((s) => s.id));
    // "negotiate-erc8183-job" is the id in BNB's SDK examples; agents on this registry also say "negotiate".
    const skill = skills.has("negotiate-erc8183-job") ? "negotiate-erc8183-job" : skills.has("negotiate") ? "negotiate" : null;
    if (!skill) {
      if (isCard || url === listed) return null;
      continue;
    }
    // The card names its own endpoint; it must be https, and the one the registration lists wins a tie.
    const named = [card.url, ...(card.supportedInterfaces ?? []).map((i) => i.url)].find((u) => typeof u === "string" && /^https:/i.test(u));
    const keepsQuery = named && query && !new URL(named).search && new URL(named).origin === origin;
    const endpoint = named ? (keepsQuery ? `${named}${query}` : named) : isCard ? null : a2a;
    /*
      The card's own task examples, from its work skills (not the protocol
      ones). Several sellers read only a structured task, and say so: "send
      task_description as the flat JSON object in the agent card's work skill
      example" (ChainHelix, 6 Oct). A plain-English ask got no price from them.
    */
    const protocolSkill = /negotiat|notify|status|erc.?8183/i;
    const examples = (card.skills ?? [])
      .filter((s) => !protocolSkill.test(String(s.id ?? "")))
      .flatMap((s) => (Array.isArray(s.examples) ? s.examples : []))
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0 && x.length <= 2_000);
    return endpoint ? { url: endpoint, notify: skills.has("notify_funded"), skill, examples } : null;
  }
  // Cards were read and none sells escrowed jobs: a finding. No card could be read: our failure, not a finding.
  if (read) return null;
  throw new Error("no agent card could be read");
}

/**
 * Asks the seller for its price. `signers` are the wallets the agent's
 * registration names (its owner, its agent wallet); a signed quote from any
 * other wallet is refused, so a card pointed at someone else's server cannot
 * sell their work under its own name.
 */
export async function negotiate(a2a: string, ask: string, opts: { signers: string[]; notify?: boolean; skill?: string; chainId?: 56 | 97 } = { signers: [] }): Promise<EscrowQuote> {
  return (await negotiateFull(a2a, ask, opts)).quote;
}

/** The quote, and for an SDK seller the signed answer itself, which the job's description must carry. */
export async function negotiateFull(a2a: string, ask: string, opts: { signers: string[]; notify?: boolean; skill?: string; chainId?: 56 | 97 }): Promise<{ quote: EscrowQuote; sdk: SdkQuote | null }> {
  const result = await rpc(a2a, { skill: opts.skill ?? "negotiate", task_description: ask, description: ask, terms: { deliverables: ask, quality_standards: QUALITY } });
  const sdk = findData(result, (o) => isSdkQuote(o) && ("negotiation_hash" in o || (o.response as { accepted?: boolean })?.accepted === false)) as SdkQuote | null;
  if (!sdk) {
    // A plain "no" is not a broken answer: it says why, and the next form of the task may be accepted.
    const no = findData(result, (o) => o.accepted === false || (o.response as { accepted?: boolean } | undefined)?.accepted === false);
    if (no) {
      const r = (no.response as { reason?: unknown; reason_code?: unknown } | undefined) ?? {};
      throw new Declined(String(no.reason ?? r.reason ?? r.reason_code ?? no.reason_code ?? "it declined the task").slice(0, 240));
    }
    const quote: EscrowQuote = { ...quoteFrom(result, a2a), kind: "simple", notify: opts.notify ?? true };
    /*
      A plain quote that is signed is held to its signature: the hash it
      signed must recover to the provider it names (EIP-191 over the raw hash,
      as Agent Souk signs), and that provider must be one of the wallets the
      agent's registration names. Unsigned plain quotes are read as before.
    */
    const signed = findData(result, (o) => typeof o.negotiation_hash === "string" && typeof o.provider_sig === "string");
    if (signed && !quote.unpayable) {
      const by = await recoverMessageAddress({ message: { raw: signed.negotiation_hash as Hex }, signature: signed.provider_sig as Hex }).catch(() => null);
      if (!by || getAddress(by) !== quote.provider) quote.unpayable = "its quote is signed by a wallet other than the provider it names";
      else if (opts.signers.length && !opts.signers.some((w) => isAddress(w) && getAddress(w) === quote.provider)) quote.unpayable = "it names a provider wallet its registration does not";
    }
    return { quote, sdk: null };
  }
  // A testnet seller quotes for BNB's testnet kernel in test $U; each network's quote is checked against its own kernel and token.
  const kernel = opts.chainId === 97 ? ESCROW_TESTNET : ESCROW;
  const checked = await checkSdkQuote(sdk, { chainId: opts.chainId ?? 56, commerce: kernel.commerce, token: kernel.paymentToken, signers: opts.signers });
  const at = new Date().toISOString();
  if ("refused" in checked) {
    return { quote: { a2a, provider: NOBODY, price: "0", service: null, serviceName: null, needs: null, etaSeconds: null, at, unpayable: checked.refused, kind: "sdk", notify: opts.notify ?? false }, sdk };
  }
  const c = checked.ok;
  return {
    quote: { a2a, provider: c.provider, price: c.price.toString(), service: null, serviceName: null, needs: null, etaSeconds: c.etaSeconds, at, unpayable: c.price > 0n ? null : "it quoted no price", kind: "sdk", notify: opts.notify ?? false },
    sdk,
  };
}

/** A seller's answer to `negotiate`, read as a quote a buyer here can or cannot fund. Pure, for tests. */
export function quoteFrom(result: unknown, a2a: string): EscrowQuote {
  // Some sellers name the provider `provider_address` and the token by its address in `currency` (Agent Souk, 9 Dec).
  const q = findData(result, (o) => (typeof o.provider === "string" || typeof o.provider_address === "string") && (typeof o.price === "string" || typeof o.price === "number"));
  if (!q) throw new Error("its answer names no provider and price");
  if (q.accepted === false) throw new Error("it declined to quote");
  // Some sellers' addresses are not checksummed (Agent Souk's mixes case): read the address, not its capitals.
  const named = String(q.provider ?? q.provider_address).toLowerCase();
  if (!isAddress(named)) throw new Error("the provider it named is not an address");
  const price = BigInt(String(q.price));
  const token = typeof q.payment_token === "string" ? q.payment_token : typeof q.currency === "string" && isAddress(q.currency.toLowerCase()) ? q.currency.toLowerCase() : null;
  const kernel = typeof q.verifying_contract === "string" ? q.verifying_contract : String(q.payment ?? "").match(/0x[0-9a-fA-F]{40}/)?.[0] ?? null;
  const currency = token ? "" : String(q.currency ?? "").replace(/^\$/, "");
  const chain = q.chain_id === undefined ? 56 : Number(q.chain_id);
  const unpayable =
    price <= 0n
      ? "it quoted no price"
      : chain !== 56
        ? `it settles on chain ${chain}, not BNB Smart Chain`
        : token && getAddress(token) !== getAddress(ESCROW.paymentToken)
          ? "it wants a token other than $U"
          : !token && currency && currency.toUpperCase() !== "U"
            ? `it wants ${currency}, and the escrow here pays in $U`
            : kernel && getAddress(kernel) !== getAddress(ESCROW.commerce)
              ? "its escrow is a different contract from the ERC-8183 kernel we use"
              : null;
  const needs = q.needs && typeof q.needs === "object" && !Array.isArray(q.needs) ? Object.fromEntries(Object.entries(q.needs as Record<string, unknown>).map(([k, v]) => [k, String(v)])) : null;
  // A service id is a short token ("health_factor"); some sellers put a phrase there instead, which is its name.
  const id = typeof q.service === "string" && /^[a-z0-9_-]{1,40}$/i.test(q.service) ? q.service : null;
  return {
    a2a,
    provider: getAddress(named),
    price: price.toString(),
    service: id,
    serviceName: typeof q.name === "string" ? q.name.slice(0, 80) : !id && typeof q.service === "string" ? q.service.slice(0, 80) : null,
    needs,
    etaSeconds: Number.isFinite(Number(q.estimated_completion_seconds)) ? Number(q.estimated_completion_seconds) : null,
    at: new Date().toISOString(),
    unpayable,
  };
}

/** Tells the seller a job is funded, with what it needs. Its answer is kept as it gave it. */
export async function notifyFunded(a2a: string, jobId: string, inputs: Record<string, unknown>): Promise<{ text: string; url: string | null }> {
  const result = await rpc(a2a, { skill: "notify_funded", job_id: jobId, ...inputs });
  const text = JSON.stringify(result);
  const url = text.match(/"(?:document_url|deliverable_url|result_url|url)"\s*:\s*"(https:\/\/[^"]{1,300})"/)?.[1] ?? null;
  return { text, url };
}

/** A free try the agent answered with a JSON-RPC error: it is up, and declined to do this free. */
export class FreeRefused extends Error {}

/**
 * A free try that reached the agent and found no work to give free: its server
 * takes only the escrow protocol's skills, or answers with a preview of the
 * paid job. Not a broken agent and not a wrong answer: it sells its work only
 * as a paid escrowed job, so there is nothing free to show or to check.
 * `message` quotes the agent's own words; `short` says it in ours, for a
 * line that has no room to quote them whole.
 */
export class NoFreeAnswer extends FreeRefused {
  constructor(
    message: string,
    readonly short: string,
  ) {
    super(message);
  }
}

/** Skills that sell, track or describe a job rather than do it: none of them is a free answer. */
const NOT_WORK = /negotiat|notify|status|erc.?8183|preview/i;
/** What a server says when the message named no skill it takes. */
const NAME_A_SKILL = /unknown skill|no skill|skill\W{0,3}\s*(is )?(required|missing)|(carry|name|send|specify)\b.{0,60}\bskill\b/i;

const parsed = (v: unknown): unknown => {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
};

/**
 * The server asking for a skill to be named, with the skills it says it takes
 * when it lists them, from its JSON-RPC refusal or its answer. Servers that
 * dispatch on a data part's `skill` answer a plain text task "unknown skill:
 * undefined" (ChainHelix, plinth) or refuse it as invalid params ("message
 * must carry a data part with a 'skill' field", cfo). An answer in plain text
 * is never read as this, whatever it says. Pure, for tests.
 */
export function skillAsked(reply: { refused: string } | { value: unknown }): { skills: string[] | null; said: string } | null {
  if ("refused" in reply) return NAME_A_SKILL.test(reply.refused) ? { skills: null, said: reply.refused.slice(0, 200) } : null;
  const v = parsed(reply.value);
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.error !== "string" || !NAME_A_SKILL.test(o.error)) return null;
  const skills = Array.isArray(o.skills) ? o.skills.filter((s): s is string => typeof s === "string") : [];
  return { skills: skills.length ? skills : null, said: o.error.slice(0, 200) };
}

/**
 * The seller's note when its free answer is only a preview of the paid job
 * (`"preview": true`, as Pokter's agents answer: what the job would return and
 * how to fund it), else null. Pure, for tests.
 */
export function previewOnly(answer: unknown): string | null {
  const v = parsed(answer);
  if (!v || typeof v !== "object" || Array.isArray(v) || (v as { preview?: unknown }).preview !== true) return null;
  const o = v as Record<string, unknown>;
  return typeof o.note === "string" ? o.note.slice(0, 240) : typeof o.reason === "string" ? o.reason.slice(0, 240) : "";
}

/** A card's skill ids, read beside the endpoint and then at its host; null when no card can be read. */
async function cardSkills(a2a: string): Promise<string[] | null> {
  const at = new URL(a2a);
  const bare = a2a.slice(0, a2a.length - at.search.length).replace(/\/$/, "");
  const parent = bare.replace(/\/[^/]+$/, "");
  const tries = [`${bare}/.well-known/agent-card.json`, parent.length > at.origin.length ? `${parent}/.well-known/agent-card.json` : null, `${at.origin}/.well-known/agent-card.json`];
  for (const url of tries.filter((u): u is string => Boolean(u))) {
    const res = await safeFetch(url, { timeoutMs: TIMEOUT, headers: { accept: "application/json" } }).catch(() => null);
    if (!res || res.status !== 200) continue;
    try {
      const card = JSON.parse(res.text) as { skills?: { id?: unknown }[] };
      return (Array.isArray(card.skills) ? card.skills : []).map((s) => s?.id).filter((id): id is string => typeof id === "string");
    } catch {
      continue;
    }
  }
  return null;
}

type FreeReply = { refused: string } | { value: unknown };

/** One free message, as a plain text part or as a skill's data part, read for its first text or data. */
async function freeMessage(a2a: string, part: { kind: "text"; text: string } | { kind: "data"; data: Record<string, unknown> }): Promise<FreeReply> {
  const res = await safeFetch(a2a, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "message/send", params: { message: { role: "user", kind: "message", messageId: crypto.randomUUID(), parts: [part] } } }),
    timeoutMs: 20_000,
    maxBytes: 256 * 1024,
  });
  const j = JSON.parse(res.text) as { result?: { artifacts?: { parts?: { kind?: string; text?: string; data?: unknown }[] }[]; parts?: { kind?: string; text?: string; data?: unknown }[] }; error?: { message?: string } };
  // It answered, and its answer was a refusal: up, but not doing this free.
  if (j.error) return { refused: j.error.message ?? "it answered with an error" };
  const parts = [...(j.result?.artifacts?.flatMap((a) => a.parts ?? []) ?? []), ...(j.result?.parts ?? [])];
  const p = parts.find((x) => x.kind === "data" || x.kind === "text");
  if (!p) throw new Error("its answer carried no text or data");
  return { value: p.kind === "data" ? p.data : p.text };
}

/**
 * The free answer an agent gives over A2A, asked exactly the task a paid job
 * would carry. A plain text task first, which agents on BNB's SDK answer. A
 * server that dispatches on a named skill is asked again, the task in a data
 * part naming a work skill it takes, from its own list or else its card:
 * our text named none, and its "unknown skill: undefined" was our request's
 * fault (13 Dec), not an answer of its. One that takes only negotiate and
 * notify_funded, or answers only with a preview of the paid job, has no free
 * answer, and says so as NoFreeAnswer.
 */
export async function tryFree(a2a: string, task: string): Promise<unknown> {
  const first = await freeMessage(a2a, { kind: "text", text: task });
  const asked = skillAsked(first);
  if (!asked) {
    if ("refused" in first) throw new FreeRefused(first.refused);
    return workOf(first.value);
  }
  const offered = asked.skills ?? (await cardSkills(a2a).catch(() => null));
  // No list and no card: our reading failed, which is not a finding about the agent.
  if (!offered) throw new FreeRefused(`it asked for a skill (“${asked.said}”), and its card could not be read to name one`);
  const work = offered.filter((s) => !NOT_WORK.test(s));
  if (!work.length) {
    const short = offered.length ? `its free endpoint takes only ${offered.join(" and ")}` : "its card names no skill that does the work";
    throw new NoFreeAnswer(offered.length ? `${short}, so its work comes only with a paid escrowed job` : `it asked for a skill (“${asked.said}”), and ${short}`, short);
  }
  const second = await freeMessage(a2a, { kind: "data", data: { skill: work[0], task_description: task, description: task } });
  const again = skillAsked(second);
  if (again) {
    const short = `it does not answer its ${work[0]} skill free`;
    throw new NoFreeAnswer(`${short} (“${again.said}”), so its work comes only with a paid escrowed job`, short);
  }
  if ("refused" in second) throw new FreeRefused(second.refused);
  return workOf(second.value);
}

/** The free answer, unless it is only a preview of the paid job. */
function workOf(value: unknown): unknown {
  const preview = previewOnly(value);
  const short = "it answers free only with a preview of its paid job";
  if (preview !== null) throw new NoFreeAnswer(`${short}${preview ? ` (“${preview}”)` : ""}`, short);
  return value;
}

/** How checkSdkQuote (lib/escrow/sdk) words a seller's own "no". */
const SDK_DECLINED = "it declined: ";
/** A seller saying it cannot price without an address to look at. */
const NEEDS_ADDRESS = /\b(0x|contract|token)\b.{0,40}\baddress\b|\baddress\b.{0,40}\b(contract|token)\b/i;

/**
 * A price for the census: the task in the forms a seller may accept, in turn.
 * Its card's own example first, then our structured task for the job, then
 * its name, then a task naming a contract when it said it needs one. A task
 * it priced only in one of those two forms is kept, for a buyer to follow. A
 * seller that turns all of them down is recorded as having done so, with its
 * reason, rather than as having no price.
 */
export async function quoteWith(
  seller: { url: string; notify: boolean; skill: string; examples: string[] },
  forms: { structured: string; plain: string; /** Tried last, and only when the seller said it needs an address to look at. */ contract?: string; mark: (task: string) => string },
  opts: { signers: string[]; chainId?: 56 | 97 },
): Promise<EscrowQuote> {
  const example = seller.examples[0] ? forms.mark(seller.examples[0]) : undefined;
  const asks = [...new Set([example, forms.structured, forms.plain].filter((x): x is string => Boolean(x && x.trim())))];
  let reason = "";
  const contract = forms.contract ? forms.mark(forms.contract) : undefined;
  for (let i = 0; i < asks.length || (i === asks.length && contract && NEEDS_ADDRESS.test(reason)); i++) {
    const ask = asks[i] ?? contract!;
    try {
      const q = await negotiate(seller.url, ask, { signers: opts.signers, notify: seller.notify, skill: seller.skill, chainId: opts.chainId });
      // A seller on BNB's SDK turns a task down inside its own answer, not with an error (Redcell): the next form may be accepted.
      const no = q.unpayable?.startsWith(SDK_DECLINED) ? q.unpayable.slice(SDK_DECLINED.length) : null;
      if (no !== null) throw new Declined(no);
      // The card's own example, kept unmarked: a hire marks it again on the way out.
      return { ...q, ...(seller.skill !== "negotiate" ? { skill: seller.skill } : {}), task: ask === example ? seller.examples[0]! : ask === contract ? forms.contract! : null, declined: null, askedAt: new Date().toISOString() };
    } catch (e) {
      if (!(e instanceof Declined)) throw e;
      reason = e.message;
    }
  }
  const at = new Date().toISOString();
  return {
    a2a: seller.url,
    provider: NOBODY,
    price: "0",
    service: null,
    serviceName: null,
    needs: null,
    etaSeconds: null,
    at,
    unpayable: `it turned down every sample task we could form (${reason})`,
    kind: "sdk",
    notify: seller.notify,
    ...(seller.skill !== "negotiate" ? { skill: seller.skill } : {}),
    task: null,
    declined: reason,
    askedAt: at,
  };
}
