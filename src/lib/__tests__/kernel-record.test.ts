import { describe, expect, it } from "vitest";
import { recordDetail, recordLine, type KernelRecord } from "../view/record";
import { aggregate, type KernelRow } from "../escrow/kernel-record";

const since = "2026-09-25T06:12:00.000Z";
const rec = (o: Partial<KernelRecord>): KernelRecord => ({ decided: 0, delivered: 0, expired: 0, rejected: 0, buyers: 0, open: 0, tests: { delivered: 0, decided: 0 }, agents: 1, since, ...o });

describe("a seller's record on BNB's escrow, in words (read 9 Dec)", () => {
  it("says how many jobs it delivered for outside buyers, and since when the record counts", () => {
    // Plinth keeper: 12 delivered and 5 let expire, for 5 buyers, on every marketplace.
    expect(recordLine(rec({ decided: 17, delivered: 12, expired: 5, buyers: 5 }))).toBe("Delivered 12 of 17 jobs for 5 outside buyers since 25 Sept");
    expect(recordLine(rec({ decided: 57, delivered: 57, buyers: 6 }))).toBe("Delivered all 57 jobs for 6 outside buyers since 25 Sept");
    expect(recordLine(rec({ decided: 1, delivered: 1, buyers: 1 }))).toBe("Delivered its 1 job for 1 outside buyer since 25 Sept");
  });

  it("with no outside buyer, says so, and gives our own paid tests apart", () => {
    expect(recordLine(rec({ tests: { delivered: 2, decided: 2 } }))).toBe("No outside buyer yet; it delivered 2 of our 2 paid tests since 25 Sept");
    expect(recordLine(rec({}))).toBe("No paid job on record since 25 Sept");
  });

  it("says a job taken and nothing delivered plainly, never 'Delivered 0 of 1 jobs for 0 outside buyers' (Bound, 13 Dec)", () => {
    expect(recordLine(rec({ decided: 1, delivered: 0, expired: 1, buyers: 0 }))).toBe("Took 1 job since 25 Sept and delivered nothing");
    expect(recordLine(rec({ decided: 3, delivered: 0, expired: 3, buyers: 0 }))).toBe("Took 3 jobs since 25 Sept and delivered none of them");
    // A rejected job may have had a submission, so it is named, not called nothing.
    expect(recordLine(rec({ decided: 3, delivered: 0, expired: 2, rejected: 1, buyers: 0 }))).toBe("Took 3 jobs since 25 Sept: 2 let expire, 1 rejected");
    expect(recordLine(rec({ decided: 1, delivered: 0, expired: 1, since: null }))).toBe("Took 1 job and delivered nothing");
    for (const r of [rec({ decided: 1, expired: 1 }), rec({ decided: 2, rejected: 2 })]) expect(recordLine(r)).not.toMatch(/Delivered 0|0 outside buyers/);
  });

  it("never claims a window it does not know", () => {
    expect(recordLine(rec({ decided: 3, delivered: 3, buyers: 2, since: null }))).toBe("Delivered all 3 jobs for 2 outside buyers");
  });

  it("spells out what counts, where from, and that expired money went back", () => {
    const d = recordDetail(rec({ decided: 17, delivered: 12, expired: 5, buyers: 5, tests: { delivered: 1, decided: 1 } }));
    expect(d).toContain("jobs from every marketplace since 25 Sept, for buyers that are neither the seller nor MANDATE");
    expect(d).toContain("12 delivered, 5 let expire, its buyers' money returned");
    expect(d).toContain("delivered for 5 buyers");
    expect(d).toContain("our own paid tests: 1 of 1 delivered");
    expect(d).not.toContain("shared");
    expect(recordDetail(rec({ decided: 34, delivered: 31, expired: 3, buyers: 9, agents: 4 }))).toContain("shared by 4 agents of one operator");
  });
});

describe("whose record a kernel job counts toward", () => {
  const OURS = "0xaaaa000000000000000000000000000000000001";
  const SELLER = "0xbbbb000000000000000000000000000000000002";
  const TEAM = "0xcccc000000000000000000000000000000000003";
  const BUYER = "0xdddd000000000000000000000000000000000004";
  const BUYER2 = "0xeeee000000000000000000000000000000000005";
  const now = 2_000_000_000;
  const row = (provider: string, client: string, status: string, expires_at: number | null = now + 100): KernelRow => ({ provider, client, status, expires_at });
  const run = (rows: KernelRow[]) => aggregate(rows, { now, ours: new Set([OURS]), team: (w) => w === TEAM, since });

  it("counts delivered, expired and rejected jobs, and distinct outside buyers it delivered to", () => {
    const r = run([row(SELLER, BUYER, "COMPLETED"), row(SELLER, BUYER, "SUBMITTED"), row(SELLER, BUYER2, "EXPIRED"), row(SELLER, BUYER2, "REJECTED"), row(SELLER, BUYER2, "FUNDED")]).get(SELLER)!;
    expect(r).toMatchObject({ delivered: 2, expired: 1, rejected: 1, open: 1, decided: 4, buyers: 1 });
  });

  it("counts a funded job past its expiry as expired, before anyone claims the refund", () => {
    expect(run([row(SELLER, BUYER, "FUNDED", now - 1)]).get(SELLER)).toMatchObject({ expired: 1, open: 0, decided: 1 });
  });

  it("leaves out a wallet hiring itself, and our wallets hiring our own agents", () => {
    expect(run([row(SELLER, SELLER, "COMPLETED")]).get(SELLER)).toBeUndefined();
    expect(run([row(OURS, TEAM, "COMPLETED")]).get(OURS)).toBeUndefined();
    expect(run([row(OURS, BUYER, "COMPLETED")]).get(OURS)).toMatchObject({ delivered: 1, buyers: 1 });
  });

  it("keeps our trial pool's paid tests of other sellers apart: proof it delivers, not demand", () => {
    const r = run([row(SELLER, TEAM, "EXPIRED"), row(SELLER, TEAM, "COMPLETED"), row(SELLER, BUYER, "COMPLETED")]).get(SELLER)!;
    expect(r).toMatchObject({ delivered: 1, decided: 1, buyers: 1, tests: { delivered: 1, decided: 2 } });
  });
});
