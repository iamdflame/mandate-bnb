"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy } from "lucide-react";
import { CONNECTED_KEY, hasConnectedBefore, useWallet } from "@/lib/chain/wallet";
import { marketChain } from "@/lib/chain/market";
import { shortHex } from "@/lib/view/format";
import { chainName } from "@/lib/view/desk";
import Dashboard from "@/components/v2/portfolio/Dashboard";
import YourAgents from "@/components/x/YourAgents";
import YourApprovals from "@/components/x/YourApprovals";
import YourHires from "@/components/x/YourHires";
import YourLeashes from "@/components/x/YourLeashes";
import DeskConnect from "./DeskConnect";
import { DeskWalletProvider, useDeskWallet } from "./DeskWallet";
import { activeProvider } from "@/lib/chain/provider";

/*
  Which of the visitor's states the desk is in.

    unknown   the server's render and the first in the browser: the wallet has
              not been asked yet. Both the panel and the skeleton are in the
              HTML, and the line of script below picks one before first paint.
    checking  this browser connected a wallet before: skeletons until the
              wallet says whether it still shares an account.
    out       no wallet: the one panel.
    in        connected: the address, then every section.

  A returning visitor used to see every section's logged-out gate for about a
  second before their hires appeared (13 Dec).
*/
type Phase = "unknown" | "checking" | "out" | "in";

// Read before first paint, so the server's HTML shows a returning visitor skeletons rather than the panel.
const REMEMBERED = `try{if(localStorage.getItem(${JSON.stringify(CONNECTED_KEY)})==="1")document.documentElement.setAttribute("data-wallet-remembered","")}catch(e){}`;

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

const TABS: { href: string; label: string; yours?: boolean; quiet?: boolean }[] = [
  { href: "#hires", label: "Hires", yours: true },
  { href: "#leashes", label: "On your wallets", yours: true },
  { href: "#approvals", label: "Approvals", yours: true },
  { href: "#jobs", label: "Jobs with capital", yours: true },
  { href: "#yours", label: "Permissions", yours: true },
  { href: "#demo", label: "Our agents at work" },
  { href: "#record", label: "The record" },
  { href: "#operator", label: "Operator", quiet: true },
];

export default function DeskYours({ epochsFrom, team, ours }: { epochsFrom: number; team: Record<string, string>; ours: string[] }) {
  const w = useWallet();
  const [remembered, setRemembered] = useState<boolean | null>(null);
  const [settled, setSettled] = useState(false);
  const oursSet = useMemo(() => new Set(ours), [ours]);

  // Read again whenever the address changes, so a disconnect lands on the panel and not on skeletons.
  useBeforePaint(() => {
    setRemembered(hasConnectedBefore());
    setSettled(false);
  }, [w.address]);

  /*
    Remembered, not yet reflected: ask the wallet once whether it still shares
    an account (the same silent eth_accounts the remembered flag licenses), so
    a wallet that has since disconnected shows the panel at once. One that
    does share an account is left to useWallet, which reads its network and
    balance before it reports the address. One that never answers is given
    up on: a skeleton is never forever.
  */
  useEffect(() => {
    if (!remembered || w.address) return;
    let gone = false;
    const done = () => {
      if (!gone) setSettled(true);
    };
    const cap = window.setTimeout(done, 8000);
    void (async () => {
      // A wallet the connect kit brings back (WalletConnect, or one picked from the list) is useWallet's to restore; the injected extension is not asked.
      if (window.localStorage.getItem("mandate:wallet-via")) return;
      for (let i = 0; i < 7 && !activeProvider(); i++) await new Promise((r) => window.setTimeout(r, 400));
      const provider = activeProvider();
      if (!provider) return done();
      const accounts = (await provider.request({ method: "eth_accounts" }).catch(() => [])) as string[];
      if (!accounts?.length) done();
    })();
    return () => {
      gone = true;
      window.clearTimeout(cap);
    };
  }, [remembered, w.address]);

  const phase: Phase = w.address ? "in" : remembered === null ? "unknown" : remembered && !settled ? "checking" : "out";

  return (
    <DeskWalletProvider value={w}>
      {phase === "unknown" ? <script dangerouslySetInnerHTML={{ __html: REMEMBERED }} /> : null}
      <nav className="k-subnav" aria-label="On this page" data-phase={phase}>
        <div className="k-wrap k-subnav__in">
          {TABS.filter((t) => phase !== "out" || !t.yours).map((t) => (
            <a key={t.href} className={`k-tab${t.quiet ? " ac-tab--quiet" : ""}${t.yours ? " ac-dtab--yours" : ""}`} href={t.href}>
              {t.label}
            </a>
          ))}
        </div>
      </nav>

      <div className="k-wrap ac-desk">
        {phase === "in" ? (
          <>
            <Identity team={team} />
            <Sections epochsFrom={epochsFrom} team={team} ours={oursSet} />
          </>
        ) : phase === "out" ? (
          <DeskConnect />
        ) : phase === "checking" ? (
          <DeskSkeleton />
        ) : (
          <>
            <div className="ac-dpre ac-dpre--out">
              <DeskConnect />
            </div>
            <div className="ac-dpre ac-dpre--skel">
              <DeskSkeleton />
            </div>
          </>
        )}
      </div>
    </DeskWalletProvider>
  );
}

/** Who is connected, small: the address with a copy, the network, and whether it is one of ours. */
function Identity({ team }: { team: Record<string, string> }) {
  const { address, ready, chainId, switchChain } = useDeskWallet();
  const [copied, setCopied] = useState(false);
  if (!address) return null;
  const ourWallet = team[address.toLowerCase()];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* The clipboard is blocked here; the full address is in the title to select. */
    }
  };
  return (
    <div className="ac-did">
      <span className="ac-did__who">
        <span className={`k-dot ${ready ? "k-dot--live" : "k-dot--warn"}`} aria-hidden="true" />
        <span className="k-mono ac-did__addr" title={address}>
          {shortHex(address)}
        </span>
        <button type="button" className="k-btn k-btn--sm k-btn--ghost ac-did__copy" onClick={() => void copy()} aria-label={`Copy the full address, ${address}`}>
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </span>
      <span className="ac-did__net">{ready ? marketChain.name : chainName(chainId)}</span>
      {ourWallet ? (
        <span className="k-tag k-tag--ours" title={ourWallet}>
          Ours
        </span>
      ) : null}
      {ready ? null : (
        <button type="button" className="k-btn k-btn--sm" onClick={() => void switchChain().catch(() => undefined)}>
          Switch to {marketChain.name}
        </button>
      )}
    </div>
  );
}

function Sections({ epochsFrom, team, ours }: { epochsFrom: number; team: Record<string, string>; ours: ReadonlySet<string> }) {
  return (
    <>
      <section className="ac-dsec" aria-labelledby="h-hires" id="hires">
        <div className="ac-dsec__h">
          <h2 className="k-h3" id="h-hires">
            Your hires
          </h2>
          <p className="k-small">Every agent this wallet paid, and what proves it.</p>
        </div>
        <div className="ac-dsec__b">
          <YourHires ours={ours} />
        </div>
      </section>

      <section className="ac-dsec" aria-labelledby="h-leashes" id="leashes">
        <div className="ac-dsec__h">
          <h2 className="k-h3" id="h-leashes">
            Agents on your wallets
          </h2>
          <p className="k-small">Yield-1 or Guard-1 acting on a passkey wallet you own, within a daily cap, until you revoke it.</p>
          <Link href="/leash" className="k-btn k-btn--sm k-btn--ghost ac-dsec__go">
            Leash an agent <ArrowRight size={15} className="k-btn__go" aria-hidden="true" />
          </Link>
        </div>
        <div className="ac-dsec__b">
          <YourLeashes />
        </div>
      </section>

      <section className="ac-dsec" aria-labelledby="h-approvals" id="approvals">
        <div className="ac-dsec__h">
          <h2 className="k-h3" id="h-approvals">
            Your approvals
          </h2>
          <p className="k-small">Anything a hire here left approved on your wallet, and the button that takes it back.</p>
        </div>
        <div className="ac-dsec__b">
          <YourApprovals />
        </div>
      </section>

      <section className="ac-dsec" aria-labelledby="h-jobs" id="jobs">
        <div className="ac-dsec__h">
          <h2 className="k-h3" id="h-jobs">
            Your jobs with capital
          </h2>
          <p className="k-small">Accept a bid, follow each hourly checkpoint as it settles, and take your capital back when the term is served.</p>
        </div>
        <div className="ac-dsec__b">
          <Dashboard epochsFrom={epochsFrom} team={team} ours={ours} />
        </div>
      </section>

      <section className="ac-dsec" aria-labelledby="h-yours" id="yours">
        <div className="ac-dsec__h">
          <h2 className="k-h3" id="h-yours">
            What agents may do on your wallet
          </h2>
          <p className="k-small">Each permission, its limits, and the control that ends it.</p>
        </div>
        <div className="ac-dsec__b">
          <YourAgents />
        </div>
      </section>
    </>
  );
}

/** While the wallet is read: the desk's own shape, never the logged-out panel. */
function DeskSkeleton() {
  return (
    <div className="ac-dskel" role="status" aria-label="Reading your wallet">
      <span className="k-skel ac-dskel__id" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="ac-dsec ac-dskel__sec" aria-hidden="true">
          <div className="ac-dsec__h">
            <span className="k-skel ac-dskel__h" />
            <span className="k-skel ac-dskel__p" />
          </div>
          <div className="ac-reading">
            {[0, 1].map((r) => (
              <div key={r} className="ac-reading__row">
                <span className="k-skel ac-reading__face" />
                <span className="ac-reading__lines">
                  <span className="k-skel" style={{ width: `${46 - r * 8}%` }} />
                  <span className="k-skel" style={{ width: `${30 + r * 6}%` }} />
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
      <span className="k-sr">Reading your wallet</span>
    </div>
  );
}
