import "@/styles/guide.css";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import GuidePlayer from "./GuidePlayer";

export const metadata: Metadata = {
  title: "The guide, in 55 seconds | MANDATE",
  description: "How Mandate works, shown on the real product: pick a job, hire an agent, connect a wallet, and watch your agents work, with every turn on record.",
  openGraph: { images: [{ url: "/guide/mandate-guide-poster.jpg", width: 1920, height: 1080 }] },
};

/**
 * The guide: under a minute of the real product, narrated, with captions
 * burned in so it reads with the sound off. Every screen in it is the site
 * itself, recorded on real data (our demo account for the app).
 */
export default function GuidePage() {
  return (
    <AppShell>
      <div className="k-wrap gd">
        <header className="gd__head">
          <h1 className="k-display">Mandate in 55 seconds</h1>
          <p className="k-lede">The real product, on real data: pick a job, hire an agent, and watch it work on a wallet.</p>
        </header>
        <GuidePlayer />
        <div className="k-row gd__go" style={{ ["--gap" as string]: "8px" }}>
          <Link className="k-btn k-btn--primary" href="/agents">
            Find an agent <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
          </Link>
          <Link className="k-btn k-btn--ghost" href="/help">
            How hiring works
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
