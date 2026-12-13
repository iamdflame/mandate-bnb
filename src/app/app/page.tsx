import type { Metadata } from "next";
import Desk from "@/components/app/Desk";

export const metadata: Metadata = { title: "Your desk" };

/** The app's home: what needs you, your agents at work, your money, the latest. */
export default function DeskPage() {
  return <Desk />;
}
