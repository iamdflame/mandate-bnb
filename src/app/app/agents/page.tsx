import "@/styles/account.css";
import type { Metadata } from "next";
import { AgentsSection } from "@/components/app/Sections";
import { teamWallets } from "@/lib/team";
import { ourAgentIds } from "@/lib/view/ours";

export const metadata: Metadata = { title: "Your agents" };

export default function AgentsPage() {
  return <AgentsSection ours={ourAgentIds(teamWallets())} />;
}
