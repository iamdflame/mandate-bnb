import "@/styles/account.css";
import type { Metadata } from "next";
import { PermissionsSection } from "@/components/app/Sections";

export const metadata: Metadata = { title: "Permissions" };

export default function PermissionsPage() {
  return <PermissionsSection />;
}
