import { describe, expect, it } from "vitest";
import { foldLines } from "@/components/scenes/Narration";
import { maskMoney } from "@/components/app/HideValues";
import { foldChecks, type ActivityRow } from "@/lib/view/yours";

const run = (id: number, reason: string, outcome = "nothing") => ({ id, at: new Date(Date.UTC(2026, 11, 13, 10, 0) - id * 900_000).toISOString(), outcome, reason });

describe("foldLines: turns in a row that said the same thing are one line", () => {
  it("folds twelve identical checks into one line, word for word", () => {
    const runs = Array.from({ length: 12 }, (_, i) => run(i, "Health factor 51.19 is above its 3.00 trigger, so there is nothing to do."));
    expect(foldLines(runs)).toEqual([{ start: 0, count: 12, same: true }]);
  });

  it("folds turns that differ only in a reading, and says they were not word for word", () => {
    const runs = [run(0, "Position #7546488 is out of range (tick -61159 is above [-66760, -66550))"), run(1, "Position #7546488 is out of range (tick -61172 is above [-66760, -66550))")];
    expect(foldLines(runs)).toEqual([{ start: 0, count: 2, same: false }]);
  });

  it("keeps an action apart from the checks around it", () => {
    const runs = [run(0, "Nothing to do."), run(1, "Repaid 0.05 USDT.", "acted"), run(2, "Nothing to do."), run(3, "Nothing to do.")];
    expect(foldLines(runs)).toEqual([
      { start: 0, count: 1, same: true },
      { start: 1, count: 1, same: true },
      { start: 2, count: 2, same: true },
    ]);
  });
});

const row = (agentRef: string, i: number, tone: ActivityRow["tone"] = "checked"): ActivityRow => ({
  id: `${agentRef}.${i}`,
  at: new Date(Date.UTC(2026, 11, 13) - i * 60_000).toISOString(),
  kind: "run",
  agentRef,
  agentName: agentRef,
  tokenId: null,
  job: null,
  tone,
  word: tone === "checked" ? "Checked" : "Acted",
  text: "x",
  done: null,
  amount: null,
  txs: [],
});

describe("foldChecks: a count is only what was read", () => {
  it("marks a run of checks that reaches the oldest turn read", () => {
    const out = foldChecks(Array.from({ length: 12 }, (_, i) => row("house.guard-1", i)));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ repeats: 12, toEnd: true });
  });

  it("does not mark a run of checks that an action ends", () => {
    const out = foldChecks([row("a", 0), row("a", 1), row("a", 2, "acted"), row("a", 3)]);
    expect(out[0]).toMatchObject({ repeats: 2 });
    expect(out[0].toEnd).toBeUndefined();
  });
});

describe("maskMoney: hidden values hide amounts inside sentences too", () => {
  it("masks dollar figures and token amounts, and leaves prices and ratios", () => {
    expect(maskMoney("Supply 0.0647 idle USDT to Venus at 4.18% a year.")).toBe("Supply •••• to Venus at 4.18% a year.");
    expect(maskMoney("It lost $0.057 to simply holding.")).toBe("It lost •••• to simply holding.");
    expect(maskMoney("0.002 BNB a day for its relay")).toBe("•••• a day for its relay");
    expect(maskMoney("BNB 453")).toBe("BNB 453");
    expect(maskMoney("Health factor 51.19 is above its 3.00 trigger")).toBe("Health factor 51.19 is above its 3.00 trigger");
  });
});

describe("tidyFigures: an agent's long figures read at four significant digits", () => {
  it("shortens an 18-place amount and leaves short figures and words alone", async () => {
    const { tidyFigures } = await import("@/components/app/HideValues");
    expect(tidyFigures("Supply 0.064775720916622458 idle USDT to Venus at 4.18% a year.")).toBe("Supply 0.06478 idle USDT to Venus at 4.18% a year.");
    expect(tidyFigures("Health factor 51.19 is above its 3.00 trigger")).toBe("Health factor 51.19 is above its 3.00 trigger");
    expect(tidyFigures("Position #7546488 is out of range")).toBe("Position #7546488 is out of range");
  });
});

describe("plainLimit: a limit in its owner's words", () => {
  it("says Range-1's spent cap plainly and keeps the figures", async () => {
    const { plainLimit } = await import("@/lib/view/yours");
    const p = plainLimit("Range-1", "RecipientBound's lifetime USDT cap is spent (0.05 of 0.05)");
    expect(p.title).toBe("Range-1 has used its whole USDT spending cap (0.05 of 0.05)");
    expect(p.detail).toMatch(/cannot put the position back in range/);
    expect(plainLimit("Guard-1", "Its 0.05 USDT daily repay cap is used").title).toBe("Guard-1 has used today's 0.05 USDT repay cap");
    expect(plainLimit("Yield-1", "Something new").title).toBe("Yield-1 is stopped by a limit");
  });
});

describe("resolveIdentity: a connected wallet is not lost on reload", () => {
  it("keeps the wallet this browser last connected, view only, until it answers", async () => {
    const { resolveIdentity } = await import("@/lib/identity/resolve");
    const a = "0x1111111111111111111111111111111111111111";
    const b = "0x2222222222222222222222222222222222222222";
    expect(resolveIdentity({ remembered: a })).toEqual({ address: a, kind: "wallet", canSign: false });
    // Once it answers, it can sign.
    expect(resolveIdentity({ connected: a, remembered: a })).toEqual({ address: a, kind: "wallet", canSign: true });
    // Another wallet connected wins over the remembered one; the remembered one wins over a watched address.
    expect(resolveIdentity({ connected: b, remembered: a }).address).toBe(b);
    expect(resolveIdentity({ remembered: a, watched: b }).address).toBe(a);
    expect(resolveIdentity({}).kind).toBe("none");
  });
});
