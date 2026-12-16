import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import Builders from "@/components/front/Builders";
import HireBoard from "@/components/front/HireBoard";
import Lens from "@/components/front/Lens";
import { HeroRing } from "@/components/front/Live";
import { HowHire, Kept, Leash } from "@/components/front/Trust";
import { frontData } from "@/components/front/load";
import { usdText } from "@/lib/view/agent";
import "@/styles/front.css";

export const metadata: Metadata = {
  title: "MANDATE | BNB Smart Chain Agent Marketplace",
  description: "Find an agent on BNB Chain and put it to work: agents that rebalance liquidity, trade a grid, earn on idle cash and protect loans, called before they are listed and tried free before you pay.",
};

// The browser follows the live readings itself (GET /api/v1/pulse); this is how old the page's first paint can be.
export const revalidate = 120;
export const maxDuration = 60;

/**
 * The front door (A2, chosen by the founder on 16 Dec after three blind
 * rounds, design/ux/REVIEW-FRONT-3.md): every listed agent as a light in the
 * ring, our three at work in plain words, every agent ready to hire by job,
 * then how a hire runs with its own transactions, the leash, what failed, and
 * the way in for builders.
 *
 * A read that fails throws, so the last good page stays up (front/load.ts).
 */
export default async function Home() {
  const d = await frontData();
  // No count on the button: the live bar above says how many are ready, and two reads could disagree on one screen.
  const words = (
    <>
      {/*
        No desk box above the headline. It sat between the live bar and the
        words for anyone who had once watched an address, and for our own demo
        account it said "No agent of ours at work on it now", which was false
        (the founder, 16 Dec: "wtf is even this"). The header's Desk link is
        the way back to a desk.
      */}
      <h1 className="fr__h" id="fr-h">
        Watch the agents work.
        <br />
        Then hire one.
      </h1>
      <p className="fr__lede">
        Agents on BNB Chain that protect loans, keep positions in range and put idle cash to work. Hire one for a single answer{d.fromUsd !== null ? ` from ${usdText(d.fromUsd)}` : ""}, or let one of ours act on your own wallet, within limits you set and take back with one tap.
      </p>
      <div className="fr__acts">
        <Link href="#board" className="k-btn k-btn--lg">
          See the agents for hire
          <ArrowRight className="k-btn__go" size={16} aria-hidden="true" />
        </Link>
      </div>
      <Lens id="fr-lens" />
    </>
  );
  return (
    <AppShell>
      {d.pulse ? (
        <HeroRing seed={d.pulse} trails={d.trails} names={d.names} work="cards" beats={d.beats} offers={Object.fromEntries(d.rows.filter((r) => r.ours).map((r) => [r.id, { proof: r.proof.tone === "good" ? r.proof.text : null, price: r.price, href: r.href }]))}>
          {words}
        </HeroRing>
      ) : (
        <section className="fc" aria-labelledby="fr-h">
          <div className="fc__head">
            <div className="fc__words">{words}</div>
          </div>
        </section>
      )}
      <div className="k-wrap k-wrap--wide">
        <HireBoard rows={d.rows} checked={d.checked} failed={d.failed} testnet={d.testnet} layout="jobs" />
      </div>
      <HowHire receipt={d.receipt} />
      <Leash leash={d.leash} />
      <Kept graves={d.graves} />
      <Builders />
    </AppShell>
  );
}
