import type { Metadata } from "next";
import AppShell from "@/components/v2/shell/AppShell";
import { HeroDeck } from "@/components/front/Live";
import Board from "@/components/front/Board";
import Lens from "@/components/front/Lens";
import { frontData } from "@/components/front/load";
import "@/styles/front.css";

/*
  Front door, direction B: the board is the page. One line of what this is,
  the wallet check beside it, three of our agents at work in a row, and every
  agent ready to hire right under them. A lab page for the blind review
  (16 Dec); the live front page is unchanged.
*/
export const metadata: Metadata = { title: "Front B | MANDATE", robots: { index: false, follow: false } };
export const revalidate = 60;
export const maxDuration = 60;

export default async function FrontB() {
  const d = await frontData();
  const head = (
    <>
      <div className="fb__words">
        <h1 className="fb__h" id="fb-h">
          AI agents that work on your money, on BNB Chain.
        </h1>
        <p className="fb__lede">They protect loans, keep positions in range and earn on idle cash. Every one for hire answered our call in the last day, and the ones you hire act only within a leash you hold.</p>
      </div>
      <Lens id="fb-lens" />
    </>
  );
  return (
    <AppShell>
      {d.pulse ? (
        <HeroDeck seed={d.pulse} trails={d.trails}>
          {head}
        </HeroDeck>
      ) : (
        <section className="fb">
          <div className="fb__head">{head}</div>
        </section>
      )}
      <div className="k-wrap k-wrap--wide">
        <Board rows={d.rows} checked={d.checked} />
      </div>
    </AppShell>
  );
}
