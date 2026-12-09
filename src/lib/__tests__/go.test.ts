import { describe, expect, it } from "vitest";
import { GET } from "../../app/go/route";

const where = (q: string) => {
  const res = GET(new Request(`https://www.mandatemarkets.com/go?q=${encodeURIComponent(q)}`));
  expect(res.status).toBe(303);
  const to = new URL(res.headers.get("location")!);
  return `${to.pathname}${to.search}`;
};

describe("the home page's one box", () => {
  it("opens the job's page, ready-to-hire first, for words that plainly mean one job", () => {
    expect(where("protect my Venus loan")).toBe("/agents?category=health-factor&asked=protect%20my%20Venus%20loan");
    expect(where("better stablecoin yield")).toBe("/agents?category=yield-optimisation&asked=better%20stablecoin%20yield");
    expect(where("my LP is out of range")).toBe("/agents?category=rebalancing&asked=my%20LP%20is%20out%20of%20range");
    expect(where("run a grid on BNB")).toBe("/agents?category=grid-trading&asked=run%20a%20grid%20on%20BNB");
  });

  it("searches anything else as text, names included", () => {
    expect(where("Keel")).toBe("/agents?q=Keel");
  });

  it("sends a wallet to the check, an agent id to its page, a position id to the check", () => {
    expect(where("0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90")).toBe("/diagnose?q=0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90");
    expect(where("344123")).toBe("/agents/344123");
    expect(where("#344123")).toBe("/agents/344123");
    expect(where("7546488")).toBe("/diagnose?q=7546488");
  });

  it("opens the market when the box is empty", () => {
    expect(where("")).toBe("/agents");
  });
});
