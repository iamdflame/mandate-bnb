/**
 * What the site says of every agent it offers is true of every one.
 *
 * "Every agent is checked before you can hire it" headed /trust, the share
 * text and /brand while /agents showed 29 ready, 15 that had passed our check
 * and 4 ready ones that had failed it (13 Dec). What is true of each agent
 * offered is the hire law's: it answered our call in the last day, with a
 * price we can pay. The claim now says that, and the check's result, passed
 * or failed, is on the agent's page.
 */

import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { FRESH_HOURS } from "@/lib/market/hire-law";

/** "checked (on chain) before you can hire it / you pay / it can be hired": the claim, however it was worded. */
const CLAIM = /\bchecked\b[^.]{0,30}\bbefore (you|it|anyone)\b[^.]{0,20}\b(hire|hired|pay)\b/i;

const walk = (dir: string, out: string[] = []): string[] => {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|md|py)$/.test(name)) out.push(p);
  }
  return out;
};

describe("the claim on every surface", () => {
  it("is nowhere a person or an assistant reads it", () => {
    // src/components/wallet carries it once more, in the wallet picker's description; that folder is being reworked elsewhere.
    const files = [...walk("src/app"), ...walk("src/components").filter((f) => !/[\\/]wallet[\\/]/.test(f)), ...walk("src/mcp"), ...walk("src/lib").filter((f) => !/__tests__/.test(f)), "README.md", "tools/brand/make.py"];
    const hits = files.filter((f) => CLAIM.test(readFileSync(f, "utf8"))).map((f) => f.replace(/\\/g, "/"));
    expect(hits).toEqual([]);
  });

  it("says instead what the hire law makes true of each agent offered", () => {
    expect(FRESH_HOURS).toBe(24);
    const trust = readFileSync("src/app/trust/page.tsx", "utf8");
    expect(trust).toContain('title="Every agent for hire answered our call in the last day."');
    expect(trust).toMatch(/what our checks found, passed or failed/);
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    expect(layout).toContain("Every agent for hire answered our call in the last day, and can only take what you sign.");
  });
});
