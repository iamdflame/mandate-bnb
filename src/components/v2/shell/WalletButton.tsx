"use client";

import OpenInWallet from "@/components/x/OpenInWallet";
import { PasskeyPanel, PasskeyStart } from "@/components/x/Passkey";
import { useEffect, useRef, useState } from "react";
import { useWallet, fmtBnb } from "@/lib/chain/wallet";
import { marketChain } from "@/lib/chain/market";

/**
 * The wallet control, in the header, on every page.
 *
 * Disconnected, it says what to do next: get a wallet, or connect one.
 * Connected, it is a button that opens a small panel with the full address,
 * the network and balance, a way to switch network when needed, and a way to
 * disconnect. It used to be a label with nothing behind it, so a person who
 * had connected had no way to stop the site reading their wallet.
 *
 * The panel is a native disclosure, so it opens with scripting off; with
 * scripting on it also closes on an outside click and on Escape.
 */
/** The network a wallet is on, in words a person recognises. */
const CHAINS: Record<number, string> = { 1: "Ethereum", 10: "OP Mainnet", 97: "BNB testnet", 137: "Polygon", 204: "opBNB", 8453: "Base", 42161: "Arbitrum" };
const chainName = (id: number | null) => (id === null ? "Unknown network" : `${CHAINS[id] ?? "Another network"}, chain ${id}`);

export default function WalletButton() {
  const { address, ready, available, chainId, balanceWei, connect, connectError, switchChain, disconnect } = useWallet();
  const ref = useRef<HTMLDetailsElement>(null);
  const [copied, setCopied] = useState(false);
  // Set and Earn, as far as the chain shows it: different agents this wallet hired here and on other marketplaces. Read when the panel opens.
  const [quest, setQuest] = useState<{ hires: number; of: number } | null>(null);
  const readQuest = () => {
    if (!address) return;
    fetch(`/api/v1/quest/${address}`, { cache: "no-store" })
      .then((r) => r.json())
      // A partial answer (503) keeps the last count rather than showing none.
      .then((j) => (j?.ok ? setQuest({ hires: Number(j?.data?.across?.agents ?? j?.data?.here?.hires ?? 0), of: Number(j?.data?.campaign?.hires ?? 3) }) : undefined))
      .catch(() => undefined);
  };

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const el = ref.current;
      if (el?.open && !el.contains(e.target as Node)) el.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      const el = ref.current;
      if (e.key === "Escape" && el?.open) {
        el.open = false;
        el.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  /*
    Always "Connect wallet". It used to say "Get a wallet" whenever the browser
    had none, which is true and reads like a sign on a locked door. Now the
    same button explains, in place, that no wallet was found and that nothing
    on the site needs one until the moment you pay.
  */
  if (!available) {
    return (
      <details className="m-wallet" ref={ref}>
        <summary className="k-btn k-btn--sm k-btn--primary">Connect wallet</summary>
        <div className="m-wallet__panel">
          <p className="m-label">No wallet found</p>
          <p className="m-small">
            This browser has no wallet extension. You can browse, compare and even try some agents for free without
            one. You only need a wallet at the moment you pay.
          </p>
          <PasskeyStart />
          <OpenInWallet label="On a phone? Open this page in your wallet app" />
          <a className="k-btn k-btn--sm k-btn--block k-btn--ghost" href="https://www.bnbchain.org/en/wallets" target="_blank" rel="noreferrer">
            Get a BNB Smart Chain wallet
          </a>
        </div>
      </details>
    );
  }

  if (!address) {
    return (
      <span className="x-conn">
        <button className="k-btn k-btn--sm k-btn--primary" onClick={() => void connect().catch(() => undefined)} type="button">
          Connect wallet
        </button>
        {/* A press that came to nothing says why, where it was pressed: it used to fail in silence. */}
        {connectError ? (
          <span className="x-conn__err" role="alert">
            {connectError}
          </span>
        ) : null}
      </span>
    );
  }

  const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
  const explorer = marketChain.blockExplorers?.default?.url ?? "https://bscscan.com";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* The clipboard is blocked here; the address is on screen to select. */
    }
  };

  return (
    <details className="m-wallet" ref={ref} onToggle={(e) => (e.currentTarget.open ? readQuest() : undefined)}>
      <summary
        className={`k-btn k-btn--sm m-wallet__chip${ready ? "" : " m-wallet__chip--warn"}`}
        aria-label={`Wallet ${short}${ready ? "" : ", wrong network"}. Open the wallet menu`}
      >
        <span className={`m-dot ${ready ? "m-dot--live" : "m-dot--cold"}`} />
        <span className="m-mono">{short}</span>
        <span className="m-hide-sm m-note" style={{ color: "inherit" }}>
          {ready ? `${fmtBnb(balanceWei)} BNB` : "wrong network"}
        </span>
      </summary>

      <div className="m-wallet__panel">
        <p className="m-label">Connected wallet</p>
        <p className="m-mono m-wallet__addr">{address}</p>
        <div className="m-wallet__row">
          <button type="button" className="k-btn k-btn--sm" onClick={() => void copy()}>
            {copied ? "Copied" : "Copy address"}
          </button>
          <a className="k-btn k-btn--sm" href={`${explorer}/address/${address}`} target="_blank" rel="noreferrer">
            View on BscScan
          </a>
        </div>

        <dl className="m-wallet__facts">
          <div>
            <dt>Network</dt>
            <dd>{ready ? marketChain.name : chainName(chainId)}</dd>
          </div>
          <div>
            <dt>Balance</dt>
            <dd>{ready ? `${fmtBnb(balanceWei)} BNB` : `Read once you switch to ${marketChain.name}`}</dd>
          </div>
        </dl>

        {/* Set and Earn closed on 5 Nov: what is left to show is this wallet's own hires, on the desk. */}
        <a className="m-wallet__quest" href="/desk">
          <span className="m-label">Your hires</span>
          <span>{quest ? `${quest.hires} different ${quest.hires === 1 ? "agent" : "agents"} hired` : "See them on your desk"}</span>
        </a>

        {!ready ? (
          <button
            type="button"
            className="k-btn k-btn--sm k-btn--primary k-btn--block"
            onClick={() => void switchChain().catch(() => undefined)}
          >
            Switch to {marketChain.name}
          </button>
        ) : null}

        <PasskeyPanel address={address} chainId={chainId} />

        <button
          type="button"
          className="k-btn k-btn--sm k-btn--block"
          onClick={() => {
            if (ref.current) ref.current.open = false;
            void disconnect();
          }}
        >
          Disconnect
        </button>
        <p className="m-note">
          Disconnecting stops this site reading your wallet. It does not move funds or cancel anything you have signed.
        </p>
      </div>
    </details>
  );
}
