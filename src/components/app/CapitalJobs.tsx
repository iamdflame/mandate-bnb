"use client";

import { useCallback, useMemo, useState } from "react";
import Dashboard from "@/components/v2/portfolio/Dashboard";
import { useIdentity } from "@/lib/identity/useIdentity";
import AppDeskWallet from "./AppDeskWallet";

/**
 * Jobs with capital (MandateMarket), on the desk: the one section the old
 * /desk had and this desk lacked, so two outside wallets with a job had to
 * use the other desk (R1b rank 45, plan 4.1). Shown only once the wallet is
 * known to have one; a watched wallet sees its jobs with every action held.
 */
export default function CapitalJobs({ epochsFrom, team, ours }: { epochsFrom: number; team: Record<string, string>; ours: string[] }) {
  const [count, setCount] = useState<number | null>(null);
  const onCount = useCallback((n: number | null) => setCount(n), []);
  const oursSet = useMemo(() => new Set(ours), [ours]);
  const watching = useIdentity().kind === "watch";
  return (
    <section className="ap-sec" aria-labelledby="ap-jobs-h" id="jobs" hidden={!count}>
      <div className="ap-sec__head">
        <h2 id="ap-jobs-h" className="ap-h2">
          Jobs with capital
        </h2>
      </div>
      <p className="ap-src">
        {watching
          ? "Capital this wallet put behind an agent on MandateMarket: the bids, each hourly checkpoint as it settles, and what comes back when the term is served. Read from the contract."
          : "Capital you put behind an agent on MandateMarket: accept a bid, follow each hourly checkpoint as it settles, and take your capital back when the term is served. Read from the contract."}
      </p>
      <div className="ap-card ap-card--pad ap-legacy">
        <AppDeskWallet>
          <Dashboard epochsFrom={epochsFrom} team={team} ours={oursSet} viewOnly watching={watching} onCount={onCount} />
        </AppDeskWallet>
      </div>
    </section>
  );
}
