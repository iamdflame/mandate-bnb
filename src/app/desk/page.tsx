import "@/styles/account.css";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Check, X } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import PageHead from "@/components/k/PageHead";
import DeskYours from "@/components/account/DeskYours";
import { FOUNDERS } from "@/components/builders/house";
import { EPOCHS_FROM } from "@/lib/market/epochs";
import { getAgentIndex } from "@/lib/data/agents";
import { teamWallets } from "@/lib/team";
import { bscscanTx, short } from "@/lib/demo";
import OurAccount, { ChainBlock, OurAccountWaiting, houseNameForSession } from "./OurAccount";

export const metadata: Metadata = {
  title: "My Desk | MANDATE",
  description: "Your agents, what each one may do, and the control that ends it. MANDATE's own account, its agents and every key that can act on it, read from the Altana KeyStore.",
};

export const dynamic = "force-dynamic";
// Room for the census slice that runs after the response (see lib/census/refresh).
export const maxDuration = 60;

/** Our agents' token ids: our four, and every agent a wallet of ours owns (the keepers, the assay office), so each is marked ours wherever it appears. */
function ourAgentIds(team: Record<string, string>): string[] {
  const ids = new Set(FOUNDERS.map((f) => f.id));
  for (const a of getAgentIndex().agents) if (a.owner && team[a.owner.toLowerCase()]) ids.add(a.tokenId);
  return [...ids];
}

/**
 * My Desk.
 *
 * Your agents first: your hires, the agents on your wallets, your approvals,
 * the jobs you opened and the permissions agents hold over your wallet, with
 * the real controls, all read in the browser for your address. Then our own
 * account, where our four reference agents act through scoped sessions, and
 * the record and the operator's controls under it.
 *
 * Nothing slow runs before the first byte (it was 11 seconds on 13 Dec, the
 * visitor's part waiting on our KeyStore): the chain's block and everything
 * about our account stream in behind Suspense boundaries.
 */
export default async function DeskPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined));

  const revoked = one("revoked") ?? null;
  const error = one("error") ?? null;
  const revokedAgent = revoked ? (houseNameForSession(revoked) ?? revoked) : null;
  const team = teamWallets();

  return (
    <AppShell>
      <PageHead
        title="My desk"
        lede="Your hires, the agents on your wallets, your approvals, and every control that ends one."
        agent={{ job: "yield-optimisation", seed: "my-desk", state: "awake" }}
        source={
          <Suspense fallback={<>Reading BNB Smart Chain</>}>
            <ChainBlock />
          </Suspense>
        }
      >
        {revoked ? (
          <p className="k-note k-note--ok" role="status">
            <Check size={16} strokeWidth={3} aria-hidden="true" />
            <span>
              Access revoked onchain for {revokedAgent}.{" "}
              {one("tx") ? (
                <a className="k-link k-mono" href={bscscanTx(one("tx")!)} target="_blank" rel="noreferrer">
                  {short(one("tx")!)}
                </a>
              ) : null}
            </span>
          </p>
        ) : null}
        {error ? (
          <p className="k-note k-note--err" role="alert">
            <X size={16} strokeWidth={3} aria-hidden="true" />
            <span>
              Not revoked:{" "}
              {error === "token"
                ? "the operator token did not match."
                : error === "rate"
                  ? "too many attempts; wait a minute."
                  : error === "no-operator"
                    ? "this deployment has no operator token configured."
                    : `${one("why") ?? "the revoke failed"}.`}{" "}
              Nothing changed on chain.
            </span>
          </p>
        ) : null}
      </PageHead>

      <DeskYours epochsFrom={EPOCHS_FROM} team={team} ours={ourAgentIds(team)} />

      <Suspense fallback={<OurAccountWaiting />}>
        <OurAccount revoked={revoked} error={error} />
      </Suspense>
    </AppShell>
  );
}
