import { beforeEach, describe, expect, it, vi } from "vitest";

/** What each seller here was asked, and what it answers: no call leaves the test. */
const asked: string[] = [];
let answer: (task: string) => unknown = () => ({});
vi.mock("@/lib/net/safe-fetch", () => ({
  safeFetch: async (_url: string, init: { body: string }) => {
    const task = JSON.parse(init.body).params.message.parts[0].data.task_description as string;
    asked.push(task);
    return { status: 200, text: JSON.stringify({ jsonrpc: "2.0", id: 1, result: answer(task) }) };
  },
}));

import { askWhom, NOT_A_SELLER_MS } from "@/lib/census/quotes";
import { quoteWith } from "@/lib/escrow/a2a";
import { contractTask } from "@/lib/escrow/task";
import { onePerProduct, siteOf } from "@/lib/market/listing";

const now = Date.parse("2026-12-16T03:00:00Z");
const agent = (tokenId: string, category: string | null, protocols: string[]) => ({ tokenId, category, protocols });

describe("whom we ask for an escrow price (16 Dec)", () => {
  it("asks an agent under a job that names A2A, answering or not, and any agent that answered within a day", () => {
    const agents = [agent("1", "rebalancing", ["A2A"]), agent("2", "health-factor", ["web"]), agent("3", null, ["A2A"]), agent("4", null, ["A2A", "MCP"]), agent("5", "rebalancing", [])];
    const answered = new Set(["2", "3"]);
    expect(askWhom(agents, (id) => answered.has(id), {}, now).map((a) => a.tokenId)).toEqual(["1", "2", "3"]);
  });

  it("asks one that sells nothing again after twenty hours, and one under a job that names A2A every round", () => {
    const agents = [agent("1", "rebalancing", ["a2a"]), agent("3", null, ["A2A"]), agent("4", null, ["A2A"])];
    const said = { "1": new Date(now - 60_000).toISOString(), "3": new Date(now - 60_000).toISOString(), "4": new Date(now - NOT_A_SELLER_MS - 1).toISOString() };
    expect(askWhom(agents, () => true, said, now).map((a) => a.tokenId)).toEqual(["1", "4"]);
  });
});

describe("a seller that prices nothing without an address", () => {
  const seller = { url: "https://seller.example/a2a", notify: false, skill: "negotiate", examples: [] };
  const forms = { structured: "Redcell", plain: "Redcell", mark: (t: string) => `${t}, via Mandate` };
  const quote = { provider: "0x003911a1DD39D21de18A4A54A8af8692cB62A301", price: "1000", currency: "U" };
  beforeEach(() => void asked.splice(0));

  it("is asked once more with a contract anyone can look up, and the task it priced is kept for the buyer to follow", async () => {
    answer = (task) => (/0x[0-9a-f]{40}/i.test(task) ? quote : { accepted: false, reason: "This task needs the 0x address of the contract to review" });
    const q = await quoteWith(seller, { ...forms, contract: contractTask() }, { signers: [] });
    expect(asked).toHaveLength(2);
    expect(asked[1]).toBe(`${contractTask()}, via Mandate`);
    expect(q).toMatchObject({ price: "1000", unpayable: null, declined: null, task: contractTask() });
  });

  it("is asked again when it said no the way BNB's SDK says it, inside its own answer", async () => {
    const no = { request: {}, response: { accepted: false, reason_code: "AMBIGUOUS", reason: "This task needs the 0x address of the contract to review before it can be priced." }, negotiation_hash: `0x${"1".repeat(64)}` };
    answer = (task) => (/0x[0-9a-f]{40}/i.test(task) ? quote : no);
    const q = await quoteWith(seller, { ...forms, contract: contractTask() }, { signers: [] });
    expect(asked).toHaveLength(2);
    expect(q).toMatchObject({ price: "1000", unpayable: null, task: contractTask() });
  });

  it("is not asked again when it turned the task down for another reason", async () => {
    answer = () => ({ accepted: false, reason: "We are closed this week" });
    const q = await quoteWith(seller, { ...forms, contract: contractTask() }, { signers: [] });
    expect(asked).toHaveLength(1);
    expect(q.declined).toBe("We are closed this week");
  });

  it("is not asked with a contract when no such form was given", async () => {
    answer = () => ({ accepted: false, reason: "This task needs the 0x address of the contract to review" });
    await quoteWith(seller, forms, { signers: [] });
    expect(asked).toHaveLength(1);
  });
});

describe("one product registered many times is one agent under More jobs", () => {
  const copy = (tokenId: string, name: string | null = "bubbleaiagent", description: string | null = "An AI agent") => ({ tokenId, name, description });

  it("keeps the copy that delivered the most paid work, then the oldest", () => {
    const rows = [copy("213332"), copy("212769"), copy("212840"), copy("7", "Redcell", "Reviews contracts")];
    expect(onePerProduct(rows, () => 0).map((a) => a.tokenId)).toEqual(["212769", "7"]);
    expect(onePerProduct(rows, (id) => (id === "213332" ? 3 : 0)).map((a) => a.tokenId)).toEqual(["213332", "7"]);
  });

  it("folds one site's two names for one product, and keeps two products of one site apart", () => {
    const at: Record<string, string> = {
      "198999": "https://cm-3c-site-36.bubbleupdappos.workers.dev/.well-known/agent-card.json",
      "212840": "https://cm-52-site-3d.bubbleupdappos.workers.dev/.well-known/agent-card.json",
      "365554": "https://api.elitr.example/news",
      "365555": "https://api.elitr.example/flow",
      "9": "https://someone-else.workers.dev/a2a",
    };
    const rows = [copy("212840", "bubbleaiagent", "ERC-8183 seller agent"), copy("198999", "bubbleai", "Seller agent with tools"), copy("365554", "Elitr News Analyst", "News"), copy("365555", "Elitr On-chain Flow Analyst", "Flows"), copy("9", "bubbleai", "Another maker's")];
    expect(onePerProduct(rows, () => 0, (id) => at[id] ?? null).map((a) => a.tokenId)).toEqual(["198999", "365554", "365555", "9"]);
    expect(siteOf(at["365554"])).toBe("elitr.example");
    expect(siteOf(null)).toBeNull();
  });

  it("never folds two agents that say nothing about themselves", () => {
    expect(onePerProduct([copy("1", null, null), copy("2", null, null)], () => 0)).toHaveLength(2);
  });
});
