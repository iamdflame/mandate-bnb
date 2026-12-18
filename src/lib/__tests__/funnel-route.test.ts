/**
 * The funnel's counter (POST /api/v1/funnel): a visit, a connect and each hire
 * step reach their count, and anything crafted or sent by a crawler does not.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const counts = vi.hoisted(() => ({ countVisit: vi.fn(), countConnect: vi.fn(), countStep: vi.fn() }));
vi.mock("@/lib/ops/arrivals", async (orig) => ({ ...(await orig<typeof import("@/lib/ops/arrivals")>()), ...counts }));
vi.mock("@/lib/db/client", () => ({ sql: null, db: null, hasDb: false }));

const { POST } = await import("@/app/api/v1/funnel/route");

let ip = 0;
const post = (body: unknown, ua = "Mozilla/5.0") =>
  POST(new Request("https://www.mandatemarkets.com/api/v1/funnel", { method: "POST", headers: { "user-agent": ua, "x-forwarded-for": `10.0.0.${++ip}` }, body: JSON.stringify(body) }));

beforeEach(() => {
  for (const f of Object.values(counts)) f.mockReset();
});

describe("the funnel's counter", () => {
  it("counts nothing sent from a deployment's own address, only from the site", async () => {
    const from = (host: string) =>
      POST(new Request(`https://${host}/api/v1/funnel`, { method: "POST", headers: { "user-agent": "Mozilla/5.0", "x-forwarded-for": `10.0.1.${++ip}`, host }, body: JSON.stringify({ step: "visit", path: "/", source: "direct" }) }));
    for (const host of ["mandate-g04syu2wi-david-praises-projects.vercel.app", "mandate-next.vercel.app", "mandatemarkets.com.evil.example"]) expect((await from(host)).status).toBe(204);
    expect(counts.countVisit).not.toHaveBeenCalled();
    for (const host of ["www.mandatemarkets.com", "mandatemarkets.com", "localhost:3100"]) await from(host);
    expect(counts.countVisit).toHaveBeenCalledTimes(3);
  });

  it("counts a visit by landing page and source, saying whether it is back from an earlier week", async () => {
    expect((await post({ step: "visit", path: "/agents/*", source: "x.com", back: true })).status).toBe(204);
    expect(counts.countVisit).toHaveBeenCalledWith("/agents/*", "x.com", true);
    expect((await post({ step: "visit", path: "/", source: "direct" })).status).toBe(204);
    expect(counts.countVisit).toHaveBeenLastCalledWith("/", "direct", false);
  });

  it("refuses a landing page the browser's own filing could not have made", async () => {
    for (const path of ["/agents/344123", "agents", "/a/b/c", "/<x>", 7]) expect((await post({ step: "visit", path, source: "x.com" })).status).toBe(400);
    expect(counts.countVisit).not.toHaveBeenCalled();
  });

  it("counts a connect, and files a source it cannot read as unknown", async () => {
    expect((await post({ step: "connect", source: "Not A Source!" })).status).toBe(204);
    expect(counts.countConnect).toHaveBeenCalledWith("unknown");
  });

  it("counts a hire step on mainnet and on testnet", async () => {
    expect((await post({ step: "open", tokenId: "344119", source: "x.com" })).status).toBe(204);
    expect((await post({ step: "funded", tokenId: "97:1234", source: "direct" })).status).toBe(204);
    expect(counts.countStep.mock.calls).toEqual([
      ["open", "344119", "x.com"],
      ["funded", "97:1234", "direct"],
    ]);
  });

  it("drops a crawler's beacon without counting it", async () => {
    expect((await post({ step: "visit", path: "/", source: "x.com" }, "Googlebot/2.1")).status).toBe(204);
    expect(counts.countVisit).not.toHaveBeenCalled();
  });
});
