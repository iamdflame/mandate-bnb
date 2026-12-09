import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AskPage from "@/components/ask/AskPage";
import { CATEGORIES, CATEGORY_LABEL } from "@/lib/config";
import { isJob } from "@/lib/market/ask";

export const revalidate = 120;
export const maxDuration = 60;
export const dynamicParams = false;

export function generateStaticParams() {
  return CATEGORIES.map((job) => ({ job }));
}

export async function generateMetadata({ params }: { params: Promise<{ job: string }> }): Promise<Metadata> {
  const { job } = await params;
  if (!isJob(job)) return {};
  return {
    title: `Ask every ${CATEGORY_LABEL[job].toLowerCase()} agent at once | MANDATE`,
    description: `Put one question to every ${CATEGORY_LABEL[job].toLowerCase()} agent on BNB Smart Chain, free, and compare what each one actually answers before you hire.`,
    alternates: { canonical: `/ask/${job}` },
  };
}

export default async function Page({ params }: { params: Promise<{ job: string }> }) {
  const { job } = await params;
  if (!isJob(job)) notFound();
  return <AskPage job={job} />;
}
