import { describe, expect, it } from "vitest";
import { positionFinding, venusFinding } from "../diagnose";
import { priceAtTick, rangeInPrices, showPrice, type PositionReading, type VenusReading } from "../diagnose/positions";
import { loanMoney } from "../view/check";

// The demo account's position #7408925 as the chain read it on 9 Dec: USDT/WBNB, both 18 decimals.
const pos = (over: Partial<PositionReading> = {}): PositionReading => ({
  tokenId: "7408925",
  owner: null,
  token0: "0x55d398326f99059fF775485246999027B3197955",
  token1: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c",
  symbol0: "USDT",
  symbol1: "WBNB",
  fee: 500,
  tickLower: -64180,
  tickUpper: -63980,
  liquidity: 10n,
  tick: -60985,
  pool: "0x36696169C63e42cd08ce11f5deeBbCeBae652050",
  inRange: false,
  ticksOut: 2996,
  closed: false,
  decimals0: 18,
  decimals1: 18,
  ...over,
});

const venus = (over: Partial<VenusReading>): VenusReading => ({ error: 0n, liquidityUsd: 3, shortfallUsd: 0, assetsIn: 1, active: true, collateralUsd: 3.88, borrowUsd: 0.06, healthFactor: 51.2, ...over });

describe("a position in prices, not ticks", () => {
  it("quotes WBNB in USDT when USDT is token0", () => {
    const r = rangeInPrices(pos())!;
    expect(r.base).toBe("WBNB");
    expect(r.quote).toBe("USDT");
    expect(r.now).toBeCloseTo(445.05, 0);
    expect(r.low).toBeCloseTo(600.45, 0);
    expect(r.high).toBeCloseTo(612.58, 0);
    expect(r.side).toBe("below");
    expect(r.outBy).toBeCloseTo(0.259, 2);
  });

  it("keeps the order when token1 is the stablecoin", () => {
    const r = rangeInPrices(pos({ symbol0: "WBNB", symbol1: "USDT", tick: 60985, tickLower: 63980, tickUpper: 64180, ticksOut: 2995 }))!;
    expect(r.base).toBe("WBNB");
    expect(r.quote).toBe("USDT");
    expect(r.now).toBeCloseTo(445.05, 0);
    expect(r.side).toBe("below");
  });

  it("agrees with the in-range verdict at the edge, which is half-open", () => {
    expect(rangeInPrices(pos({ tick: -64180, inRange: true, ticksOut: 0 }))!.side).toBeNull();
    expect(rangeInPrices(pos({ tick: -63980, inRange: false, ticksOut: 1 }))!.side).toBe("below");
  });

  it("does not guess a price it cannot read", () => {
    expect(rangeInPrices(pos({ decimals1: null }))).toBeNull();
    expect(rangeInPrices(pos({ tick: null, inRange: null }))).toBeNull();
    expect(positionFinding(pos({ decimals0: null })).detail).toMatch(/ticks outside your range/);
  });

  it("adjusts for decimals", () => {
    expect(priceAtTick(0, 18, 6)).toBeCloseTo(1e12, -6);
    expect(showPrice(1284.4)).toBe("1,284");
    expect(showPrice(612.4)).toBe("612.40");
    expect(showPrice(0.0041274)).toBe("0.004127");
  });

  it("says where the price is in the finding", () => {
    expect(positionFinding(pos()).detail).toMatch(/^WBNB is at 445\.\d\d USDT, 25\.9% below your range of 600\.\d\d to 612\.\d\d USDT/);
  });
});

describe("a Venus loan by its health factor", () => {
  it("calls a loan at 51 healthy, whatever its size (the 9 Dec false alarm)", () => {
    const f = venusFinding(venus({}))!;
    expect(f.severity).toBe("fine");
    expect(f.kind).toBe("healthy");
  });

  it("warns below 1.5 and says how far collateral may fall", () => {
    const f = venusFinding(venus({ healthFactor: 1.25, liquidityUsd: 50_000 }))!;
    expect(f.severity).toBe("watch");
    expect(f.detail).toMatch(/fell about 20%/);
  });

  it("says act below 1.05, and liquidatable below 1 or with a shortfall", () => {
    expect(venusFinding(venus({ healthFactor: 1.04 }))!.severity).toBe("act");
    expect(venusFinding(venus({ healthFactor: 0.98 }))!.kind).toBe("liquidatable");
    expect(venusFinding(venus({ healthFactor: 1.2, shortfallUsd: 4 }))!.kind).toBe("liquidatable");
  });

  it("does not call an unread health factor fine", () => {
    const f = venusFinding(venus({ healthFactor: undefined }))!;
    expect(f.kind).toBe("venus-partial");
    expect(f.severity).toBe("watch");
  });

  it("knows a loan with no debt cannot be liquidated", () => {
    const f = venusFinding(venus({ healthFactor: null, borrowUsd: 0 }))!;
    expect(f.severity).toBe("fine");
    expect(f.title).toMatch(/no debt/);
  });

  it("says nothing about an account with no Venus position", () => {
    expect(venusFinding(venus({ active: false }))).toBeNull();
  });
});

describe("Venus supply that is not collateral (Yield-1's, 14 Dec)", () => {
  // The founder's agent wallet as read live on 14 Dec: 0.999 USDT supplied, no market entered.
  const supplyOnly = venus({ assetsIn: 0, collateralUsd: 0, borrowUsd: 0, healthFactor: null, liquidityUsd: 0, suppliedUsd: 0.999193, supplies: [{ vToken: "0xfD5840Cd36d94D7229439859C0112a4185BC0255", symbol: "USDT", suppliedUsd: 0.999193 }] });

  it("says it is supplied and earning, with no loan, never 'no debt' on $0 of collateral", () => {
    const f = venusFinding(supplyOnly)!;
    expect(f.severity).toBe("fine");
    expect(f.title).toBe("Supplied to Venus, with no loan");
    expect(f.detail).toMatch(/^\$1\.00 of USDT is supplied to Venus/);
  });

  it("leads with the supply, not $0.00", () => {
    expect(loanMoney(supplyOnly)).toEqual({ lead: "$1.00", rest: "supplied, with no debt against it" });
  });
});
