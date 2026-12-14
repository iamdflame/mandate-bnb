import { describe, expect, it } from "vitest";
import { allLink, atStake, cleanInput, findingMoney, fixLink, hireNamed, inputProblem, leadOffer, loanMoney, moneyText, nothingFound, verdictWords } from "../view/check";
import { hireTitle, hireTitleParts, jobSubject, taskText } from "../view/hire";
import { FEE_FALLBACK, LIMIT_BOUNDS, RELAY_PER_TX, bnbNeed, bnbUp, limitProblem } from "../view/leash";
import { LIMITS } from "../leash/policy";
import { freeCounts } from "../market/ask";
import { freeLine } from "../market/ask-terms";
import { payOptions } from "../view/agent";
import type { Diagnosis, Finding } from "../diagnose";
import type { IdleReading, VenusReading } from "../diagnose/positions";

const DEMO = "0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90";

const venus = (o: Partial<VenusReading> = {}): VenusReading => ({ error: 0n, liquidityUsd: 3, shortfallUsd: 0, assetsIn: 1, active: true, collateralUsd: 3.8949, borrowUsd: 0.0612, healthFactor: 1.2, ...o });
const idle = (o: Partial<IdleReading> = {}): IdleReading => ({ holdings: [{ symbol: "USDT", amount: 22.403, usd: 22.403 }], totalUsd: 22.403, bnbUsd: 454.17, ...o });
const finding = (o: Partial<Finding>): Finding => ({ kind: "in-range", severity: "fine", tokenId: "1", pair: "USDT/WBNB 0.05%", title: "t", detail: "d", category: "rebalancing", ...o }) as Finding;
const diag = (o: Partial<Diagnosis> = {}): Diagnosis => ({ input: DEMO, kind: "wallet", blockNumber: "1", positions: [], venus: venus({ active: false, assetsIn: 0 }), idle: idle({ holdings: [], totalUsd: 0 }), findings: [], needed: [], unread: [], population: null, ...o });

describe("the wallet check's input, read as typed (13 Dec)", () => {
  it("reads a wallet or a position number, and the forms people paste", () => {
    expect(inputProblem(DEMO)).toBeNull();
    expect(inputProblem(DEMO.toLowerCase())).toBeNull();
    expect(inputProblem("1857423")).toBeNull();
    expect(inputProblem("")).toBeNull();
    expect(cleanInput("  #1857423 ")).toBe("1857423");
    expect(cleanInput(`0X${DEMO.slice(2)}`)).toBe(DEMO);
    expect(cleanInput(DEMO)).toBe(DEMO);
  });

  it("says what to fix: a cut-short address, a stray character, a broken checksum, a name", () => {
    expect(inputProblem(DEMO.slice(0, 40))).toMatch(/exactly 40 characters after 0x, and this one has 38\..*cut short/);
    expect(inputProblem(`${DEMO}12`)).toMatch(/this one has 42\..*joined to something else/);
    expect(inputProblem(`${DEMO.slice(0, 41)}g`)).toMatch(/“g”/);
    // One letter's case changed: the checksum no longer holds, so the chain check would refuse it too.
    const flipped = DEMO.replace("54c06c", "54C06c");
    expect(flipped).not.toBe(DEMO);
    expect(inputProblem(flipped)).toMatch(/checksum/);
    expect(inputProblem("vitalik.eth")).toMatch(/0x address/);
    expect(inputProblem("my wallet")).toMatch(/not a wallet address or a position number/);
  });
});

describe("what a check says it found", () => {
  it("never calls a wallet that holds nothing healthy: it says what was read", () => {
    const d = diag();
    expect(verdictWords(d)).toBe("Nothing for an agent to do yet");
    expect(nothingFound(d)).toEqual({ found: "no Venus loan, no PancakeSwap V3 position and no stablecoins or BNB", complete: true });
    // A few cents of BNB is named, not hidden as nothing.
    expect(nothingFound(diag({ idle: idle({ holdings: [{ symbol: "BNB", amount: 0.0001, usd: 0.05 }], totalUsd: 0.05 }) }))!.found).toMatch(/only \$0\.05 of stablecoins and BNB/);
  });

  it("names only what it read when a read failed", () => {
    const d = diag({ venus: null, unread: ["Venus borrowing"] });
    expect(verdictWords(d)).toBe("Nothing so far, but this is only part of it");
    expect(nothingFound(d)).toEqual({ found: "no PancakeSwap V3 position and no stablecoins or BNB", complete: false });
    expect(nothingFound(diag({ kind: "position" }))).toBeNull();
  });

  it("counts what needs doing, and keeps 'nothing needs doing' for a wallet whose findings are all fine", () => {
    expect(verdictWords(diag({ findings: [finding({})] }))).toBe("Nothing needs doing");
    expect(verdictWords(diag({ findings: [finding({ kind: "out-of-range", severity: "act" })] }))).toBe("One thing needs doing");
    expect(verdictWords(diag({ findings: [finding({ severity: "act" }), finding({ severity: "watch" })] }))).toBe("2 things need doing");
  });
});

describe("the dollars a finding leads with, only where the check computed them", () => {
  it("leads a Venus loan with its collateral and debt, to the cent", () => {
    expect(moneyText(3.8949)).toBe("$3.89");
    expect(moneyText(1234.5)).toBe("$1,234.50");
    expect(moneyText(0.001)).toBe("under $0.01");
    expect(loanMoney(venus())).toEqual({ lead: "$3.89", rest: "of collateral against $0.06 of debt" });
    expect(loanMoney(venus({ borrowUsd: 0, healthFactor: null }))).toEqual({ lead: "$3.89", rest: "supplied, with no debt against it" });
  });

  it("gives an unread figure no number, and a position none at all", () => {
    expect(loanMoney(venus({ collateralUsd: undefined }))).toBeNull();
    expect(findingMoney(finding({ kind: "out-of-range", severity: "act" }), { venus: venus() })).toBeNull();
    expect(findingMoney(finding({ kind: "thin-headroom", severity: "act", pair: "Venus", category: "health-factor", tokenId: null }), { venus: venus() })).toEqual({ lead: "$3.89", rest: "of collateral against $0.06 of debt" });
  });

  it("sums up what is at stake under the verdict, from what needs doing only", () => {
    const loan = finding({ kind: "thin-headroom", severity: "act", pair: "Venus", category: "health-factor", tokenId: null });
    const cash = finding({ kind: "idle-cash", severity: "watch", pair: "Wallet", category: "yield-optimisation", tokenId: null });
    expect(atStake({ findings: [loan, cash], venus: venus(), idle: idle() })).toBe("$3.89 of collateral on a Venus loan close to liquidation and $22.40 idle in the wallet.");
    expect(atStake({ findings: [finding({ kind: "out-of-range", severity: "act" })], venus: venus(), idle: idle() })).toBeNull();
    expect(atStake({ findings: [finding({ kind: "healthy", severity: "fine", pair: "Venus", category: "health-factor", tokenId: null })], venus: venus(), idle: idle() })).toBeNull();
  });
});

describe("one Hire button per group, naming the agent and its price", () => {
  const offers = payOptions("344119", [{ kind: "escrow", price: "0.01 $U", wei: "10000000000000000" }, { kind: "x402", price: "0.05 USD1", method: "eip3009" }], 0.05);
  const card = { tokenId: "344119", name: "Mandate Range-1", hireable: true, price: "0.01 $U", priceUsd: 0.01, how: ["escrow", "x402"] as ("escrow" | "x402")[], offers };

  it("opens the agent's page on the option its price names, about the wallet checked", () => {
    expect(fixLink(card, DEMO)).toMatchObject({ href: `/agents/344119?about=${DEMO}#escrow`, words: "Hire Mandate Range-1 for $0.01 a job" });
    // A card captured before offers were served rebuilds its lead from its price.
    expect(fixLink({ ...card, offers: undefined, how: ["x402"], priceUsd: 0.05, price: "0.05 USD1" }, "7408925")).toMatchObject({ href: "/agents/344119?about=7408925#answer", words: "Hire Mandate Range-1 for $0.05 an answer" });
    expect(hireNamed("Grid-1", payOptions("344121", [{ kind: "mandate" }], null)[0]!)).toBe("Hire Grid-1 for a job");
    expect(hireNamed("Keel", null)).toBe("Hire Keel");
    expect(leadOffer({ ...card, offers: undefined, hireable: false })).toBeNull();
  });

  it("links every other agent for the job quietly, and not when there is only the one", () => {
    expect(allLink("rebalancing", 8)).toEqual({ href: "/agents?category=rebalancing", words: "See all 8 agents for this" });
    expect(allLink("rebalancing", 1)).toBeNull();
  });
});

describe("a receipt titled with what happened (13 Dec: 'Hire #57275')", () => {
  const base = { name: "Range-1", provider: "0x004c7Ae8077560c75fE5687dA39E7bE0697ddBFD", job: "rebalancing" as const, subject: "0xbFAA69233741924eD5b9d5DAA9B4Bf7B84567F0A", usd: 0.01, delivered: true };

  it("says who did what, about which wallet, for how much", () => {
    expect(hireTitle(base)).toBe("Range-1 checked the PancakeSwap positions of 0xbFAA…7F0A, for $0.01");
    expect(hireTitle({ ...base, name: "Guard-1", job: "health-factor", subject: null })).toBe("Guard-1 read a Venus account's health, for $0.01");
    expect(hireTitle({ ...base, subject: "7637521" })).toBe("Range-1 checked PancakeSwap position #7637521, for $0.01");
    expect(hireTitle({ ...base, name: "Lattice", job: "grid-trading", subject: null, usd: 0.1 })).toBe("Lattice planned a trading grid, for $0.10");
  });

  it("never says an agent did what it was only hired to do", () => {
    expect(hireTitle({ ...base, delivered: false })).toBe("Range-1 was hired to check the PancakeSwap positions of 0xbFAA…7F0A, for $0.01");
  });

  it("finds what a job was about without taking the $U contract in a signed description for a wallet", () => {
    // Job 57290's description, 13 Dec: BNB's signed JSON form; its first address is the currency.
    const signed = JSON.stringify({ chain_id: 56, currency: "0xcE24439F2D9C6a2289F741120FE202248B666666", price: "100000000000000000", task: "A WBNB/USDT grid for 1000 USDT" });
    expect(taskText(signed)).toBe("A WBNB/USDT grid for 1000 USDT");
    expect(jobSubject({ subject: null, inputs: null, description: signed, slug: "" })).toBeNull();
    const asked = JSON.stringify({ currency: "0xcE24439F2D9C6a2289F741120FE202248B666666", task: `Venus health factor for ${DEMO}` });
    expect(jobSubject({ subject: null, inputs: null, description: asked, slug: "" })).toBe(DEMO);
    // Our own record's subject first; then a buyer's input that says it is a wallet; then the task they typed.
    expect(jobSubject({ subject: "0xbFAA69233741924eD5b9d5DAA9B4Bf7B84567F0A", inputs: { wallet: DEMO }, description: asked, slug: "range-1" })).toBe("0xbFAA69233741924eD5b9d5DAA9B4Bf7B84567F0A");
    expect(jobSubject({ subject: null, inputs: { wallet: DEMO.toLowerCase() }, description: "", slug: "" })).toBe(DEMO.toLowerCase());
    expect(jobSubject({ subject: null, inputs: { task: "Venus health factor for 0x0000000000000000000000000000000000000001" }, description: "", slug: "" })).toBe("0x0000000000000000000000000000000000000001");
    // A plain description is read as the task; Range-1's names a position by number.
    expect(jobSubject({ subject: null, inputs: null, description: "via mandatemarkets.com: Mandate Range-1 for position #7637521", slug: "range-1" })).toBe("7637521");
  });

  it("names an agent it cannot name by its wallet, never 'Agent #' with nothing after it", () => {
    const t = hireTitleParts({ ...base, name: null, job: null, subject: null });
    expect(t).toEqual({ who: "An agent we could not name (0x004c…dBFD)", named: false, rest: " delivered an escrowed job, for $0.01" });
    expect(hireTitle({ ...base, name: "  ", job: null, subject: null, usd: null })).toBe("An agent we could not name (0x004c…dBFD) delivered an escrowed job");
  });
});

describe("the leash's limits, one field at a time (13 Dec)", () => {
  it("uses the bounds the server grants within", () => {
    expect(LIMIT_BOUNDS).toEqual(LIMITS);
  });

  it("names the field that is wrong, and passes good limits", () => {
    expect(limitProblem("1", "0.5", "7")).toBeNull();
    expect(limitProblem("0", "0.5", "7")?.field).toBe("budget");
    expect(limitProblem("1", "0.001", "7")?.field).toBe("daily");
    expect(limitProblem("1", "101", "7")?.field).toBe("daily");
    expect(limitProblem("1", "0.5", "31")?.field).toBe("days");
    expect(limitProblem("1", "2", "7")).toEqual({ field: "daily", words: "The daily cap cannot be more than the 1 USDT budget. Lower the cap or raise the budget." });
  });

  it("refuses a budget that is not a plain number, since it becomes an approval amount", () => {
    for (const b of ["1e3", "0x10", " 1", "1 ", ""]) expect(limitProblem(b, "0.5", "7")?.field, b).toBe("budget");
  });

  it("blocks exactly what the old single check blocked, for plain numbers", () => {
    const old = (b: string, d: string, n: string) => {
      const [x, y, z] = [Number(b), Number(d), Number(n)];
      return !(x > 0 && y >= 0.01 && y <= 100 && z >= 1 && z <= 30) || y > x;
    };
    for (const b of ["0", "0.5", "1", "200"]) for (const d of ["0", "0.01", "0.5", "1", "150"]) for (const n of ["0", "1", "7", "30", "31"]) expect(limitProblem(b, d, n) !== null, `${b} ${d} ${n}`).toBe(old(b, d, n));
  });
});

describe("the BNB a grant needs (14 Dec: 0.002 asked, the registry's fee paid twice, the grant refused)", () => {
  // The 14 Dec wallet 0x9aCc…6F09, as read from the chain.
  const fee = 1_108_957_716_538_384n;
  const day = 500_000_000_000_000n;

  it("counts the registry's fee twice on a new wallet: the passkey, then the agent's key", () => {
    const n = bnbNeed({ fee, passkeyRecorded: false, approveNeeded: true, agentDay: day });
    expect(n.keys).toBe(2);
    expect(n.grant).toBe(fee * 2n + RELAY_PER_TX * 2n);
    expect(n.grant > 2_000_000_000_000_000n).toBe(true); // the old flat 0.002 was short
    expect(n.ask).toBe(n.grant + day);
  });

  it("refuses the 14 Dec wallet's 0.00084 BNB, which the relay refused, and asks for enough", () => {
    const left = 840_020_771_496_336n;
    const n = bnbNeed({ fee, passkeyRecorded: true, approveNeeded: false, agentDay: day });
    expect(n.keys).toBe(1);
    expect(left < n.grant).toBe(true);
    expect(bnbUp(n.ask - left)).toBe("0.0009");
    expect(left + 900_000_000_000_000n >= n.ask).toBe(true);
  });

  it("asks for more, never less, when the fee could not be read", () => {
    const read = bnbNeed({ fee, passkeyRecorded: false, approveNeeded: true, agentDay: day });
    const unread = bnbNeed({ fee: null, passkeyRecorded: false, approveNeeded: true, agentDay: day });
    expect(FEE_FALLBACK > fee).toBe(true);
    expect(unread.grant > read.grant).toBe(true);
  });

  it("rounds a top-up up, never down", () => {
    expect(bnbUp(0n)).toBe("0");
    expect(bnbUp(1n)).toBe("0.0001");
    expect(bnbUp(100_000_000_000_000n)).toBe("0.0001");
    expect(bnbUp(2_917_915_433_076_768n)).toBe("0.003");
  });
});

describe("how many agents an ask puts its question to, against /agents' Try free (13 Dec: 20 and 21)", () => {
  const a = (tryFree: "house" | "sdk" | "sponsored") => ({ hireable: true, tryFree });

  it("counts both from one reading, and says why they differ", () => {
    const c = freeCounts({ rebalancing: [a("house"), a("sdk")], "yield-optimisation": [a("house"), a("sdk"), a("sponsored")], "health-factor": [], "grid-trading": [a("sdk")] });
    expect(c).toEqual({ free: 6, asked: 5, paidFor: 1, overCap: 0 });
    expect(freeLine(c, 8)).toEqual({
      claim: "5 agents answer free across the four jobs, from our calls in the last day.",
      why: "The marketplace's Try free tab counts 6: it adds one we pay to call, which an ask leaves out so that asking spends nothing.",
    });
  });

  it("counts the agents past an ask's cap of eight per job", () => {
    const many = Array.from({ length: 10 }, () => a("sdk"));
    const c = freeCounts({ rebalancing: many });
    expect(c).toEqual({ free: 10, asked: 8, paidFor: 0, overCap: 2 });
    expect(freeLine(c, 8).why).toBe("The marketplace's Try free tab counts 10: it adds 2 past the 8 an ask puts its question to in one job.");
    expect(freeLine({ free: 3, asked: 3, paidFor: 0, overCap: 0 }, 8).why).toBeNull();
  });
});
