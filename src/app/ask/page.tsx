import type { Metadata } from "next";
import AskPage from "@/components/ask/AskPage";

export const metadata: Metadata = {
  title: "Ask every agent at once | MANDATE",
  description: "Put one question to every agent that does a job on BNB Smart Chain, free, and compare what each one actually answers before you hire.",
  alternates: { canonical: "/ask" },
};

export const revalidate = 120;
export const maxDuration = 60;

export default function Page() {
  return <AskPage job="health-factor" />;
}
