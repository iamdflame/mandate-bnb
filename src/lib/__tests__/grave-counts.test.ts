import { describe, expect, it } from "vitest";
import { graveCounts } from "../view/trust";

const g = (kind: "took" | "refused" | "unchecked", ours = false) => ({ kind, ours });

describe("the record's figures, shown side by side (13 Dec)", () => {
  it("keeps our own mistakes apart from the sellers' failures, so no record is counted twice", () => {
    // The home page read "112 refused a price they quoted" beside "82 were our own mistakes": the 82 were among the 112.
    const rows = [...Array(21)].map(() => g("took")).concat([...Array(30)].map(() => g("refused")), [...Array(82)].map(() => g("refused", true)), [g("unchecked")]);
    const c = graveCounts(rows);
    expect(c).toMatchObject({ took: 21, refused: 112, unchecked: 1, ours: 82, theirs: { took: 21, refused: 30 } });
    expect(c.theirs!.took + c.theirs!.refused + c.ours + c.unchecked).toBe(rows.length);
  });

  it("takes a payment we got wrong out of the sellers' figure too", () => {
    expect(graveCounts([g("took", true), g("took")]).theirs).toEqual({ took: 1, refused: 0 });
  });
});
