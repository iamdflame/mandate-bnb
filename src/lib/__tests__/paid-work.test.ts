/**
 * Paid agent work in BNB Chain's terms (18 Dec): each window counts only what
 * fell inside it, our own wallets and our trial pool's calls count nowhere, a
 * seller hiring itself counts nowhere, and a dollar is a dollar of delivered
 * work in a stablecoin on BNB Smart Chain.
 */

import { describe, expect, it } from "vitest";
import { paidWorkOf, type CallIn, type JobIn, type KernelJobIn } from "../view/paid-work";

const NOW = Date.UTC(2026, 11, 18, 12, 0); // Friday 18 Dec 2026, 12:00 UTC
const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const TEAM = "0x00000000000000000000000000000000000000ee";
const team = (w: string) => w.toLowerCase() === TEAM;
const A = "0xAAAA000000000000000000000000000000000001";
const B = "0xbbbb000000000000000000000000000000000002";
const C = "0xcccc000000000000000000000000000000000003";
const SELLER = "0x5e11e20000000000000000000000000000000009";
const USD1 = "0x8d0D000Ee44948FC98c9B98A4FA4921476f08B0d";
const cents = (c: number) => (BigInt(c) * 10n ** 16n).toString(); // 18 decimals

const jobs: JobIn[] = [
  { jobId: "1", client: A, status: "COMPLETED", amount: cents(5), at: ago(2) }, // today, delivered, $0.05
  { jobId: "2", client: A, status: "SUBMITTED", amount: cents(5), at: ago(24 * 9) }, // 9 days ago, an earlier week: A is back
  { jobId: "3", client: B, status: "EXPIRED", amount: cents(8), at: ago(24 * 3) }, // 3 days ago, refunded: a hire, not delivered, no dollars
  { jobId: "4", client: B, status: "OPEN", amount: cents(8), at: ago(1) }, // never funded: not a hire
  { jobId: "5", client: TEAM, status: "COMPLETED", amount: cents(5), at: ago(1) }, // ours: counted nowhere
  { jobId: "6", client: C, status: "COMPLETED", amount: cents(10), at: ago(24 * 60) }, // two months ago: only in "all"
];
const calls: CallIn[] = [
  { payer: B, paid: true, sponsored: false, delivered: true, asset: USD1, amount: cents(2), at: ago(5) }, // today, $0.02
  { payer: C, paid: true, sponsored: true, delivered: true, asset: USD1, amount: cents(2), at: ago(5) }, // our trial pool paid: nowhere
  { payer: C, paid: false, sponsored: false, delivered: false, asset: USD1, amount: cents(2), at: ago(5) }, // never paid: nowhere
  { payer: TEAM, paid: true, sponsored: false, delivered: true, asset: USD1, amount: cents(2), at: ago(5) }, // ours: nowhere
  { payer: C, paid: true, sponsored: false, delivered: true, asset: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", amount: "20000", at: ago(24 * 20) }, // a Base token: a hire, no BSC dollars
];
const kernel: KernelJobIn[] = [
  ...jobs.filter((j) => j.status !== "OPEN").map((j) => ({ jobId: j.jobId, client: j.client, provider: SELLER, amount: j.amount, status: j.status, at: j.at })),
  { jobId: "90", client: "0xdddd000000000000000000000000000000000004", provider: SELLER, amount: cents(3), status: "COMPLETED", at: ago(10) }, // another marketplace's buyer, today
  { jobId: "91", client: SELLER, provider: SELLER, amount: cents(3), status: "COMPLETED", at: ago(10) }, // a seller hiring itself: nowhere
  { jobId: "92", client: "0xdddd000000000000000000000000000000000004", provider: SELLER, amount: cents(3), status: "FUNDED", at: ago(30) }, // paid in, not delivered yet
];

const w = paidWorkOf({ jobs, calls, kernel, now: NOW, team });

describe("paid work through MANDATE", () => {
  it("counts in each window only what fell inside it", () => {
    expect(w.ours.day).toMatchObject({ wallets: 2, hires: 2, jobs: 1, calls: 1, delivered: 2, usd: 0.07 });
    expect(w.ours.week).toMatchObject({ wallets: 2, hires: 3, jobs: 2, calls: 1, delivered: 2, usd: 0.07 });
    expect(w.ours.month).toMatchObject({ wallets: 3, hires: 5, jobs: 3, calls: 2, delivered: 4, usd: 0.12 });
    expect(w.ours.all).toMatchObject({ wallets: 3, hires: 6, jobs: 4, calls: 2, delivered: 5, usd: 0.22 });
  });

  it("leaves out our wallets, our trial pool's calls, unpaid calls and jobs never funded", () => {
    // Six counted rows in all: jobs 1, 2, 3, 6 and calls by B and C (Base token); nothing of TEAM's, no sponsored or unpaid call, no OPEN job.
    expect(w.ours.all.hires).toBe(6);
  });

  it("says which paying wallets paid in two or more separate weeks", () => {
    // A paid this week and nine days ago, C sixty and twenty days ago; B paid twice, both this week.
    expect(w.ours.all.back).toBe(2);
    expect(w.ours.day.back).toBe(1); // of today's payers (A, B), only A
  });

  it("dates the record from its first counted payment", () => {
    expect(w.since.ours).toBe(ago(24 * 60));
  });
});

describe("paid work on every marketplace using the escrow", () => {
  it("counts every outside buyer's funded job, a seller's own and ours left out", () => {
    // Today: job 1 (A, through us) and job 90 (another marketplace). Job 5 is ours, 91 a seller hiring itself, 4 was never funded.
    expect(w.chain.day).toEqual({ jobs: 2, buyers: 2, delivered: 2, usd: 0.08, ours: 1 });
    expect(w.chain.all).toEqual({ jobs: 6, buyers: 4, delivered: 4, usd: 0.23, ours: 4 });
  });

  it("agrees with MANDATE's own escrow figures for the jobs opened here", () => {
    for (const k of ["day", "week", "month", "all"] as const) expect(w.chain[k].ours).toBe(w.ours[k].jobs);
  });

  it("reads an empty record as zeros, with no date", () => {
    const e = paidWorkOf({ jobs: [], calls: [], kernel: [], now: NOW, team });
    expect(e.ours.all).toEqual({ wallets: 0, back: 0, hires: 0, jobs: 0, calls: 0, delivered: 0, usd: 0 });
    expect(e.since).toEqual({ ours: null, chain: null });
  });
});
