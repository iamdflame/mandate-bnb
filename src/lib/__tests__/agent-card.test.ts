/**
 * An agent's share card (18 Dec) says only what is true when it is read, and
 * says when that was: no price it does not quote, no record the chain does not
 * hold, and its real pose.
 */

import { describe, expect, it } from "vitest";
import { agentCardOf, type CardIn } from "../view/agent-card";

const AT = new Date(Date.UTC(2026, 11, 18, 22, 40));
const base: CardIn = {
  tokenId: "344123",
  name: "Guard-1",
  category: "health-factor",
  ours: true,
  ok: true,
  short: null,
  reason: null,
  answeredMinutesAgo: 4,
  checked: "pass",
  priceLabel: "0.05 USD1",
  rail: "x402",
  kernel: { delivered: 17, decided: 17, buyers: 13, agents: 1 },
  at: AT,
};

describe("an agent's share card", () => {
  it("shows a ready agent awake, its price per call and its paid record, dated", () => {
    const c = agentCardOf(base);
    expect(c.pose).toBe("awake");
    expect(c.state).toEqual({ tone: "ready", text: "Ready to hire at 0.05 USD1 a call" });
    expect(c.record).toBe("Delivered 17 of 17 paid jobs for 13 buyers");
    expect(c.asOf).toBe("As of 18 Dec 2026, 22:40 UTC");
    expect(c.job).toBe("Health Factor Monitoring");
    expect(c.ours).toBe(true);
    expect(c.idLine).toBe("Agent 344123 on BNB Smart Chain");
  });

  it("says a record is an operator's agents' together when they share one wallet", () => {
    expect(agentCardOf({ ...base, kernel: { delivered: 9, decided: 10, buyers: 4, agents: 3 } }).record).toBe("Its operator's 3 agents delivered 9 of 10 paid jobs for 4 buyers");
  });

  it("says how a buyer pays, and names no price it does not quote", () => {
    expect(agentCardOf({ ...base, rail: "escrow" }).state.text).toBe("Ready to hire, paid through escrow");
    expect(agentCardOf({ ...base, rail: "mandate" }).state.text).toBe("Ready to hire for a job with capital");
    expect(agentCardOf({ ...base, priceLabel: null }).state.text).toBe("Ready to hire, paid per answer");
  });

  it("says why an agent cannot be hired, and draws it dozing", () => {
    const c = agentCardOf({ ...base, ok: false, short: "Did not answer our last call", answeredMinutesAgo: 600 });
    expect(c.pose).toBe("dozing");
    expect(c.state).toEqual({ tone: "warn", text: "Not ready to hire. Did not answer our last call." });
  });

  it("marks an agent that took a payment and did not deliver", () => {
    const c = agentCardOf({ ...base, ok: false, short: "Took payment, returned an error", answeredMinutesAgo: null });
    expect(c.pose).toBe("graveyard");
    expect(c.state.tone).toBe("err");
  });

  it("claims no record the chain does not hold", () => {
    expect(agentCardOf({ ...base, kernel: null, checked: null }).record).toBeNull();
    expect(agentCardOf({ ...base, kernel: { delivered: 0, decided: 0, buyers: 0, agents: 1 }, checked: null }).record).toBeNull();
    expect(agentCardOf({ ...base, kernel: null, checked: "pass" }).record).toBe("Its answer matched the chain when we checked");
    expect(agentCardOf({ ...base, kernel: { delivered: 1, decided: 1, buyers: 1, agents: 1 } }).record).toBe("Delivered 1 of 1 paid job for 1 buyer");
  });

  it("draws a failed check as failed, whatever else is true", () => {
    expect(agentCardOf({ ...base, checked: "fail" }).pose).toBe("failed");
  });

  it("shortens a long name, and names an unnamed agent by its id", () => {
    const long = agentCardOf({ ...base, name: "A very long agent name that goes on and on past the card" });
    expect(long.name.length).toBeLessThanOrEqual(42);
    expect(long.name.endsWith("…")).toBe(true);
    expect(agentCardOf({ ...base, name: "  " }).name).toBe("Agent 344123");
  });

  it("gives no job to an agent under none of the four", () => {
    expect(agentCardOf({ ...base, category: null }).job).toBeNull();
  });
});
