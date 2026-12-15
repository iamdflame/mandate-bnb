import { describe, expect, it } from "vitest";
import { escrowOf, heldUsd, itemOf, type JobIn } from "@/lib/view/escrow";

const U = "0xcE24439F2D9C6a2289F741120FE202248B666666";
const hire = { jobId: "57303", agentId: "344123", agentName: "Mandate Guard-1", asset: U, amount: "10000000000000000", at: "2026-12-15T05:00:00.000Z", tx: "0xabc" };
const now = Date.parse("2026-12-15T06:00:00.000Z");
const s = (iso: string) => Math.floor(Date.parse(iso) / 1000);
const WEEK = 604_800;
const job = (o: Partial<JobIn>): JobIn => ({ status: "FUNDED", budget: "10000000000000000", expiredAt: s("2026-12-22T05:30:00.000Z"), submittedAt: null, releaseAt: null, deliverBy: s("2026-12-22T05:30:00.000Z") - WEEK, disputed: false, rejectVotes: 0, quorum: 3, voters: 5, ...o });

describe("where an escrowed job's money is", () => {
  it("a delivered job pays out on its date and can be disputed until then, with what a dispute does", () => {
    const e = itemOf(hire, job({ status: "SUBMITTED", submittedAt: s("2026-12-15T05:02:00.000Z"), releaseAt: s("2026-12-15T05:02:00.000Z") + WEEK }), now);
    expect(e).toMatchObject({ state: "delivered", held: true, canDispute: true, canRefund: false, word: "pays out 22 Dec" });
    expect(e.text).toBe("Guard-1 delivered. $0.01 is paid to it on 22 Dec, 05:02 UTC. Until then you can dispute it: that asks 3 of the escrow's 5 reviewers to look, and they decide.");
    // Never the old promise that disputing stops the payment.
    expect(e.text).not.toMatch(/unless you dispute/);
  });

  it("a disputed job says the reviewers decide, and the tally so far", () => {
    const e = itemOf(hire, job({ status: "SUBMITTED", submittedAt: s("2026-12-15T05:02:00.000Z"), releaseAt: s("2026-12-15T05:02:00.000Z") + WEEK, disputed: true, rejectVotes: 1 }), now);
    expect(e).toMatchObject({ state: "disputed", held: true, canDispute: false });
    expect(e.text).toMatch(/If 3 of the escrow's 5 reviewers reject the work before 22 Dec, 05:02 UTC, \$0\.01 comes back to you; if not, it is paid to Guard-1\. 1 of the 3 needed has rejected it so far\./);
  });

  it("a delivered job past its window is paying out, and can no longer be disputed", () => {
    const e = itemOf(hire, job({ status: "SUBMITTED", submittedAt: s("2026-12-01T05:00:00.000Z"), releaseAt: s("2026-12-08T05:00:00.000Z") }), now);
    expect(e).toMatchObject({ state: "releasing", held: true, canDispute: false });
  });

  it("an undelivered job names both clocks: the delivery cut-off and when the money can be taken back", () => {
    const e = itemOf(hire, job({}), Date.parse("2026-12-15T05:10:00.000Z"));
    expect(e.state).toBe("working");
    expect(e.text).toBe("$0.01 is in the escrow while Guard-1 works. If it has not delivered by 15 Dec, 05:30 UTC, it can no longer be paid, and you take the money back from 22 Dec, 05:30 UTC.");
  });

  it("past the cut-off it can no longer be paid, but the money comes back only at expiry", () => {
    const e = itemOf(hire, job({}), Date.parse("2026-12-16T00:00:00.000Z"));
    expect(e).toMatchObject({ state: "late", held: true, canRefund: false });
    expect(e.text).toMatch(/stays in the escrow until 22 Dec, 05:30 UTC, then you take it back/);
  });

  it("past expiry, undelivered: yours to take back", () => {
    const e = itemOf(hire, job({}), Date.parse("2026-12-23T00:00:00.000Z"));
    expect(e).toMatchObject({ state: "refundable", held: true, canRefund: true });
  });

  it("settled jobs are not held", () => {
    expect(itemOf(hire, job({ status: "COMPLETED" }), now)).toMatchObject({ state: "paid", held: false });
    expect(itemOf(hire, job({ status: "REJECTED" }), now)).toMatchObject({ state: "rejected", held: false });
    expect(itemOf(hire, job({ status: "EXPIRED" }), now)).toMatchObject({ state: "refunded", held: false });
  });

  it("a job the kernel did not answer for is not read, never guessed, and leaves the total unsaid", () => {
    const items = escrowOf([hire, { ...hire, jobId: "57309" }], { "57303": job({}), "57309": null }, now);
    expect(items[1]).toMatchObject({ state: "unread", held: false });
    expect(heldUsd(items)).toBeNull();
  });

  it("adds up what is held, in dollars", () => {
    const items = escrowOf([hire, { ...hire, jobId: "57309" }, { ...hire, jobId: "57310" }], { "57303": job({}), "57309": job({ status: "SUBMITTED", submittedAt: s("2026-12-15T05:02:00.000Z"), releaseAt: s("2026-12-22T05:02:00.000Z") }), "57310": job({ status: "COMPLETED" }) }, now);
    expect(heldUsd(items)).toBeCloseTo(0.02, 10);
  });
});
