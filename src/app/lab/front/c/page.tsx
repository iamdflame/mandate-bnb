import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import { HeroDeck, FunnelRing } from "@/components/front/Live";
import Board from "@/components/front/Board";
import Lens from "@/components/front/Lens";
import { HowHire, Leash, Kept } from "@/components/front/Trust";
import { frontData } from "@/components/front/load";
import { usdText } from "@/lib/view/agent";
import "@/styles/front.css";

/*
  Front door C (round 2 of the 16 Dec review): the clearest first screen.
  What the agents do in the headline, the two ways in beside it (check your
  wallet free, or see who is for hire), then three of ours at work with one
  given the stage, the board, how the listed agents narrow to the hireable,
  and the three answers today's page gives before anyone pays: escrow, the
  limits on your wallet, and the record of failures. A lab page; the live
  front page is unchanged.
*/
export const metadata: Metadata = { title: "Front C | MANDATE", robots: { index: false, follow: false } };
export const revalidate = 60;
export const maxDuration = 60;

export default async function FrontC() {
  const d = await frontData();
  // No count on the button: the live bar right above says how many are ready, read from the pulse, and a second count from the board's own read could disagree with it on the same screen (16 Dec: 27 above, 33 on the button).
  const head = (
    <>
      <h1 className="fc__h" id="fc-h">
          Agents that protect your loan, keep your position in range and put idle cash to work.
        </h1>
        <p className="fc__lede">
          On BNB Chain. Hire one for a single answer{d.fromUsd !== null ? ` from ${usdText(d.fromUsd)}` : ""}, or let one of ours act on your own wallet, within limits you set and take back with one tap.
        </p>
        <div className="fc__acts">
          <Link href="#board" className="k-btn k-btn--lg">
            See the agents for hire
            <ArrowRight className="k-btn__go" size={16} aria-hidden="true" />
          </Link>
        </div>
      <Lens id="fc-lens" />
    </>
  );
  return (
    <AppShell>
      {d.pulse ? (
        <HeroDeck seed={d.pulse} trails={d.trails}>
          {head}
        </HeroDeck>
      ) : (
        <section className="fc" aria-labelledby="fc-h">
          <div className="fc__head">
            <div className="fc__words">{head}</div>
          </div>
        </section>
      )}
      <div className="k-wrap k-wrap--wide">
        <Board rows={d.rows} checked={d.checked} failed={d.failed} />
      </div>
      {d.pulse ? <FunnelRing seed={d.pulse} names={d.names} /> : null}
      <HowHire receipt={d.receipt} />
      <Leash leash={d.leash} />
      <Kept graves={d.graves} />
    </AppShell>
  );
}
