import type { Metadata } from "next";
import { FundsSection } from "@/components/app/Sections";

export const metadata: Metadata = { title: "Funds" };

export default function FundsPage() {
  return <FundsSection />;
}
