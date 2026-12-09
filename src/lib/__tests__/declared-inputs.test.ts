import { describe, expect, it } from "vitest";
import { declaredInputs } from "../x402/quote";
import { inputsFor } from "../market/inputs";

// Brain on BNB's Venus health factor monitor (#302257), as its 402 read on 9 Dec, trimmed to the fields that matter here.
const brain = {
  x402Version: 2,
  error: "payment required",
  service: "health_factor",
  name: "Venus health factor & liquidation distance",
  what: "Health factor for a Venus position on BNB Chain, computed market by market from the Comptroller.",
  needs: { address: "the account whose position to read (0x…)" },
  accepts: [{ scheme: "exact", network: "eip155:56", asset: "0x8d0D000Ee44948FC98c9B98A4FA4921476f08B0d", amount: "100000000000000000", payTo: "0x690E950214980BC329823A2DB2fD90C06Bd54dE4" }],
};

describe("what a paid call needs, wherever the seller wrote it", () => {
  it("reads a seller's needs map, each one required", () => {
    expect(declaredInputs(brain)).toEqual([{ name: "address", description: "the account whose position to read (0x…)", required: true }]);
  });

  it("turns an address into a wallet field the drawer can prefill", () => {
    const inputs = inputsFor("302257", { inputs: declaredInputs(brain) });
    expect(inputs).toHaveLength(1);
    expect(inputs[0]!.kind).toBe("wallet");
    expect(inputs[0]!.required).toBe(true);
  });

  it("asks for any one of a group the seller offers as alternatives", () => {
    // Brain on BNB's DeFi agent (#363709), 9 Dec.
    const defi = { needs: { position: "the PancakeSwap V3 position id (tokenId)", address: "or the wallet that holds exactly one position (0x…)" } };
    expect(declaredInputs(defi).map((i) => i.required)).toEqual([false, false]);
    expect(declaredInputs({ needs: { days: "optional, defaults to 7", wallet: "the wallet" } }).map((i) => i.required)).toEqual([false, true]);
  });

  it("reads x402's own schema from an offer", () => {
    const body = {
      accepts: [
        {
          scheme: "exact",
          outputSchema: { input: { type: "http", method: "GET", queryParams: { wallet: { type: "string", description: "Wallet to check", required: true }, days: { type: "number" } } } },
        },
      ],
    };
    expect(declaredInputs(body)).toEqual([
      { name: "wallet", description: "Wallet to check", required: true },
      { name: "days", required: false },
    ]);
  });

  it("keeps our own list format, and never takes a name it could not pass on", () => {
    expect(declaredInputs({ inputs: [{ name: "position", required: true }, { name: "bad name; drop" }] })).toEqual([{ name: "position", required: true }]);
    expect(declaredInputs({ needs: { "x=1&y": "no" } })).toEqual([]);
  });

  it("finds nothing in a challenge that names nothing", () => {
    expect(declaredInputs({ accepts: [{ scheme: "exact" }] })).toEqual([]);
    expect(declaredInputs(null)).toEqual([]);
    expect(declaredInputs("402")).toEqual([]);
  });
});
