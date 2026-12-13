import type { Metadata } from "next";
import "@/components/core/core.css";
import Desk from "@/components/app/Desk";

// The layout's title template reaches its child segments only, so the desk names itself in full.
export const metadata: Metadata = { title: { absolute: "Your desk | Mandate" } };

/** The app's home: what needs you, your agents at work, your money, the latest. */
export default function DeskPage() {
  return <Desk />;
}
