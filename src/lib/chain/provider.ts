/**
 * The wallet this tab talks to, once, for every caller.
 *
 * A person can come in through a browser extension (MetaMask, Binance
 * Wallet, Trust, OKX, Rabby), through WalletConnect from a phone wallet, or
 * with our passkey wallet. Each ends as one EIP-1193 provider. Everything
 * that reads accounts, switches chains or sends a transaction asks
 * `activeProvider()`, never `window.ethereum` directly. An extension can lock
 * `window.ethereum` to itself, and a person who chose WalletConnect on a
 * laptop with MetaMask installed would otherwise sign in MetaMask.
 */

import type { EIP1193Provider } from "viem";

export const PROVIDER_EVENT = "mandate:provider";

let chosen: EIP1193Provider | null = null;

/** Makes a chosen wallet the one this tab talks to; null hands back to the browser's own. */
export function setActiveProvider(p: EIP1193Provider | null): void {
  chosen = p;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PROVIDER_EVENT));
}

/** The wallet this tab talks to: the one chosen here, else the browser's own (an extension, or the passkey wallet). */
export function activeProvider(): EIP1193Provider | undefined {
  if (chosen) return chosen;
  return typeof window !== "undefined" ? window.ethereum : undefined;
}

/** Whether a wallet was chosen in this tab (as opposed to whatever the browser injected). */
export const hasChosenProvider = (): boolean => chosen !== null;
