import type { Metadata } from "next";
import "@/components/core/core.css";
import AgentDetail from "@/components/app/AgentDetail";

export const metadata: Metadata = { title: "Your agent" };

/** One of your agents, by the app's address for it: leash.<slug>.<wallet> or hire.<tokenId>. */
export default async function AgentPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  return <AgentDetail agentRef={decodeURIComponent(ref)} />;
}
