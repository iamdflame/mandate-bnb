/**
 * Who owns our markets, worded from the chain's answer and never ahead of it.
 *
 * /evidence said "the owner of every contract is a single key" for months.
 * On 10 December 2026 v2 moved to a 2-of-3 Safe while v1 and v0 stayed with
 * the old key, so the page has three true answers to give, plus a fourth for
 * when the chain does not answer. These hold each one: the finding sits under
 * "What holds" only when every market is owned by a Safe taking 2 or more
 * signers, a Safe taking one signer is not a multisig, and a failed read is
 * said as one.
 */

import { describe, expect, it } from "vitest";
import type { Address } from "viem";
import type { MarketOwner, OwnerKind } from "../chain/safe";
import { ownersFinding } from "../view/owners";

const SAFE = "0x29408c0aD57d6D4C35B0ae448311F13Abc142f8A" as Address;
const KEY = "0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90" as Address;
const safe: OwnerKind = { kind: "safe", threshold: 2, signers: ["0x1" as Address, "0x2" as Address, "0x3" as Address] };
const key: OwnerKind = { kind: "key", delegated: true };

const row = (label: string, owner: Address, kind: OwnerKind): MarketOwner => ({
  label,
  status: label === "v2" ? "canonical" : "superseded",
  market: `0x${label}` as Address,
  owner,
  kind,
});

describe("ownersFinding", () => {
  it("says the read did not answer, and files it as open, when the chain was not read", () => {
    const f = ownersFinding(null);
    expect(f.tone).toBe("open");
    expect(f.title).toBe("Who owns our markets was not read on this render");
    expect(f.body).not.toMatch(/one key|a Safe that takes/);
  });

  it("holds once every market is owned by the Safe", () => {
    const f = ownersFinding([row("v2", SAFE, safe), row("v1", SAFE, safe), row("v0", SAFE, safe)]);
    expect(f.tone).toBe("hold");
    expect(f.title).toBe("Every market we deployed is owned by a Safe that takes 2 of its 3 signers");
    expect(f.body).toContain(
      "Read from the chain on this render: v2, the market new mandates open on, and the superseded v1 and v0, which still hold real mandates, are each owned by 0x2940…2f8A, a Safe that takes 2 of its 3 signers.",
    );
    expect(f.href).toBe(`https://bscscan.com/address/${SAFE}`);
  });

  it("names the markets still on one key while v2 is on the Safe (10 December 2026)", () => {
    const f = ownersFinding([row("v2", SAFE, safe), row("v1", KEY, key), row("v0", KEY, key)]);
    expect(f.tone).toBe("open");
    expect(f.title).toBe("Markets v1 and v0 are still owned by a single key");
    expect(f.body).toBe(
      "Read from the chain on this render: v2, the market new mandates open on, is owned by 0x2940…2f8A, a Safe that takes 2 of its 3 signers. " +
        "The superseded v1 and v0, which still hold real mandates, are each owned by 0x54c0…3C90, one key, an EIP-7702 account. " +
        "The owner can pause a market, set its parameters and resolve its challenges; it cannot move a principal's capital or an agent's bond. " +
        "The checked transfer that moved v2 moves them to the same Safe; it has not been sent yet.",
    );
  });

  it("says one key plainly when no market has moved", () => {
    const f = ownersFinding([row("v2", KEY, key), row("v1", KEY, key), row("v0", KEY, key)]);
    expect(f.tone).toBe("open");
    expect(f.title).toBe("Our markets are owned by a single key");
    expect(f.body.startsWith("Read from the chain on this render: v2, the market new mandates open on, and the superseded v1 and v0")).toBe(true);
  });

  it("does not count a Safe that takes one signer as a multisig", () => {
    const one: OwnerKind = { kind: "safe", threshold: 1, signers: ["0x1" as Address] };
    const f = ownersFinding([row("v2", SAFE, one), row("v1", KEY, key), row("v0", KEY, key)]);
    expect(f.tone).toBe("open");
    expect(f.title).toBe("Our markets are not owned by a multisig");
  });

  it("writes no em dash or middle dot into the page", () => {
    const all = [
      ownersFinding(null),
      ownersFinding([row("v2", SAFE, safe), row("v1", SAFE, safe), row("v0", SAFE, safe)]),
      ownersFinding([row("v2", SAFE, safe), row("v1", KEY, key), row("v0", KEY, key)]),
    ];
    for (const f of all) expect(`${f.title} ${f.body}`).not.toMatch(/[—·]/);
  });
});
