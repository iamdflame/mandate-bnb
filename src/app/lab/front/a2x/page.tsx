import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import { HeroRing } from "@/components/front/Live";
import HireBoard from "@/components/front/HireBoard";
import Lens from "@/components/front/Lens";
import { HowHire, Leash, Kept } from "@/components/front/Trust";
import { frontData } from "@/components/front/load";
import { usdText } from "@/lib/view/agent";
import "@/styles/front.css";

/*
  Front door A2, round 4 (a2x): A2's first screen as the founder accepted it on
  16 Dec, with the two sections under it they did not like drawn again:
  plain cards for our three at work, and a card an agent for the hire board. A lab page; the live
  front page is unchanged.
*/
export const metadata: Metadata = { title: "Front A2X | MANDATE", robots: { index: false, follow: false } };
export const revalidate = 60;
export const maxDuration = 60;

export default async function FrontA2X() {
  const d = await frontData();
  // No count on the button: the live bar right above says how many are ready, read from the pulse, and a second count from the board's own read could disagree with it on the same screen (16 Dec: 27 above, 33 on the button).
  const words = (
    <>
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
        <HireBoard rows={d.rows} checked={d.checked} failed={d.failed} testnet={d.testnet} layout="cards" />
      </div>
      <HowHire receipt={d.receipt} />
      <Leash leash={d.leash} />
      <Kept graves={d.graves} />
    </AppShell>
  );
}
