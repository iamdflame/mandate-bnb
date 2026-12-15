"use client";

import Link from "next/link";
import OpenInWallet from "@/components/x/OpenInWallet";
import { PasskeyPanel, PasskeyStart } from "@/components/x/Passkey";
import { useEffect, useRef, useState } from "react";
import { useWallet, fmtBnb } from "@/lib/chain/wallet";
import { marketChain } from "@/lib/chain/market";
import { chainName, ownHires } from "@/lib/view/desk";
import { readLastWallet } from "@/lib/identity/browser";
import WalletComingBack from "@/components/x/WalletComingBack";

/*
  What this button last showed connected, kept for the page's life. A page
  that streams in draws its header again (each page renders its own shell),
  and a new button used to flick back to "Reconnecting" for a moment after
  the wallet had answered; it shows this until its own reading arrives.
*/
let shownLast: { address: string; balance: string } | null = null;

/**
 * The wallet control, in the header, on every page.
 *
 * Disconnected, it says what to do next: get a wallet, or connect one.
 * Connected, it is a button that opens a small panel with the full address,
 * the network and balance, the way to this wallet's desk, a way to switch
 * network when needed, and a way to disconnect. It used to be a label with
 * nothing behind it, so a person who had connected had no way to stop the
 * site reading their wallet. A wallet connected here before shows its
 * address while it answers again (WalletComingBack).
 *
 * The panel is a native disclosure, so it opens with scripting off; with
 * scripting on it also closes on an outside click and on Escape.
 */
export default function WalletButton() {
  const { address, ready, available, chainId, balanceWei, reconnecting, connect, connectError, switchChain, disconnect } = useWallet();
  // This button loads after the page (WalletSlot, no server render), so the browser's own storage is there to read at once.
  const [last, setLast] = useState<string | null>(() => readLastWallet());
  useEffect(() => setLast(readLastWallet()), [reconnecting]);
  // The first frame, before the wallet hook has started bringing a wallet back, counts as bringing it back.
  const [first, setFirst] = useState(true);
  useEffect(() => setFirst(false), []);
  const ref = useRef<HTMLDetailsElement>(null);
  const [copied, setCopied] = useState(false);
  /*
    This wallet's own hires, from the record the desk lists them from, read
    when the panel opens. It used to show the closed Set and Earn campaign's
    count, "0 different agents hired" for a wallet with 24 hires (13 Dec). A
    record read in part (the API answers 503) is not a count, so the line
    falls back to words rather than a smaller number.
  */
  const [hires, setHires] = useState<{ of: string; n: number } | null>(null);
  const readHires = () => {
    if (!address) return;
    const of = address.toLowerCase();
    fetch(`/api/v1/wallets/${address}/hires`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setHires(j?.ok ? { of, n: ownHires((j.data?.hires ?? []) as { sponsored: boolean }[]).length } : null))
      .catch(() => setHires(null));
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
  if (!address && last && (reconnecting || first)) return <WalletComingBack address={last} balance={shownLast && shownLast.address.toLowerCase() === last.toLowerCase() ? shownLast.balance : undefined} />;

  if (!available) {
    return (
      <details className="k-wallet" ref={ref}>
        {/* A secondary button: each page keeps its one primary for its own action (13 Dec). */}
        <summary className="k-btn k-btn--sm k-wallet__go">Connect wallet</summary>
        <div className="k-wallet__panel">
          <p className="k-label">No wallet found</p>
          <p className="k-small">
            This browser has no wallet extension. You can browse, compare and even try some agents for free without one. You only need a wallet at the moment you pay.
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
      <span className="k-wallet__conn">
        <button className="k-btn k-btn--sm k-wallet__go" onClick={() => void connect().catch(() => undefined)} type="button">
          Connect wallet
        </button>
        {/* A press that came to nothing says why, where it was pressed: it used to fail in silence. */}
        {connectError ? (
          <span className="k-wallet__err" role="alert">
            {connectError}
          </span>
        ) : null}
      </span>
    );
  }

  const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
  // Remembered for a header drawn again a moment from now (shownLast, above). Only a right-network reading: the chip shows its balance then.
  if (ready) shownLast = { address, balance: `${fmtBnb(balanceWei)} BNB` };
  const explorer = marketChain.blockExplorers?.default?.url ?? "https://bscscan.com";
  const count = hires && hires.of === address.toLowerCase() ? hires.n : null;
  const close = () => {
    if (ref.current) ref.current.open = false;
  };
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
    <details className="k-wallet" ref={ref} onToggle={(e) => (e.currentTarget.open ? readHires() : undefined)}>
      {/* Named by what it shows, with the rest said only to a screen reader (WCAG 2.5.3, label in name). */}
      <summary className={`k-btn k-btn--sm k-wallet__chip${ready ? "" : " k-wallet__chip--warn"}`}>
        <span className={`k-dot ${ready ? "k-dot--live" : "k-dot--warn"}`} aria-hidden="true" />
        <span className="k-sr">Wallet </span>
        <span className="k-mono">{short}</span>
        <span className="k-wallet__bal">{ready ? ` ${fmtBnb(balanceWei)} BNB` : " wrong network"}</span>
        <span className="k-sr">. Open the wallet menu</span>
      </summary>

      <div className="k-wallet__panel">
        <p className="k-label">Connected wallet</p>
        <p className="k-mono k-wallet__addr">{address}</p>
        <div className="k-wallet__row">
          <button type="button" className="k-btn k-btn--sm" onClick={() => void copy()}>
            {copied ? "Copied" : "Copy address"}
          </button>
          <a className="k-btn k-btn--sm" href={`${explorer}/address/${address}`} target="_blank" rel="noreferrer">
            View on BscScan
          </a>
        </div>

        <dl className="k-wallet__facts">
          <div>
            <dt>Network</dt>
            <dd>{ready ? marketChain.name : chainName(chainId)}</dd>
          </div>
          <div>
            <dt>Balance</dt>
            <dd>{ready ? `${fmtBnb(balanceWei)} BNB` : `Read once you switch to ${marketChain.name}`}</dd>
          </div>
        </dl>

        <Link className="k-wallet__desk" href="/app" onClick={close}>
          <span className="k-wallet__desk-t">Your desk</span>
          <span className="k-small">
            {count === null ? "Your hires, leashes, approvals and jobs" : count === 0 ? "No hires from this wallet yet" : `${count} ${count === 1 ? "hire" : "hires"} from this wallet`}
          </span>
        </Link>

        {!ready ? (
          <button type="button" className="k-btn k-btn--sm k-btn--primary k-btn--block" onClick={() => void switchChain().catch(() => undefined)}>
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
        <p className="k-small">Disconnecting stops this site reading your wallet. It does not move funds or cancel anything you have signed.</p>
      </div>
    </details>
  );
}
