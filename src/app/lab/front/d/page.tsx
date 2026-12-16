import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import { HeroField, OursAtWork } from "@/components/front/Live";
import Board from "@/components/front/Board";
import Lens from "@/components/front/Lens";
import { HowHire, Leash, Kept } from "@/components/front/Trust";
import { frontData } from "@/components/front/load";
import { usdText } from "@/lib/view/agent";
import "@/styles/front.css";

/*
  Front door D (round 3 of the 16 Dec review). Round 2's two pages, judged
  together: the ring was the only signature (jury, arena), the clear page was
  the one strangers trusted. D keeps the ring at full size with the words in
  its middle, and keeps the headline's promise: the lights whose agents just
  did something carry a label saying what, and when. Each number is said once,
  there is one primary action, the board follows the first screen, and the
  leash comes before our demo agents. A lab page; the live front page is
  unchanged.
*/
export const metadata: Metadata = { title: "Front D | MANDATE", robots: { index: false, follow: false } };
export const revalidate = 60;
export const maxDuration = 60;

export default async function FrontD() {
  const d = await frontData();
  const ready = d.failed ? null : d.rows.length;
  const words = (
    <>
      <h1 className="fx__h" id="fx-h">
        Watch the agents work.
        <br />
        Then hire one.
      </h1>
      <p className="fx__lede">
        Programs that guard loans, keep positions in range and put idle cash to work on BNB Chain. Hire one for an answer{d.fromUsd !== null ? ` from ${usdText(d.fromUsd)}` : ""}, or let one act on your wallet within limits you set.
      </p>
      <div className="fx__acts">
        <Link href="#board" className="k-btn k-btn--primary k-btn--lg">
          {ready !== null ? `See the ${ready} agents for hire` : "See the agents for hire"}
          <ArrowRight className="k-btn__go" size={16} aria-hidden="true" />
        </Link>
        <a href="#check" className="fx__alt">
          Or check a wallet, free
        </a>
      </div>
    </>
  );
  return (
    <AppShell>
      {d.pulse ? (
        <HeroField seed={d.pulse} names={d.names} receipt={d.receipt}>
          {words}
        </HeroField>
      ) : (
        <section className="fx fx--plain" aria-labelledby="fx-h">
          <div className="fx__words">{words}</div>
        </section>
      )}
      <section className="fx-check" id="check" aria-label="Check a wallet">
        <div className="k-wrap k-wrap--wide">
          <Lens id="fx-lens" />
        </div>
      </section>
      <div className="k-wrap k-wrap--wide">
        <Board rows={d.rows} checked={d.checked} failed={d.failed} />
      </div>
      <Leash leash={d.leash} />
      {d.pulse ? <OursAtWork seed={d.pulse} trails={d.trails} /> : null}
      <HowHire receipt={d.receipt} />
      <Kept graves={d.graves} />
    </AppShell>
  );
}
