import { describe, expect, it } from "vitest";
import { agentLabel, alphaWords, amountText, bnbText, chainName, dollarText, isHalted, jobPose, jobStatus, numberText, ownHires, rateTargets, type HireLike } from "../view/desk";

const USD1 = "0x8d0D000Ee44948FC98c9B98A4FA4921476f08B0d";
const U = "0xcE24439F2D9C6a2289F741120FE202248B666666";

describe("every amount on the desk has its unit (13 Dec audit)", () => {
  it("says a dollar stablecoin in dollars, with the token beside it", () => {
    expect(amountText("50000000000000000", USD1)).toEqual({ main: "$0.05", token: "USD1" });
    expect(amountText("10000000000000000", U)).toEqual({ main: "$0.01", token: "$U" });
    expect(amountText("1000000000000000000", U)).toEqual({ main: "$1.00", token: "$U" });
  });

  it("says BNB with its unit, never a bare 0.0002", () => {
    expect(amountText("200000000000000", "BNB")).toEqual({ main: "0.0002 BNB", token: null });
    expect(bnbText("2500000000000000")).toBe("0.0025 BNB");
  });

  it("says an amount too small to show as under 0.0001, never 0 or 0.00000", () => {
    expect(amountText("48649000000000", "BNB")?.main).toBe("under 0.0001 BNB");
    expect(numberText(0.00006)).toBe("under 0.0001");
    expect(dollarText(0.00004)).toBe("under $0.0001");
  });

  it("leaves exactly zero to the caller's words", () => {
    expect(amountText("0", "BNB")).toBeNull();
    expect(bnbText(0n, "None held now")).toBe("None held now");
  });

  it("names a token it does not know by its address rather than dropping the unit", () => {
    expect(amountText("1000000000000000000", "0x1111111111111111111111111111111111111111")?.main).toBe("1 token 0x1111…1111");
  });
});

describe("a job's state, the same test /jobs uses", () => {
  const job = (id: number, state: number, canonical = true) => ({ id, state, canonical, deployment: canonical ? "v2" : "v1" });

  it("calls our own September tests halted, drawn dozing, never running", () => {
    for (const id of [1, 2, 3, 4]) {
      expect(isHalted(job(id, 1), 5)).toBe(true);
      expect(jobPose(job(id, 1), 5)).toBe("dozing");
      expect(jobStatus(job(id, 1), 5)).toBe("Halted");
    }
  });

  it("draws a job at work only while it really runs", () => {
    expect(jobPose(job(7, 1), 5)).toBe("working");
    expect(jobStatus(job(7, 1), 5)).toBe("Running");
    expect(jobPose(job(5, 0), 5)).toBe("ready");
    expect(jobPose(job(6, 2), 5)).toBe("dozing");
  });

  it("says a job left on a replaced contract is left there, whatever its old state", () => {
    expect(isHalted(job(0, 1, false), 5)).toBe(false);
    expect(jobPose(job(0, 1, false), 5)).toBe("dozing");
    expect(jobStatus(job(0, 1, false), 5)).toBe("Left on v1");
  });
});

describe("alpha in words", () => {
  it("never says ahead by a negative number", () => {
    expect(alphaWords(-142)).toBe("Behind the benchmark by 1.42%");
    expect(alphaWords(1351)).toBe("Ahead of the benchmark by 13.51%");
    expect(alphaWords(0)).toBe("Level with the benchmark");
    expect(alphaWords(-0.4)).toBe("Level with the benchmark");
  });
});

describe("an agent's name", () => {
  it("calls our four by their names and always marks them ours", () => {
    expect(agentLabel("344123", "Mandate Guard-1")).toEqual({ name: "Guard-1", ours: true, named: true });
    expect(agentLabel("344123", null)).toEqual({ name: "Guard-1", ours: true, named: true });
  });

  it("marks our other agents ours, and nobody else's", () => {
    const ours = new Set(["337831"]);
    expect(agentLabel("337831", "MANDATE House Keeper B", ours)).toEqual({ name: "MANDATE House Keeper B", ours: true, named: true });
    expect(agentLabel("341556", "Keel", ours)).toEqual({ name: "Keel", ours: false, named: true });
  });

  it("never prints Agent # with nothing after it", () => {
    expect(agentLabel("", null).name).toBe("An agent we could not name");
    expect(agentLabel(null, "  ").name).toBe("An agent we could not name");
    expect(agentLabel("12", null).name).toBe("Agent #12");
  });
});

describe("Rate this hire, once per agent", () => {
  const h = (o: Partial<HireLike>): HireLike => ({ kind: "paid-call", agentId: "1", agentName: null, tx: "0xa", completed: true, onChain: true, at: "2026-09-25T00:00:00Z", sponsored: false, ...o });

  it("asks on the latest unrated hire of each agent only", () => {
    const hires = [
      h({ agentId: "1", tx: "0xA1", at: "2026-09-25T10:00:00Z" }),
      h({ agentId: "1", tx: "0xA2", at: "2026-09-26T10:00:00Z" }),
      h({ agentId: "2", tx: "0xB1", at: "2026-09-25T10:00:00Z" }),
      h({ agentId: "2", tx: "0xB2", at: "2026-09-27T10:00:00Z" }),
    ];
    expect(rateTargets(hires, ["0xb2"])).toEqual(new Set(["0xa2", "0xb1"]));
  });

  it("skips what cannot be rated: undelivered escrow, no transaction, sponsored, not on chain", () => {
    const hires = [
      h({ agentId: "3", kind: "escrow-job", completed: false, tx: "0xC1" }),
      h({ agentId: "4", tx: null }),
      h({ agentId: "5", tx: "0xE1", sponsored: true }),
      h({ agentId: "6", tx: "0xF1", onChain: false }),
      h({ agentId: "7", kind: "market-job", tx: "0xG1" }),
    ];
    expect(rateTargets(hires, []).size).toBe(0);
  });

  it("counts a wallet's own hires the same way the desk lists them", () => {
    expect(ownHires([h({ sponsored: true }), h({}), h({})])).toHaveLength(2);
  });
});

describe("the network", () => {
  it("is named, not numbered", () => {
    expect(chainName(56)).toBe("BNB Smart Chain");
    expect(chainName(1)).toBe("Ethereum");
    expect(chainName(999)).toBe("Another network (chain 999)");
    expect(chainName(null)).toBe("Unknown network");
  });
});
