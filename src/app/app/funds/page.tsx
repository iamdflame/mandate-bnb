import "@/styles/account.css";
import type { Metadata } from "next";
import { FundsSection } from "@/components/app/Sections";
import CapitalJobs from "@/components/app/CapitalJobs";
import { EPOCHS_FROM } from "@/lib/market/epochs";
import { teamWallets } from "@/lib/team";
import { ourAgentIds } from "@/lib/view/ours";

export const metadata: Metadata = { title: "Funds" };

export default function FundsPage() {
  const team = teamWallets();
  return (
    <FundsSection>
      <CapitalJobs epochsFrom={EPOCHS_FROM} team={team} ours={ourAgentIds(team)} />
    </FundsSection>
  );
}
