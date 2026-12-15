import { describe, expect, it } from "vitest";
import { callStopped, CANCELLED, escrowStopped, NOTHING_SENT, plain, secondsText, usualText } from "@/lib/hire/words";
import { readingOf } from "@/lib/hire/escrow-watch";
import { escrowSteps } from "@/lib/hire/escrow";
import * as asks from "@/lib/hire/asks";
import { leadOf } from "@/components/k/AnswerView";
import { usualMsByAgent, type PaidCallRecord } from "@/lib/market/paid-calls";
import { callAnswers } from "@/lib/market/answers";

const refusal = Object.assign(new Error("User rejected the request."), { code: 4001 });

describe("where the money is when a paid call stops (lib/hire/words)", () => {
  it("calls a refusal in the wallet a cancel, with nothing sent, at the approval and at the signature", () => {
    expect(callStopped(refusal, "sign")).toEqual({ why: CANCELLED, money: NOTHING_SENT, cancelled: true });
    expect(callStopped(refusal, "approve")).toEqual({ why: CANCELLED, money: NOTHING_SENT, cancelled: true });
  });

  it("says only the approval's gas was spent when the approval was sent and then failed", () => {
    expect(callStopped(new Error("The approval reverted."), "approve", true).money).toBe("The approval did not go through; only its gas was spent.");
    expect(callStopped(new Error("The approval reverted."), "approve", false).money).toBe(NOTHING_SENT);
  });

  it("says nothing was charged only when the seller refused the signed payment", () => {
    expect(callStopped(new Error("This wallet does not hold enough to cover the call, so the seller refused it."), "settle").money).toBe("The seller refused the payment, so nothing was charged.");
    expect(callStopped(new Error("The connection dropped."), "settle").money).toMatch(/could not tell whether it settled/);
  });

  it("never reports a cancel after the signature, since the payment had already left the wallet's hands", () => {
    expect(callStopped(refusal, "settle").cancelled).toBe(false);
  });
});

describe("where the money is when an escrowed job stops", () => {
  it("is nothing sent, and a cancel, when the wallet refused the first step", () => {
    expect(escrowStopped(refusal, { done: 0, jobId: null, batchSent: false })).toEqual({ why: CANCELLED, money: NOTHING_SENT, cancelled: true });
  });

  it("names the open job and the gas spent when some steps went through", () => {
    const s = escrowStopped(refusal, { done: 2, jobId: "57298", batchSent: false });
    expect(s.money).toBe("Job #57298 is open but not funded. Your $U has not left your wallet; only the gas for 2 steps was spent. Trying again carries on from here.");
    expect(escrowStopped(new Error("x"), { done: 1, jobId: "5", batchSent: false }).money).toContain("one step");
  });

  it("does not claim nothing left the wallet after a batch whose result was not read", () => {
    const s = escrowStopped(new Error("timed out"), { done: 0, jobId: null, batchSent: true });
    expect(s.money).not.toMatch(/nothing/i);
    expect(s.money).toMatch(/before hiring again/);
  });
});

describe("plain words", () => {
  it("cuts a provider's dump to its first sentence", () => {
    expect(plain(new Error("execution reverted: BadState\nRequest Arguments: from 0x…"))).toBe("execution reverted: BadState.");
    expect(plain(new Error("insufficient funds for gas * price + value"))).toBe("Not enough BNB to cover the gas.");
  });

  it("says durations as a person would", () => {
    expect(secondsText(4_200)).toBe("4.2 s");
    expect(secondsText(38_000)).toBe("38 s");
    expect(secondsText(120_000)).toBe("2 min");
    expect(usualText(2_977)).toBe("usually about 3.0 s");
    expect(usualText(null)).toBeNull();
  });
});

describe("an escrowed job read back from the kernel (lib/hire/escrow-watch)", () => {
  const base = { agentName: "Guard-1", price: { main: "$0.01", token: "0.01 $U" }, status: "working" as const, steps: escrowSteps("Guard-1", "$0.01", false, 259_200) };
  const now = 1_765_700_000_000;

  it("keeps waiting while the job is funded and in time", () => {
    const r = readingOf(base, { status: "FUNDED", expiredAt: now / 1000 + 600 }, { outside: false, disputeSec: 259_200, tries: 1, now });
    expect(r.stop).toBe(false);
    expect(r.status).toBeUndefined();
  });

  it("says the money is the person's to take back once the job is overdue, and offers no retry", () => {
    const r = readingOf(base, { status: "FUNDED", expiredAt: now / 1000 - 1 }, { outside: false, disputeSec: 259_200, tries: 9, now });
    expect(r).toMatchObject({ status: "failed", retryable: false, stop: true });
    expect(r.money).toBe("Your $0.01 is still in escrow, and yours to take back now.");
  });

  it("hands over our agent's answer as soon as it is delivered, with the payout date on its step", () => {
    const submittedAt = now / 1000 - 30;
    const r = readingOf(base, { status: "SUBMITTED", submittedAt, answer: { summary: "No Venus position on this wallet." }, record: { submitTx: "0xabc" } }, { outside: false, disputeSec: 259_200, tries: 3, now });
    expect(r).toMatchObject({ status: "answered", stop: true, answer: { summary: "No Venus position on this wallet." } });
    const payout = r.steps!.find((s) => s.key === "payout")!;
    // A dispute does not stop the payout by itself (the policy's voters decide; tried on a fork, 15 Dec), so the step no longer says "unless you dispute".
    expect(payout.label).toMatch(/^Paid out to Guard-1 on .+ UTC$/);
    expect(payout.note).toMatch(/reviewers decide/);
    expect(r.steps!.find((s) => s.key === "answer")).toMatchObject({ state: "done", tx: "0xabc" });
  });

  it("waits for an outside seller's answer to be verified before calling it answered", () => {
    const r = readingOf(base, { status: "SUBMITTED", submittedAt: now / 1000, answer: "hi", sellerVerified: null }, { outside: true, disputeSec: 259_200, tries: 2, now });
    expect(r.stop).toBe(false);
    expect(r.steps!.find((s) => s.key === "answer")!.state).toBe("now");
  });

  it("says the money came back when the job expired or was rejected", () => {
    const r = readingOf(base, { status: "EXPIRED" }, { outside: false, disputeSec: 259_200, tries: 0, now });
    expect(r).toMatchObject({ status: "failed", money: "Your $0.01 came back to your wallet.", stop: true });
  });
});

describe("the escrow steps a person watches", () => {
  it("shows four steps and folds the five contract calls under them", () => {
    const s = escrowSteps("Yield-1", "$0.01", false, 259_200);
    expect(s.filter((x) => !x.minor).map((x) => x.label)).toEqual(["Put $0.01 in escrow", "Yield-1 is working", "Answer delivered", "Paid out to Yield-1, 3 days after it delivers"]);
    expect(s.filter((x) => x.minor).map((x) => x.key)).toEqual(["s0", "s1", "s2", "s3", "s4"]);
    expect(escrowSteps("Yield-1", "$0.01", true, null).some((x) => x.key === "swap")).toBe(true);
  });
});

describe("the ask store (lib/hire/asks)", () => {
  const fresh = () =>
    asks.start({ rail: "call", agentId: `t${Math.random()}`, agentName: "Range-1", category: null, asked: "Wallet address 0xf910…4121", inputs: {}, price: { main: "$0.01", token: "0.01 USDT" }, usualMs: 3000, payer: "0xabc", steps: [{ key: "sign", label: "Sign", state: "todo" }], money: "Nothing has left your wallet yet." });

  it("starts paying and on screen", () => {
    const a = fresh();
    expect(a).toMatchObject({ status: "paying", inView: true, seen: false, endedAt: null });
    expect(asks.latestFor(a.agentId)?.id).toBe(a.id);
  });

  it("counts an answer that lands on screen as read, so no toast asks for it", () => {
    const a = fresh();
    asks.patch(a.id, { status: "answered", answer: { ok: true } });
    expect(asks.get(a.id)).toMatchObject({ seen: true });
    expect(asks.get(a.id)!.endedAt).not.toBeNull();
  });

  it("keeps an answer that lands off screen unread until it is opened", () => {
    const a = fresh();
    asks.inView(a.id, false);
    asks.patch(a.id, { status: "answered" });
    expect(asks.get(a.id)!.seen).toBe(false);
    asks.inView(a.id, true);
    expect(asks.get(a.id)!.seen).toBe(true);
  });

  it("times a step from when it starts, and a retry is not ended", () => {
    const a = fresh();
    asks.step(a.id, "sign", "now");
    expect(asks.get(a.id)!.steps[0]!.since).toBeTypeOf("number");
    asks.patch(a.id, { status: "failed" });
    asks.patch(a.id, { status: "paying" });
    expect(asks.get(a.id)!.endedAt).toBeNull();
  });
});

describe("an answer's own words lead (components/k/AnswerView leadOf)", () => {
  it("finds the summary sentence, ahead of the figures", () => {
    expect(leadOf({ healthFactor: 1.4, summary: "Your Venus loan is safe: health 1.40." })).toEqual({ key: "summary", text: "Your Venus loan is safe: health 1.40." });
  });

  it("never leads with a hash or a scrap", () => {
    expect(leadOf({ answer: "0x" + "ab".repeat(32) })).toBeNull();
    expect(leadOf({ message: "ok" })).toBeNull();
    expect(leadOf(["Your loan is safe."])).toBeNull();
  });
});

const rec = (over: Partial<PaidCallRecord>): PaidCallRecord => ({
  id: "c1",
  tokenId: "344123",
  name: "Guard-1",
  category: "health-factor",
  rail: "x402",
  url: "https://example.com",
  payer: "0xabc",
  payTo: null,
  asset: "0x55d398326f99059ff775485246999027b3197955",
  amount: "10000000000000000",
  method: null,
  paid: true,
  delivered: true,
  refused: null,
  tx: "0xt",
  block: null,
  approveTx: null,
  sponsored: false,
  subject: "0xf910fc2fd395128a894e9754be56479f05b54121",
  evidence: null,
  transcriptSha256: "x",
  deliverable: { summary: "Safe." },
  at: "2026-12-14T10:00:00.000Z",
  ms: 1000,
  ...over,
});

describe("how long an agent usually takes (lib/market/paid-calls usualMsByAgent)", () => {
  it("is the median of the calls that delivered, for agents with at least three", () => {
    const calls = [rec({ ms: 1000 }), rec({ ms: 3000 }), rec({ ms: 2000 }), rec({ ms: 9000, delivered: false }), rec({ tokenId: "1", ms: 500 }), rec({ tokenId: "1", ms: 700 })];
    expect(usualMsByAgent(calls)).toEqual({ "344123": 2000 });
    expect(usualMsByAgent([rec({ ms: 1000 }), rec({ ms: 2000 }), rec({ ms: 3000 }), rec({ ms: 4000 })])).toEqual({ "344123": 2500 });
  });
});

describe("the answers a wallet paid for (lib/market/answers callAnswers)", () => {
  it("lists the paid calls that answered, with the agent's answer, cost and time", () => {
    const out = callAnswers([rec({}), rec({ id: "c2", delivered: false }), rec({ id: "c3", sponsored: true })]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: "call", id: "c1", agentName: "Guard-1", tx: "0xt", ms: 1000, answer: { summary: "Safe." }, status: "answered" });
  });
});
