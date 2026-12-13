import type { Metadata } from "next";
import { SettingsSection } from "@/components/app/Sections";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return <SettingsSection />;
}
