import "@/styles/account.css";
import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Check, X } from "lucide-react";
import AppShell from "@/components/v2/shell/AppShell";
import PageHead from "@/components/k/PageHead";
import DeskMoved from "@/components/account/DeskMoved";
import { bscscanTx, short } from "@/lib/demo";
import OurAccount, { ChainBlock, OurAccountWaiting, houseNameForSession } from "./OurAccount";

export const metadata: Metadata = {
  title: "Our own account | MANDATE",
  description: "Where Mandate's four agents act: our own account, every key that can act on it, read beside the Altana KeyStore, and the record of what they did.",
};

export const dynamic = "force-dynamic";
// Room for the census slice that runs after the response (see lib/census/refresh).
export const maxDuration = 60;

/**
 * Our own account: where our four agents act through scoped sessions, every
 * key beside the KeyStore, the record and the operator's controls.
 *
 * This page was also a second desk ("My desk": your hires, leashes,
 * approvals, jobs with capital), beside the real one at /app, under seven
 * names (R1b rank 45, plan 4.1). Each of those sections is on the desk now;
 * an old link to one (/desk#jobs and the rest) lands where it went
 * (DeskMoved), and this page says where yours are.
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

  return (
    <AppShell>
      <PageHead
        title="Our own account"
        lede="Where our four agents act, every key that can act on it, and what they did with them. Yours are on your desk."
        crumbs={[{ href: "/record", label: "Record" }]}
        agent={{ job: "yield-optimisation", seed: "my-desk", state: "awake" }}
        actions={
          <Link href="/app" className="k-btn">
            Your desk
            <ArrowRight size={16} className="k-btn__go" aria-hidden="true" />
          </Link>
        }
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

      <DeskMoved />

      <Suspense fallback={<OurAccountWaiting />}>
        <OurAccount revoked={revoked} error={error} />
      </Suspense>
    </AppShell>
  );
}
