"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, KeyRound, LogOut, Settings } from "lucide-react";
import { useIdentity } from "@/lib/identity/useIdentity";
import { forgetWatched } from "@/lib/identity/browser";
import { shortAddress } from "@/lib/identity/resolve";
import { marketChain } from "@/lib/chain/market";
import { bnbText } from "@/lib/view/desk";
import WaysIn from "./WaysIn";
import { Addr } from "./parts";
import { DEMO_ADDRESS } from "@/lib/demo-address";

const KIND_WORD = { wallet: "Connected", passkey: "Passkey wallet", watch: "Watching", none: "" } as const;

/**
 * Who the app is showing, top right: the address and how it is known, and
 * the three ways in for someone not yet known (connect, a passkey wallet,
 * or just paste an address to watch). Watching needs no signature: the app
 * shows public chain data; acting asks the wallet itself.
 */
export default function WalletChip() {
  const id = useIdentity();
  const ref = useRef<HTMLDetailsElement>(null);
  const [copied, setCopied] = useState(false);

  // Close on a click elsewhere or Escape.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) ref.current.open = false;
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  // Nobody known yet while a wallet answers: a placeholder the size of the chip. Someone known keeps their chip, marked reconnecting.
  if (id.phase === "checking" && !id.address) {
    return <span className="ap-skel" style={{ width: 132, height: 38, borderRadius: 999 }} aria-label="Reconnecting your wallet" />;
  }

  if (!id.address) {
    return (
      <details className="ap-chip" ref={ref}>
        <summary className="k-btn k-btn--sm">Connect</summary>
        <div className="ap-chip__panel" role="dialog" aria-label="Connect or watch a wallet">
          <p className="ap-card__h">Open your desk</p>
          <p className="ap-src">Your agents, money and permissions, read from the chain. Nothing is signed to look.</p>
          <WaysIn idPrefix="ap-chip" onDone={() => ref.current && (ref.current.open = false)} />
        </div>
      </details>
    );
  }

  const address = id.address;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* the address stays selectable in the panel */
    }
  };
  const demo = address.toLowerCase() === DEMO_ADDRESS.toLowerCase();
  // A wallet remembered from an earlier visit: being brought back, or not connected in this tab (it answered nothing).
  const reconnecting = id.kind === "wallet" && !id.canSign && id.phase === "checking";
  const away = id.kind === "wallet" && !id.canSign && !reconnecting;
  const wrongChain = id.kind !== "watch" && id.wallet?.address && id.wallet.chainId !== null && id.wallet.chainId !== marketChain.id;

  return (
    <details className="ap-chip" ref={ref}>
      {/* Named by what it shows, the state said only to a screen reader (WCAG 2.5.3: the full address in the name did not contain the short one on screen). */}
      <summary>
        <span className="k-sr">{demo ? "Watching " : reconnecting ? "Reconnecting " : away ? "Not connected in this tab, " : `${KIND_WORD[id.kind]} `}</span>
        {reconnecting ? (
          <span className="ap-chip__spin" aria-hidden="true" />
        ) : (
          <span className="ap-chip__dot" data-kind={demo ? "demo" : away ? "away" : id.kind} aria-hidden="true" />
        )}
        {/* Our demo account is one unmistakable state: named, never shown as if it were the visitor's own wallet. */}
        {demo ? <span>Demo account</span> : <span className="k-mono">{shortAddress(address)}</span>}
      </summary>
      <div className="ap-chip__panel" role="dialog" aria-label="Your wallet">
        <p className="ap-chip__row">
          <span>{demo ? "Our demo account, view only" : reconnecting ? "Reconnecting" : away ? "Not connected in this tab" : KIND_WORD[id.kind]}</span>
          <span>{marketChain.name}</span>
        </p>
        <p className="ap-chip__addr">
          <Addr address={address} />
        </p>
        {id.kind !== "watch" && id.wallet?.address ? <p className="ap-chip__row"><span>Balance</span><span className="ap-val">{id.wallet.balanceWei === null ? "not read" : bnbText(id.wallet.balanceWei)}</span></p> : null}
        {id.kind === "watch" ? (
          <p className="ap-src">View only. To act for this wallet, connect it.</p>
        ) : reconnecting ? (
          <p className="ap-src">Bringing back the wallet you connected last time. Everything shows meanwhile.</p>
        ) : away ? (
          <>
            <p className="ap-src">Everything shows. To act, connect it again.</p>
            <button type="button" className="k-btn k-btn--primary k-btn--block" onClick={() => void id.wallet.connect().catch(() => undefined)}>
              Connect
            </button>
            {id.wallet?.connectError ? (
              <p className="ap-src" role="alert">
                {id.wallet.connectError}
              </p>
            ) : null}
          </>
        ) : !id.canSign ? (
          <p className="ap-src">View only until you unlock it with its passkey, which you are asked for when you act.</p>
        ) : null}
        {wrongChain ? (
          <button type="button" className="k-btn k-btn--primary k-btn--block" onClick={() => void id.wallet.switchChain().catch(() => undefined)}>
            Switch to {marketChain.name}
          </button>
        ) : null}
        <nav className="ap-chip__go" aria-label="Your wallet's places">
          <Link href="/app/permissions" className="ap-chip__link" onClick={() => ref.current && (ref.current.open = false)}>
            <KeyRound size={16} aria-hidden="true" /> Permissions
          </Link>
          <Link href="/app/settings" className="ap-chip__link" onClick={() => ref.current && (ref.current.open = false)}>
            <Settings size={16} aria-hidden="true" /> Settings
          </Link>
        </nav>
        <div className="k-row" style={{ ["--gap" as string]: "8px" }}>
          <button type="button" className="k-btn k-btn--sm" onClick={() => void copy()}>
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copied ? "Copied" : "Copy"}
          </button>
          <a className="k-btn k-btn--sm k-btn--ghost" href={`https://bscscan.com/address/${address}`} target="_blank" rel="noreferrer">
            BscScan <ExternalLink size={14} aria-hidden="true" />
          </a>
          {id.kind === "watch" ? (
            <button type="button" className="k-btn k-btn--sm k-btn--ghost" onClick={forgetWatched}>
              Stop watching
            </button>
          ) : id.wallet?.address || id.kind === "wallet" ? (
            <button type="button" className="k-btn k-btn--sm k-btn--ghost" onClick={() => void id.wallet.disconnect()}>
              <LogOut size={15} aria-hidden="true" /> Disconnect
            </button>
          ) : null}
        </div>
      </div>
    </details>
  );
}
