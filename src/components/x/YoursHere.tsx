"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { readIdentityCookie } from "@/lib/identity/browser";
import { sinceText } from "@/lib/view/format";

interface LeashRow {
  slug: string;
  wallet: string;
  expiry: number;
  revokedAt: string | null;
}
interface HireRow {
  agentId: string | null;
  sponsored: boolean;
}

type Mine =
  | { kind: "leash"; wallet: string; stoppedAt: string | null }
  | { kind: "hired"; times: number };

const WEEK = 7 * 24 * 3_600_000;

/**
 * "This one works on your wallet" on an agent's public page, with the way to
 * it on the desk (plan 4.1: an agent's page never said it was yours, so the
 * market and the desk felt like two products). Read in the browser from the
 * hint the wallet writes and our own records, so the page stays cached; says
 * nothing when it is not yours or the records do not answer.
 */
export default function YoursHere({ tokenId, slug, name }: { tokenId: string; slug: string | null; name: string }) {
  const [mine, setMine] = useState<Mine | null>(null);
  const [watching, setWatching] = useState(false);

  useEffect(() => {
    const id = readIdentityCookie();
    if (!id.address) return;
    setWatching(id.kind === "watch");
    let gone = false;
    const get = (url: string) =>
      fetch(url, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    void Promise.all([slug ? get(`/api/leash?address=${id.address}`) : Promise.resolve(null), get(`/api/v1/wallets/${id.address}/hires`)]).then(([l, h]) => {
      if (gone) return;
      const now = Date.now();
      const leashes = ((l?.data?.leashes ?? []) as LeashRow[]).filter((x) => x.slug === slug);
      const live = leashes.find((x) => !x.revokedAt && x.expiry * 1000 > now);
      if (live) return setMine({ kind: "leash", wallet: live.wallet, stoppedAt: null });
      const stopped = leashes.filter((x) => x.revokedAt && now - Date.parse(x.revokedAt) < WEEK).sort((a, b) => Date.parse(b.revokedAt!) - Date.parse(a.revokedAt!))[0];
      if (stopped) return setMine({ kind: "leash", wallet: stopped.wallet, stoppedAt: stopped.revokedAt });
      const times = ((h?.data?.hires ?? []) as HireRow[]).filter((x) => x.agentId === tokenId && !x.sponsored).length;
      if (times) setMine({ kind: "hired", times });
    });
    return () => {
      gone = true;
    };
  }, [tokenId, slug]);

  if (!mine) return null;
  const whose = watching ? "the wallet you watch" : "your wallet";
  const short = name.replace(/^Mandate /, "");

  if (mine.kind === "leash") {
    const ref = `leash.${slug}.${mine.wallet.toLowerCase()}`;
    return (
      <p className="mk-yours" data-on={mine.stoppedAt ? undefined : "1"}>
        <span className={`k-dot ${mine.stoppedAt ? "k-dot--ready" : "k-dot--live"}`} aria-hidden="true" />
        <span>{mine.stoppedAt ? `${short} stopped working on ${whose} ${sinceText(mine.stoppedAt, Date.now())}, when its leash was revoked.` : `${short} works on ${whose} now, within the limit ${watching ? "its owner" : "you"} signed.`}</span>
        <Link className="k-link mk-yours__go" href={`/app/agents/${encodeURIComponent(ref)}`}>
          {mine.stoppedAt ? "Its turns, on the desk" : watching ? "See it on the desk" : "Manage it on your desk"}
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </p>
    );
  }
  return (
    <p className="mk-yours">
      <span className="k-dot k-dot--ready" aria-hidden="true" />
      <span>{watching ? `The wallet you watch hired ${short} ${mine.times === 1 ? "once" : `${mine.times} times`}.` : `You hired ${short} ${mine.times === 1 ? "once" : `${mine.times} times`}.`}</span>
      <Link className="k-link mk-yours__go" href={`/app/agents/${encodeURIComponent(`hire.${tokenId}`)}`}>
        {watching ? "Its answers, on the desk" : "Your answers, on your desk"}
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </p>
  );
}
