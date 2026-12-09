import { describe, expect, it } from "vitest";
import { askFor, dollars, labelOf } from "../market/fields";

describe("what an agent needs, in words", () => {
  it("names a field the way a person reads it", () => {
    expect(labelOf({ name: "capitalUsd", kind: "text" })).toBe("Capital (USD)");
    expect(labelOf({ name: "bandPct", kind: "text" })).toBe("Band (%)");
    expect(labelOf({ name: "currentApyPct", kind: "text" })).toBe("Current APY (%)");
    expect(labelOf({ name: "amount_usd", kind: "text" })).toBe("Amount (USD)");
    expect(labelOf({ name: "levels", kind: "text" })).toBe("Levels");
    expect(labelOf({ name: "address", kind: "wallet" })).toBe("Wallet address");
    expect(labelOf({ name: "position", kind: "position" })).toBe("Position number");
  });

  it("keeps a name that is only a unit", () => {
    expect(labelOf({ name: "usd", kind: "text" })).toBe("USD");
    expect(labelOf({ name: "pct", kind: "text" })).toBe("Pct");
  });

  it("asks the question the fields answer", () => {
    expect(askFor([{ kind: "wallet", required: true }])).toBe("Which wallet should it look at?");
    expect(askFor([{ kind: "wallet", required: false }, { kind: "position", required: false }])).toBe("Which wallet or position should it look at?");
    expect(askFor([{ kind: "text", required: true }, { kind: "wallet", required: false }])).toBe("What should it work on?");
  });

  it("prices in dollars without rounding a small charge to nothing", () => {
    expect(dollars(0.1)).toBe("$0.10");
    expect(dollars(0.005)).toBe("$0.005");
    expect(dollars(0)).toBe("Free");
  });
});
