import type { Metadata } from "next";
import { AgentsSection } from "@/components/app/Sections";

export const metadata: Metadata = { title: "Your agents" };

export default function AgentsPage() {
  return <AgentsSection />;
}
