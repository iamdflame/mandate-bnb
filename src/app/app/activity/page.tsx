import type { Metadata } from "next";
import { ActivitySection } from "@/components/app/Sections";

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage() {
  return <ActivitySection />;
}
