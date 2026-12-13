import type { Metadata } from "next";
import { NeedsSection } from "@/components/app/Sections";

export const metadata: Metadata = { title: "Needs you" };

export default function NeedsPage() {
  return <NeedsSection />;
}
