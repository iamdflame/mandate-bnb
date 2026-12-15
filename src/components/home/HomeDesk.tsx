"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { readIdentityCookie, readLastWallet } from "@/lib/identity/browser";
import type { Identity } from "@/lib/identity/resolve";

const NAME: Record<string, string> = { "guard-1": "Guard-1", "yield-1": "Yield-1" };

interface LeashRow {
  slug: string;
  expiry: number;
  revokedAt: string | null;
}

/**
 * The home page, for someone who has been here: their desk, one press away,
 * with the agents at work on it (R1b rank 61, plan 4.1: the home page was the
 * same for a returning person with agents at work, and the desk felt bolted
 * on). Read from the hint the wallet writes and our own leash record; a
 * record that does not answer leaves the line general, never "no agents".
 */
export default function HomeDesk() {
  const [id, setId] = useState<Identity | null>(null);
  const [working, setWorking] = useState<string[] | null>(null);

  useEffect(() => {
    const read = () => setId(readIdentityCookie());
    read();
    window.addEventListener("mandate:identity", read);
    return () => window.removeEventListener("mandate:identity", read);
  }, []);

  useEffect(() => {
    if (!id?.address) return;
    let gone = false;
    setWorking(null);
    fetch(`/api/leash?address=${id.address}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { data?: { leashes?: LeashRow[] } } | null) => {
        if (gone || !j?.data?.leashes) return;
        const now = Date.now();
        setWorking(j.data.leashes.filter((l) => !l.revokedAt && l.expiry * 1000 > now).map((l) => NAME[l.slug] ?? l.slug));
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [id?.address]);

  if (!id?.address || id.kind === "none") return null;
  const watching = id.kind === "watch";
  // The hint keeps the address in lower case; the wallet's own spelling, as the header shows it, when this browser has it.
  const last = readLastWallet();
  const shown = last && last.toLowerCase() === id.address.toLowerCase() ? last : id.address;
  const short = `${shown.slice(0, 6)}…${shown.slice(-4)}`;
  const line =
    working === null
      ? watching
        ? "Its agents, money and permissions"
        : "Your agents, money and permissions"
      : working.length
        ? `${working.join(" and ")} ${working.length === 1 ? "is" : "are"} at work on ${watching ? "it" : "your wallet"}`
        : watching
          ? "No agent of ours at work on it now"
          : "No agent at work on your wallet yet";

  return (
    <Link href="/app" className="h-back k-rise" style={{ ["--i" as string]: 0 }}>
      <span className={`k-dot ${working?.length ? "k-dot--live" : "k-dot--ready"}`} aria-hidden="true" />
      <span className="h-back__txt">
        <span className="h-back__k">
          {watching ? "Watching" : "Your wallet"} <span className="k-mono">{short}</span>
        </span>
        <span className="h-back__t">{line}</span>
      </span>
      <span className="h-back__go">
        {watching ? "Open its desk" : "Open your desk"}
        <ArrowRight size={15} aria-hidden="true" />
      </span>
    </Link>
  );
}
