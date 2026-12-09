import { describe, expect, it } from "vitest";
import { hostDown, x402Terms } from "../probe";
import { SELLER_DOWN } from "../ops/self-check";

const h = (o: Record<string, string>) => new Headers(o);

describe("a 402 is a price only when it carries x402 terms (9 Dec)", () => {
  it("does not take a platform's billing page for an agent's price", () => {
    // hallmark-agents.vercel.app, every path: Vercel's own 402 for a deployment disabled for billing.
    const vercel = h({ "x-vercel-error": "DEPLOYMENT_DISABLED", "content-type": "text/plain; charset=utf-8" });
    expect(x402Terms(vercel, "Payment required\n\nDEPLOYMENT_DISABLED")).toBe(false);
    expect(x402Terms(vercel, '{"error": {"code": "402", "message": "Payment required"}}')).toBe(false);
    expect(hostDown(vercel)).toMatch(/its host answers for it: the deployment is unavailable \(DEPLOYMENT_DISABLED\)/);
  });

  it("reads terms from the v2 header or a v1 body", () => {
    expect(x402Terms(h({ "payment-required": "eyJ4NDAyVmVyc2lvbiI6Mn0=" }), "")).toBe(true);
    expect(x402Terms(h({}), '{"x402Version":1,"accepts":[{"scheme":"exact"}]}')).toBe(true);
    expect(x402Terms(h({}), '{"accepts": []}')).toBe(true);
    expect(hostDown(h({ "payment-required": "x" }))).toBeNull();
  });

  it("does not count a bare 402 with no terms", () => {
    expect(x402Terms(h({}), "Payment Required")).toBe(false);
  });

  it("files a seller whose host is down as the seller's, never ours", () => {
    expect(SELLER_DOWN.test("its host answers for it: the deployment is unavailable (DEPLOYMENT_DISABLED)")).toBe(true);
    expect(SELLER_DOWN.test("it answered 503 without asking for payment")).toBe(true);
    expect(SELLER_DOWN.test("its 402 names no requirement this client can read")).toBe(false);
  });
});
