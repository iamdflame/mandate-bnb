/**
 * A free try asks the way the agent's own card says to, and "Try free" is
 * offered only where the free call gave real work.
 *
 * 13 Dec: four agents counted ready to hire (ChainHelix's Health Factor
 * Monitor, Portfolio Rebalancer, Grid Trader and Yield Allocator) were
 * recorded as answering "unknown skill: undefined". The undefined skill was
 * ours: our free call sent a plain text part and named none. Their servers
 * take only negotiate and notify_funded; the work itself comes with a funded
 * escrowed job, which they deliver. And Brinkwatch was offered "Try free"
 * while its free call returned only a preview of the paid job.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Listing } from "@/lib/market/listing";

const net = vi.hoisted(() => ({ calls: [] as { url: string; body: unknown }[], answer: vi.fn() }));
vi.mock("@/lib/net/safe-fetch", async (orig) => ({
  ...(await orig<typeof import("@/lib/net/safe-fetch")>()),
  safeFetch: async (url: string, opts: { body?: string } = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    net.calls.push({ url, body });
    const out = net.answer(url, body) as { status?: number; json: unknown };
    return { status: out.status ?? 200, headers: new Headers(), text: JSON.stringify(out.json), truncated: false, bytes: 0, finalUrl: url, redirects: 0 };
  },
}));

const { tryFree, skillAsked, previewOnly, NoFreeAnswer, FreeRefused } = await import("../escrow/a2a");
const { freeWork } = await import("../conformance/run");
const { freeAnswers, tryFreeKind } = await import("../market/catalogue");

const rpc = (result: unknown) => ({ json: { jsonrpc: "2.0", id: 1, result } });
const rpcError = (message: string, code = -32602) => ({ json: { jsonrpc: "2.0", id: 1, error: { code, message } } });
const dataPart = (data: unknown) => rpc({ kind: "message", role: "agent", parts: [{ kind: "data", data }] });
const unknownSkill = (said: string, skills = ["negotiate", "notify_funded"]) => dataPart({ error: `unknown skill: ${said}`, skills, hint: "send the skill envelope as an A2A data part" });
const card = (ids: string[]) => ({ json: { name: "card", skills: ids.map((id) => ({ id, name: id })) } });

beforeEach(() => {
  net.calls.length = 0;
  net.answer.mockReset();
});

describe("what a server's reply says about naming a skill", () => {
  it("reads the skill-dispatch refusals in use on this registry, with the skills offered when listed", () => {
    expect(skillAsked({ value: { error: "unknown skill: undefined", skills: ["negotiate", "notify_funded"], hint: "send a data part" } })).toEqual({ skills: ["negotiate", "notify_funded"], said: "unknown skill: undefined" });
    expect(skillAsked({ value: '{"error":"unknown skill: None","skills":["negotiate","notify_funded"]}' })?.skills).toEqual(["negotiate", "notify_funded"]);
    expect(skillAsked({ refused: "message must carry a data part with a 'skill' field" })).toEqual({ skills: null, said: "message must carry a data part with a 'skill' field" });
    expect(skillAsked({ refused: 'Unknown skill: "health-factor"' })?.said).toMatch(/Unknown skill/);
  });

  it("never reads an answer, or an unrelated refusal, as one", () => {
    expect(skillAsked({ value: "My skills: health factor reports for any Venus account." })).toBeNull();
    expect(skillAsked({ value: { healthFactor: 2.1, skills: ["health"] } })).toBeNull();
    expect(skillAsked({ value: { error: "price must be a finite number" } })).toBeNull();
    expect(skillAsked({ refused: "rate limited, try again in a minute" })).toBeNull();
  });

  it("tells a preview of the paid job from an answer, keeping the seller's own note", () => {
    const brinkwatch = { preview: true, can_answer: true, price_u: 0.1, returns: "Venus health factor ...", note: "A preview checks the brief. The answer itself is delivered through a funded ERC-8183 job." };
    expect(previewOnly(brinkwatch)).toBe(brinkwatch.note);
    expect(previewOnly(JSON.stringify({ preview: true, can_answer: false, reason: "The brief names no amount" }))).toBe("The brief names no amount");
    expect(previewOnly({ preview: true })).toBe("");
    expect(previewOnly({ healthFactor: 51.19 })).toBeNull();
    expect(previewOnly({ preview: "a short summary", healthFactor: 2 })).toBeNull();
    expect(previewOnly("a plain text answer")).toBeNull();
  });
});

describe("a free try, asked as the agent's card says", () => {
  it("keeps a plain text answer from an agent on BNB's SDK, with one call", async () => {
    net.answer.mockReturnValue(dataPart({ healthFactor: 51.186 }));
    await expect(tryFree("https://agent.test/a2a", "Health factor for 0xabc")).resolves.toEqual({ healthFactor: 51.186 });
    expect(net.calls).toHaveLength(1);
    expect((net.calls[0]!.body as { params: { message: { parts: { kind: string }[] } } }).params.message.parts[0]!.kind).toBe("text");
  });

  it("names a work skill the server takes when its first reply asks for one, in a data part", async () => {
    net.answer.mockImplementationOnce(() => unknownSkill("undefined", ["health", "negotiate", "notify_funded"])).mockImplementationOnce(() => dataPart({ healthFactor: 2.4 }));
    await expect(tryFree("https://agent.test/healthmon/", "Health factor for 0xabc")).resolves.toEqual({ healthFactor: 2.4 });
    const sent = (net.calls[1]!.body as { params: { message: { parts: { kind: string; data: Record<string, unknown> }[] } } }).params.message.parts[0]!;
    expect(sent.kind).toBe("data");
    expect(sent.data).toMatchObject({ skill: "health", task_description: "Health factor for 0xabc" });
  });

  it("says a server that takes only negotiate and notify_funded has no free answer, without guessing at it", async () => {
    net.answer.mockReturnValue(unknownSkill("undefined"));
    const e = await tryFree("https://agents.chainhelix.test/healthmon/", "Health factor for 0xabc").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(NoFreeAnswer);
    expect((e as Error).message).toMatch(/takes only negotiate and notify_funded, so its work comes only with a paid escrowed job/);
    // In our words, for a line with no room to quote the agent whole.
    expect((e as InstanceType<typeof NoFreeAnswer>).short).toBe("its free endpoint takes only negotiate and notify_funded");
    expect(net.calls).toHaveLength(1);
  });

  it("reads the card for its work skills when the refusal lists none, and accepts the server's no", async () => {
    net.answer.mockImplementation((url: string, body: { params?: { message?: { parts?: { kind: string }[] } } } | null) => {
      if (url.endsWith("/a2a/.well-known/agent-card.json")) return card(["negotiate-erc8183-job", "erc8183-job-status", "notify_funded", "health-factor"]);
      if (!body) return { status: 404, json: {} };
      return body.params?.message?.parts?.[0]?.kind === "text" ? rpcError("message must carry a data part with a 'skill' field") : rpcError('Unknown skill: "health-factor"');
    });
    const e = await tryFree("https://cfo.test/a2a", "Venus health factor for 0xabc").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(NoFreeAnswer);
    expect((e as Error).message).toMatch(/does not answer its health-factor skill free/);
    expect(net.calls.some((c) => c.url.endsWith("/a2a/.well-known/agent-card.json"))).toBe(true);
  });

  it("does not call a reading failure of ours a finding about the agent: no list and no card is a plain refusal", async () => {
    net.answer.mockImplementation((_url: string, body: unknown) => (body ? rpcError("message must carry a data part with a 'skill' field") : { status: 404, json: {} }));
    const e = await tryFree("https://nocard.test/a2a", "task").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(FreeRefused);
    expect(e).not.toBeInstanceOf(NoFreeAnswer);
  });

  it("treats a preview of the paid job as no free answer", async () => {
    net.answer.mockReturnValue(dataPart({ preview: true, can_answer: true, price_u: 0.1, note: "The answer itself is delivered through a funded ERC-8183 job." }));
    const e = await tryFree("https://pokter.test/api/house/brinkwatch/a2a?chain=56", "Health factor for 0xabc").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(NoFreeAnswer);
    // The seller's note is quoted whole; the short form is ours.
    expect((e as Error).message).toBe("it answers free only with a preview of its paid job (“The answer itself is delivered through a funded ERC-8183 job.”)");
    expect((e as InstanceType<typeof NoFreeAnswer>).short).toBe("it answers free only with a preview of its paid job");
  });

  it("keeps a plain JSON-RPC refusal that is not about skills a refusal, as before", async () => {
    net.answer.mockReturnValue(rpcError("free questions are not answered", -32000));
    const e = await tryFree("https://agent.test/a2a", "task").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(FreeRefused);
    expect(e).not.toBeInstanceOf(NoFreeAnswer);
  });
});

describe("what our check records about the free call", () => {
  it("counts a free call as giving work only when its answer was the work", () => {
    expect(freeWork({ source: "free call", verdict: "pass", excerpt: '{"healthFactor":51.18}' })).toBe(true);
    expect(freeWork({ source: "free call", verdict: "fail", excerpt: '{"healthFactor":3}' })).toBe(true);
    expect(freeWork({ source: "free call", verdict: "not-comparable", excerpt: '{"plan":[]}' })).toBe(true);
    // Brinkwatch's preview was judged as an answer before previews were told apart: it stops counting at once.
    expect(freeWork({ source: "free call", verdict: "fail", excerpt: '{"preview":true,"can_answer":true,"price_u":0.1}' })).toBe(false);
    expect(freeWork({ source: "free call", verdict: "unreadable", excerpt: '{"error":"unknown skill: undefined","skills":["negotiate","notify_funded"]}' })).toBe(false);
    expect(freeWork({ source: null, verdict: "untested", excerpt: null })).toBe(false);
    expect(freeWork({ source: "test hire", verdict: "pass", excerpt: '{"healthFactor":2}' })).toBe(false);
    expect(freeWork({ source: "our agent", verdict: "pass", excerpt: "{}" })).toBe(false);
  });
});

describe("Try free, offered only where the free call gave real work", () => {
  const sdkSeller = (checked: Listing["checked"]): Listing =>
    ({
      tokenId: "990000011",
      name: "Seller",
      category: "health-factor",
      owner: "0x00000000000000000000000000000000000000bb",
      probe: { answered: true, status: 200, latencyMs: 40, endpoint: "https://seller.test/a2a", at: new Date().toISOString(), protocol: "a2a" },
      liveness: "live",
      quote: null,
      priceLabel: "0.1 $U",
      escrowQuote: { a2a: "https://seller.test/a2a", provider: "0x00000000000000000000000000000000000000bb", price: "100000000000000000", service: null, serviceName: null, needs: null, etaSeconds: 60, at: new Date().toISOString(), unpayable: null, kind: "sdk", notify: false },
      checked,
      protocols: [],
    }) as unknown as Listing;

  it("reads the recorded fact when the check recorded it, and the verdict alone from a summary written before", () => {
    expect(freeAnswers({ verdict: "fail", at: "", source: "free call", free: false })).toBe(false);
    expect(freeAnswers({ verdict: "pass", at: "", source: "free call", free: true })).toBe(true);
    expect(freeAnswers({ verdict: "untested", at: "", source: null, free: false })).toBe(false);
    expect(freeAnswers({ verdict: "pass", at: "" })).toBe(true);
    expect(freeAnswers({ verdict: "unreadable", at: "" })).toBe(false);
    // Never checked: we do not know it answers, so it is not offered.
    expect(freeAnswers(null)).toBe(false);
  });

  it("offers a ready SDK seller free only when its free call gave work", () => {
    expect(tryFreeKind(sdkSeller({ verdict: "pass", at: "", source: "free call", free: true }))).toBe("sdk");
    expect(tryFreeKind(sdkSeller({ verdict: "fail", at: "", source: "free call", free: false }))).toBeNull();
    expect(tryFreeKind(sdkSeller({ verdict: "untested", at: "", source: null, free: false }))).toBeNull();
    expect(tryFreeKind(sdkSeller(null))).toBeNull();
  });
});
