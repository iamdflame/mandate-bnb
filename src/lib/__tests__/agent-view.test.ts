import { describe, expect, it } from "vitest";
import { hireWords, optionWords, payOptions, usdText, workView } from "../view/agent";
import { tallyWork, deliveredHere, decidedHere, type WorkHere } from "../market/work";
import type { KernelRecord } from "../view/record";
import { pctText, spanUtc } from "../view/format";

const since = "2026-09-26T06:12:00.000Z";
const kernel = (o: Partial<KernelRecord>): KernelRecord => ({ decided: 0, delivered: 0, expired: 0, rejected: 0, buyers: 0, open: 0, tests: { delivered: 0, decided: 0 }, agents: 1, since, ...o });
const here = (o: Partial<WorkHere>): WorkHere => ({
  jobs: { decided: 0, delivered: 0, refunded: 0, disputed: 0, open: 0 },
  answers: { paid: 0, delivered: 0, failed: 0 },
  buyers: 0,
  tests: { jobs: { paid: 0, delivered: 0 }, answers: { paid: 0, delivered: 0 } },
  ...o,
});

const TEAM = new Set(["0xteam"]);
const team = (w: string) => TEAM.has(w.toLowerCase());

describe("an agent's paid work bought here, tallied once (13 Dec)", () => {
  it("counts outside buyers' jobs and answers, and our own purchases only as tests", () => {
    const m = tallyWork({
      team,
      jobs: [
        { tokenId: "1", jobId: "a", client: "0xBuyer1", status: "COMPLETED" },
        { tokenId: "1", jobId: "b", client: "0xbuyer1", status: "SUBMITTED" },
        { tokenId: "1", jobId: "c", client: "0xbuyer2", status: "EXPIRED" },
        { tokenId: "1", jobId: "d", client: "0xbuyer3", status: "FUNDED" },
        { tokenId: "1", jobId: "e", client: "0xTEAM", status: "COMPLETED" },
        { tokenId: "1", jobId: "f", client: "0xteam", status: "FUNDED" },
        { tokenId: "1", jobId: "g", client: "0xbuyer4", status: "OPEN" },
      ],
      calls: [
        { tokenId: "1", payer: "0xbuyer5", paid: true, delivered: true, sponsored: false },
        { tokenId: "1", payer: "0xbuyer6", paid: true, delivered: false, sponsored: false, fault: "seller" },
        { tokenId: "1", payer: "0xbuyer7", paid: true, delivered: false, sponsored: false, fault: "ours" },
        { tokenId: "1", payer: "0xteam", paid: true, delivered: true, sponsored: false },
        { tokenId: "1", payer: "0xbuyer8", paid: true, delivered: true, sponsored: true },
        { tokenId: "1", payer: "0xbuyer9", paid: false, delivered: false, sponsored: false },
      ],
      filed: [{ tokenId: "1", jobId: "z", delivered: true }],
    });
    const w = m.get("1")!;
    expect(w.jobs).toEqual({ decided: 3, delivered: 2, refunded: 1, disputed: 0, open: 1 });
    expect(w.answers).toEqual({ paid: 3, delivered: 1, failed: 1 });
    // buyer1 twice is one buyer; the funded job's buyer is a buyer; the team, the sponsored call and the unpaid one are not.
    expect(w.buyers).toBe(6);
    expect(w.tests).toEqual({ jobs: { paid: 2, delivered: 2 }, answers: { paid: 2, delivered: 2 } });
    expect(deliveredHere(w)).toBe(3);
    expect(decidedHere(w)).toBe(6);
  });

  it("never counts a filed September hire as a buyer's job, even when escrow_jobs holds it too", () => {
    const m = tallyWork({ team, jobs: [{ tokenId: "2", jobId: "z", client: "0xteam", status: "COMPLETED" }], calls: [], filed: [{ tokenId: "2", jobId: "z", delivered: true }] });
    expect(m.get("2")!.tests.jobs).toEqual({ paid: 1, delivered: 1 });
    expect(m.get("2")!.jobs.decided).toBe(0);
  });
});

describe("its paid work, in one sentence wherever it is shown", () => {
  it("leads with BNB's kernel, which reads every marketplace from the chain, and adds the paid answers the kernel does not hold", () => {
    const v = workView({ kernel: kernel({ decided: 16, delivered: 16, buyers: 12 }), work: here({ answers: { paid: 4, delivered: 3, failed: 1 }, buyers: 3 }), deliveredIn: { seconds: 42, jobs: 9 } });
    expect(v.line).toBe("Delivered all 16 jobs for 12 outside buyers since 26 Sept, and 3 of 4 paid answers here");
    expect(v.state).toBe("proven");
    expect(v.delivered).toBe(19);
    expect(v.typical).toBe("typically in 42 s");
  });

  it("never says 'no delivery yet' beside a delivered record: there is one line", () => {
    const v = workView({ kernel: kernel({ decided: 5, delivered: 5, buyers: 2 }), work: here({}), deliveredIn: null });
    expect(v.line).toBe("Delivered all 5 jobs for 2 outside buyers since 26 Sept");
    expect(v.typical).toBeNull();
  });

  it("uses the work bought here when the kernel has no job of it", () => {
    const v = workView({ kernel: null, work: here({ answers: { paid: 2, delivered: 2, failed: 0 }, buyers: 1 }) });
    expect(v.line).toBe("Delivered all 2 paid answers here, for 1 outside buyer");
    expect(v.scope).toBe("Bought on Mandate by wallets we do not operate");
  });

  it("says an agent took a job and delivered nothing, as the card's line and as failing (Bound on /agents, 13 Dec)", () => {
    const v = workView({ kernel: kernel({ decided: 1, delivered: 0, expired: 1 }), work: here({}) });
    expect(v.line).toBe("Took 1 job since 26 Sept and delivered nothing");
    expect(v.state).toBe("failing");
    expect(v.delivered).toBe(0);
    // Its paid answers here are their own clause, so the line never reads "delivered nothing, and 2 of 3".
    const w = workView({ kernel: kernel({ decided: 1, delivered: 0, expired: 1 }), work: here({ answers: { paid: 3, delivered: 2, failed: 1 }, buyers: 2 }) });
    expect(w.line).toBe("Took 1 job since 26 Sept and delivered nothing; here it delivered 2 of 3 paid answers");
    expect(w.state).toBe("proven");
  });

  it("says a shared wallet's record is the operator's, not this agent's", () => {
    const v = workView({ kernel: kernel({ decided: 40, delivered: 38, buyers: 9, agents: 3 }), work: here({}) });
    expect(v.line).toBe("Its operator's wallet: delivered 38 of 40 jobs for 9 outside buyers since 26 Sept");
    expect(v.scope).toContain("the 3 agents paid at one wallet");
  });

  it("gives our own tests only when there is nothing else, and never as buyers", () => {
    const v = workView({ kernel: null, work: here({ tests: { jobs: { paid: 1, delivered: 1 }, answers: { paid: 2, delivered: 1 } } }) });
    expect(v.line).toBe("No outside buyer yet; it delivered 2 of our 3 paid tests");
    expect(v.state).toBe("tests");
    expect(v.buyers).toBe(0);
  });

  it("never says no outside buyer, or no work, before BNB's kernel record has been read", () => {
    const tests = here({ tests: { jobs: { paid: 2, delivered: 2 }, answers: { paid: 0, delivered: 0 } } });
    expect(workView({ kernel: null, work: tests, kernelRead: false }).state).toBe("unread");
    expect(workView({ kernel: null, work: here({}), kernelRead: false }).state).toBe("unread");
    // Work bought here stands on its own, read or not.
    expect(workView({ kernel: null, work: here({ answers: { paid: 1, delivered: 1, failed: 0 }, buyers: 1 }), kernelRead: false }).state).toBe("proven");
  });

  it("says when the records could not be read, never zero", () => {
    const v = workView({ kernel: null, work: null });
    expect(v.state).toBe("unread");
    expect(v.delivered).toBeNull();
    expect(workView({ kernel: null, work: here({}) }).line).toBe("No paid work on record yet");
  });

  it("says a buyer paid and nothing came back, plainly", () => {
    const v = workView({ kernel: null, work: here({ answers: { paid: 2, delivered: 0, failed: 2 }, buyers: 2 }) });
    expect(v.line).toBe("Delivered 0 of 2 paid answers here, for 2 outside buyers");
    expect(v.state).toBe("failing");
  });
});

describe("how you pay, in dollars, with the drawer opening on what the button names", () => {
  const rails = [
    { kind: "x402" as const, price: "0.05 USD1", method: "eip3009" as const },
    { kind: "mandate" as const },
    { kind: "escrow" as const, price: "0.01 $U", wei: "10000000000000000" },
  ];

  it("leads with the escrowed job, then the paid answer, then a job with capital", () => {
    const o = payOptions("344123", rails, 0.05);
    expect(o.map((x) => x.kind)).toEqual(["escrow", "x402", "mandate"]);
    expect(o[0]).toMatchObject({ price: "$0.01", token: "0.01 $U", per: "a job", protectedPay: true, hash: "#escrow", href: "/agents/344123#escrow" });
    expect(o[1]).toMatchObject({ price: "$0.05", token: "0.05 USD1", per: "an answer", how: "one signature, no gas", hash: "#answer" });
    expect(o[2]).toMatchObject({ kind: "mandate", href: "/hire/344123" });
  });

  it("names the price and what it buys on the button and in the line beside it", () => {
    const o = payOptions("344123", rails, 0.05);
    expect(hireWords(o[0])).toBe("Hire for $0.01 a job");
    expect(optionWords(o[1])).toBe("$0.05 an answer, one signature, no gas");
    expect(hireWords(null)).toBe("Hire this agent");
  });

  it("keeps the token when there is no dollar price, and a permit2 seller's extra approval", () => {
    const o = payOptions("9", [{ kind: "x402", price: "2 CAKE", method: "permit2" }], null);
    expect(o[0]).toMatchObject({ price: "2 CAKE", usd: null, how: "one approval and one signature" });
  });

  it("writes a price that is never $0.00", () => {
    expect(usdText(0.005)).toBe("$0.005");
    expect(usdText(0)).toBe("Free");
    expect(usdText(0.00001)).toBe("<$0.0001");
    const tiny = payOptions("9", [{ kind: "escrow", price: "1 U", wei: "1" }], null);
    expect(tiny[0].token).toBe("under 0.0001 $U");
  });
});

describe("figures written one way", () => {
  it("rounds a reply rate as the card does (it read 92.0814479638009% on /ask)", () => {
    expect(pctText(92.0814479638009)).toBe("92");
    expect(pctText(99.42)).toBe("99.4");
    expect(pctText(99.96)).toBe("100");
  });

  it("keeps an incident's end date when it ran past midnight", () => {
    expect(spanUtc("2026-12-04T23:10:00.000Z", "2026-12-05T01:40:00.000Z", )).toBe("4 Dec, 23:10 to 5 Dec, 01:40 UTC");
    expect(spanUtc("2026-12-04T10:10:00.000Z", "2026-12-04T11:40:00.000Z")).toBe("4 Dec, 10:10 to 11:40 UTC");
  });
});
