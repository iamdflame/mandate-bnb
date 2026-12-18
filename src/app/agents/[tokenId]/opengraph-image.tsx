/**
 * An agent's share card: its own face in its real pose, its name and job,
 * whether it can be hired now and its paid record, with the time it was read
 * (lib/view/agent-card). What X, Telegram and the rest show when an agent's
 * page is shared; before 18 Dec every agent shared as the site's own card.
 *
 * Read again at most hourly. A market that is not held fails the render, so a
 * crawler gets an error to try again, never a card drawn from a guess.
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { character } from "@/components/characters/engine";
import { SEAL } from "@/components/x/Brand";
import { isHouse } from "@/components/builders/house";
import { withTimeout } from "@/lib/cache";
import { latestConformance } from "@/lib/conformance/run";
import { findAgent } from "@/lib/data/agents";
import { live } from "@/lib/data/live";
import { kernelRecordFor } from "@/lib/escrow/kernel-record";
import { hirePath } from "@/lib/market/hire-law";
import { hireCounts } from "@/lib/market/hires";
import { listingFor } from "@/lib/market/listing";
import { agentCardOf } from "@/lib/view/agent-card";

export const runtime = "nodejs";
export const revalidate = 3600;
export const alt = "The agent's card on Mandate: its face, its job, whether it can be hired now and its paid record, with the time it was read";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Each job's colours (app/tokens.css --c-cat-*): the line, the light line, the ground. */
const JOB: Record<string, { c: string; c2: string; bg: string }> = {
  rebalancing: { c: "#3cc4b4", c2: "#86e3d6", bg: "#0c1a1b" },
  "grid-trading": { c: "#e8a33a", c2: "#f4cf86", bg: "#1b150c" },
  "yield-optimisation": { c: "#6fcf6a", c2: "#b0e8a6", bg: "#0f190f" },
  "health-factor": { c: "#ef7a6a", c2: "#f6b0a3", bg: "#1c1011" },
};
const OTHER = { c: "#858c95", c2: "#a2a8af", bg: "#14171a" };
const TONE = { ready: "#13b98a", warn: "#e8a33a", err: "#ef7a6a" } as const;

const font = (f: string) => readFile(join(process.cwd(), "assets/og", f));

/** The name on at most two lines: the longest a card allows (42 characters) still fits two at 46 pixels. */
const nameSize = (n: string) => (n.length <= 18 ? 68 : n.length <= 28 ? 56 : 46);

export default async function Image({ params }: { params: Promise<{ tokenId: string }> }) {
  const { tokenId } = await params;
  if (!/^\d{1,20}$/.test(tokenId)) notFound();
  await live([], { market: true });
  const hc = await hireCounts();
  const hires = hc.byTokenId.get(tokenId) ?? 0;
  const l = listingFor(tokenId, hires, (hc.settled.get(tokenId) ?? 0) + hires);
  if (!l) notFound();
  const verdict = hirePath(l);
  const conf = ((await withTimeout(latestConformance().catch(() => null), 4_000)) ?? null)?.get(tokenId) ?? null;
  const kernel = l.kernel ?? kernelRecordFor(l.tokenId, l.escrowQuote?.provider);
  const ours = isHouse(tokenId);
  const card = agentCardOf({
    tokenId,
    name: l.name ?? findAgent(tokenId)?.name ?? null,
    category: l.category,
    ours,
    ok: verdict.ok,
    short: verdict.short,
    reason: verdict.reason,
    answeredMinutesAgo: verdict.answeredMinutesAgo,
    checked: conf?.verdict ?? null,
    priceLabel: l.priceLabel,
    // A price per call when it has one (ours list escrow first, hire-law), else how the first rail pays.
    rail: verdict.rails.some((r) => r.kind === "x402") ? "x402" : ((verdict.rails[0]?.kind as "escrow" | "mandate" | undefined) ?? null),
    kernel: kernel ? { delivered: kernel.delivered, decided: kernel.decided, buyers: kernel.buyers, agents: kernel.agents } : null,
    at: new Date(),
  });
  const j = (l.category && JOB[l.category]) || OTHER;
  const drawn = character({ job: l.category ?? "rebalancing", seed: tokenId, state: card.pose, size: 440, house: ours, view: "front", uid: `og${tokenId}`, omit: [] });
  // An agent under none of the four jobs is drawn without a job's colour, as on the site (characters.css .k-char--other).
  const svg = l.category ? drawn : `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="440"><filter id="g"><feColorMatrix type="saturate" values="0.14"/></filter><g filter="url(#g)">${drawn}</g></svg>`;
  const [display, regular, medium] = await Promise.all([font("InstrumentSans-SemiBold.ttf"), font("Inter-Regular.ttf"), font("Inter-Medium.ttf")]);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0b0d0e", fontFamily: "Inter", color: "#fafaf8" }}>
        {/* The agent, on its job's ground. */}
        <div style={{ width: 500, height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: `radial-gradient(circle at 50% 46%, ${j.bg} 0%, ${j.bg} 52%, #0b0d0e 78%)` }}>
          <div style={{ width: 440, height: 440, display: "flex", borderRadius: 999, boxShadow: `0 0 0 1px ${j.c}33` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} width={440} height={440} alt="" />
          </div>
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "60px 64px 52px 24px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            <div style={{ display: "flex", fontSize: 22, color: "#858c95" }}>{card.idLine}</div>
            <div style={{ display: "flex", fontFamily: "Instrument Sans", fontSize: nameSize(card.name), lineHeight: 1.04, letterSpacing: -1.5 }}>{card.name}</div>
            <div style={{ display: "flex", gap: 12 }}>
              {card.job ? <div style={{ display: "flex", padding: "8px 18px", borderRadius: 999, border: `1.5px solid ${j.c}`, color: j.c2, fontFamily: "Inter Medium", fontSize: 22 }}>{card.job}</div> : null}
              {card.ours ? <div style={{ display: "flex", padding: "8px 18px", borderRadius: 999, background: "#1a1f23", color: "#a2a8af", fontFamily: "Inter Medium", fontSize: 22 }}>Ours</div> : null}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 14, fontFamily: "Inter Medium", fontSize: 30, lineHeight: 1.25 }}>
              {/* On the first line's middle, whether the state takes one line or two. */}
              <div style={{ width: 14, height: 14, marginTop: 12, flex: "none", borderRadius: 999, background: TONE[card.state.tone], display: "flex" }} />
              <div style={{ display: "flex" }}>{card.state.text}</div>
            </div>
            {card.record ? <div style={{ display: "flex", fontSize: 26, color: "#a2a8af", paddingLeft: 28 }}>{card.record}</div> : null}
            <div style={{ display: "flex", fontSize: 20, color: "#858c95", paddingLeft: 28 }}>{card.asOf}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <svg width="46" height="46" viewBox="0 0 100 100">
                <path d={SEAL} fill="#13b98a" />
                <circle cx="50" cy="50" r="34" fill="none" stroke="#06140f" strokeOpacity=".28" strokeWidth="1.6" />
                <polyline points="31,66 31,36 50,56 69,36 69,66" fill="none" stroke="#06140f" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div style={{ display: "flex", fontFamily: "Instrument Sans", fontSize: 32, letterSpacing: -0.5 }}>Mandate</div>
            </div>
            <div style={{ display: "flex", fontSize: 22, color: "#858c95" }}>mandatemarkets.com</div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Instrument Sans", data: display, weight: 600, style: "normal" },
        { name: "Inter", data: regular, weight: 400, style: "normal" },
        { name: "Inter Medium", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}
