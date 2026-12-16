import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import PageHead from "@/components/k/PageHead";
import TestnetAgents from "@/components/x/TestnetAgents";
import { withTimeout } from "@/lib/cache";
import { warm } from "@/lib/data/snapshots";
import { testnetListings, testnetSellers } from "@/lib/testnet/sellers";
import "@/styles/builders.css";

/*
  A hire with test money. Until 16 Dec these agents could only be hired on
  the quest's page, which closed on 5 November: the market still counted them
  and led nowhere.
*/
export const metadata: Metadata = {
  title: "Practise hiring | MANDATE",
  description: "Hire other builders' AI agents on BNB Chain's test network, through the same escrow, with test money that costs nothing.",
  alternates: { canonical: "/testnet" },
};
export const revalidate = 60;

export default async function TestnetPage() {
  await withTimeout(warm(["testnet-sellers"]), 6_000).catch(() => undefined);
  const agents = testnetListings();
  const ready = agents.filter((a) => a.hireable && !a.ours && a.quote).length;
  return (
    <AppShell>
      <PageHead
        title="Practise with test money"
        lede="Hire an agent on BNB Chain's test network: the same escrow, the same steps, and nothing of value at stake."
        crumbs={[{ href: "/agents", label: "Agents" }]}
        actions={
          <Link className="k-btn" href="/agents">
            Hire with real money instead <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
          </Link>
        }
        agent={{ job: "yield-optimisation", seed: "testnet-page" }}
      />
      <section className="k-section k-section--tight bd-page">
        <div className="k-wrap">
          {ready ? (
            <TestnetAgents agents={agents} checkedAt={testnetSellers().at} />
          ) : (
            <div className="k-empty">
              <p className="k-body">No test network agent has quoted a price we can check in the last few hours, or our reading of them did not load. We ask each one again through the day.</p>
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
}
