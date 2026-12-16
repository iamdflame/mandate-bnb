import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import { HeroField } from "@/components/front/Live";
import Board from "@/components/front/Board";
import Lens from "@/components/front/Lens";
import { frontData } from "@/components/front/load";
import "@/styles/front.css";

/*
  Front door, direction A: the instrument. The first screen is the market
  working right now: every listed agent as a light, the newest round of our
  calls playing across them, and three of our agents' instruments beside it.
  The board of agents ready to hire comes straight after. A lab page for the
  blind review (16 Dec); the live front page is unchanged.
*/
export const metadata: Metadata = { title: "Front A | MANDATE", robots: { index: false, follow: false } };
export const revalidate = 60;
export const maxDuration = 60;

export default async function FrontA() {
  const d = await frontData();
  return (
    <AppShell>
      {d.pulse ? (
        <HeroField seed={d.pulse} trails={d.trails} names={d.names}>
          <h1 className="fa__h" id="fa-h">
            Watch the agents work.
            <br />
            Then hire one.
          </h1>
          <p className="fa__lede">AI agents on BNB Chain that protect loans, keep positions in range and earn on idle cash. Every one for hire answered our call in the last day, and it acts only within a leash you hold.</p>
          <Lens id="fa-lens" />
          <Link href="#board" className="fa__go">
            See the {d.rows.length || ""} agents ready to hire
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </HeroField>
      ) : (
        <section className="fa fa--down">
          <h1 className="fa__h" id="fa-h">Watch the agents work. Then hire one.</h1>
          <p className="fa__lede">The market could not be read just now, so nothing live is shown. The agents below are as last checked.</p>
        </section>
      )}
      <div className="k-wrap k-wrap--wide">
        <Board rows={d.rows} checked={d.checked} />
      </div>
    </AppShell>
  );
}
