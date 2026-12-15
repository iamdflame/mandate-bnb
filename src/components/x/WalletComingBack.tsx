"use client";

/**
 * A wallet this browser connected before, while it answers again: its
 * address with a turning mark, the way the best wallets' buttons do it, never
 * "Connect wallet" beside "Your desk" (R1b rank 44). With `balance`, the
 * header was rebuilt a moment after showing this wallet connected (a page
 * streaming in draws its header again), so it shows what it showed then
 * rather than flicking back.
 */
export default function WalletComingBack({ address, balance }: { address: string; balance?: string }) {
  const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
  return (
    <span className="k-wallet__conn">
      <span className={`k-btn k-btn--sm k-wallet__chip${balance ? "" : " k-wallet__chip--back"}`} role="status" aria-label={balance ? `Wallet ${short}` : `Reconnecting wallet ${short}`}>
        {balance ? <span className="k-dot k-dot--live" aria-hidden="true" /> : <span className="k-wallet__spin" aria-hidden="true" />}
        <span className="k-mono">{short}</span>
        <span className="k-wallet__bal">{balance ?? "Reconnecting"}</span>
      </span>
    </span>
  );
}

/**
 * What stands in while the wallet button loads, the same on the server and
 * in the browser: both Connect and the wallet coming back, and a line in the
 * page's head (WALLET_BACK_SCRIPT) shows the right one before anything
 * paints. A returning visitor never sees "Connect wallet" first.
 */
export function WalletWaiting() {
  return (
    <span className="k-wallet__conn">
      <button className="k-btn k-btn--sm k-wallet__go k-wallet__wait-go" type="button" aria-busy="true">
        Connect wallet
      </button>
      <span className="k-btn k-btn--sm k-wallet__chip k-wallet__chip--back k-wallet__wait-back" role="status" aria-label="Reconnecting your wallet">
        <span className="k-wallet__spin" aria-hidden="true" />
        <span className="k-mono k-wallet__back-addr" />
        <span className="k-wallet__bal">Reconnecting</span>
      </span>
    </span>
  );
}

/**
 * Run in the page's head, before paint: marks a returning wallet on <html>
 * and puts its short address where the stand-in can show it. Reads the same
 * key lib/identity/browser keeps (cleared on disconnect).
 */
export const WALLET_BACK_SCRIPT = `try{var w=localStorage.getItem("mandate:last-wallet");if(w&&/^0x[0-9a-fA-F]{40}$/.test(w)){var d=document.documentElement;d.dataset.walletBack="1";d.style.setProperty("--k-wallet-back",JSON.stringify(w.slice(0,6)+"\\u2026"+w.slice(-4)))}}catch(e){}`;
