"use client";

/**
 * The wallet list, loaded only when someone presses Connect (thirdweb's
 * connect kit, about 300 KB, stays out of every page until then).
 *
 * Binance Wallet first (its extension, or the Binance app by QR code), then
 * the other wallets people on BNB Chain use, and WalletConnect for any phone
 * wallet. Whatever they choose becomes one EIP-1193 provider and the wallet
 * this tab talks to (lib/chain/provider), so hiring, leashing and revoking
 * work the same through every one of them.
 */

import { createRoot } from "react-dom/client";
import { useEffect, useRef } from "react";
import type { EIP1193Provider } from "viem";
import { createThirdwebClient, defineChain, type ThirdwebClient } from "thirdweb";
import { autoConnect, createWallet, EIP1193, walletConnect, type Wallet } from "thirdweb/wallets";
import { darkTheme, ThirdwebProvider, useConnectModal } from "thirdweb/react";
import { marketChain } from "@/lib/chain/market";
import { SITE } from "@/lib/site";

const CLIENT_ID = process.env.NEXT_PUBLIC_THIRDWEB_CLIENT_ID ?? "";

let client: ThirdwebClient | null = null;
const clientOf = () => (client ??= createThirdwebClient({ clientId: CLIENT_ID }));
const chain = () => defineChain(marketChain.id);

/** The wallets offered, in this order. */
const walletsOf = () => [
  createWallet("com.binance.wallet"),
  createWallet("io.metamask"),
  createWallet("com.trustwallet.app"),
  createWallet("com.okex.wallet"),
  createWallet("io.rabby"),
  walletConnect(),
];

const APP = {
  name: "Mandate",
  url: SITE,
  description: "Hire AI agents on BNB Chain that answered our call in the last day, and watch them work.",
  logoUrl: `${SITE}/icon.svg`,
};

const THEME = darkTheme({
  fontFamily: "var(--f-sans, Inter, system-ui, sans-serif)",
  colors: {
    modalBg: "#101211",
    borderColor: "rgba(236, 238, 237, 0.12)",
    separatorLine: "rgba(236, 238, 237, 0.08)",
    secondaryText: "#adb5b2",
    primaryText: "#eceeed",
    accentText: "#2dd4a4",
    accentButtonBg: "#13b98a",
    accentButtonText: "#06140f",
    primaryButtonBg: "#13b98a",
    primaryButtonText: "#06140f",
    secondaryButtonBg: "#202221",
    secondaryButtonHoverBg: "#272a29",
    connectedButtonBg: "#171918",
    tertiaryBg: "#171918",
    skeletonBg: "#202221",
    selectedTextBg: "#13b98a",
    selectedTextColor: "#06140f",
  },
});

/** Whether the connect kit can run here: it needs our thirdweb client id. */
export const pickerAvailable = (): boolean => CLIENT_ID.length > 0;

let current: Wallet | null = null;

function Opener({ done }: { done: (r: { wallet: Wallet } | { error: unknown }) => void }) {
  const { connect } = useConnectModal();
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    connect({
      client: clientOf(),
      wallets: walletsOf(),
      chain: chain(),
      size: "compact",
      theme: THEME,
      title: "Connect a wallet",
      showThirdwebBranding: false,
      appMetadata: APP,
      termsOfServiceUrl: `${SITE}/terms`,
      privacyPolicyUrl: `${SITE}/privacy`,
    }).then(
      (wallet) => done({ wallet }),
      (error) => done({ error }),
    );
  }, [connect, done]);
  return null;
}

/**
 * The kit's dialog opens with focus on Close, its last control, and Tab does
 * not wrap: a keyboard stayed on Close and never reached a wallet (R1b rank 3,
 * confirmed 15 Dec by pressing Tab ten times). While the list is open, focus
 * starts on the first wallet and Tab wraps both ways inside the dialog. The
 * ring itself is in shell.css (.tw-modal). Returns the cleanup.
 */
function keyboardWay(): () => void {
  const dialog = () => document.querySelector<HTMLElement>(".tw-modal[role='dialog']");
  const stops = (d: HTMLElement) =>
    [...d.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter(
      (e) => !(e as HTMLButtonElement).disabled && e.getAttribute("aria-hidden") !== "true" && (e.offsetWidth > 0 || e.offsetHeight > 0),
    );
  let placed = false;
  const place = () => {
    const d = dialog();
    if (!d || placed) return;
    const all = stops(d);
    const first = all.find((e) => !/^close$/i.test((e.getAttribute("aria-label") ?? e.textContent ?? "").trim()));
    if (!first) return;
    placed = true;
    // Only off the Close button the kit put it on: never away from a control the person already chose.
    const at = document.activeElement as HTMLElement | null;
    if (!at || at === document.body || /^close$/i.test((at.getAttribute("aria-label") ?? at.textContent ?? "").trim())) first.focus();
  };
  const seen = new MutationObserver(place);
  seen.observe(document.body, { childList: true, subtree: true });
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
    const d = dialog();
    if (!d) return;
    const all = stops(d);
    if (!all.length) return;
    const i = all.indexOf(document.activeElement as HTMLElement);
    const next = e.shiftKey ? (i <= 0 ? all[all.length - 1] : all[i - 1]) : i === -1 || i === all.length - 1 ? all[0] : all[i + 1];
    e.preventDefault();
    e.stopPropagation();
    next!.focus();
  };
  document.addEventListener("keydown", onKey, true);
  return () => {
    seen.disconnect();
    document.removeEventListener("keydown", onKey, true);
  };
}

function providerOf(wallet: Wallet): EIP1193Provider {
  return EIP1193.toProvider({ wallet, chain: chain(), client: clientOf() }) as unknown as EIP1193Provider;
}

/**
 * Opens the wallet list and resolves with the chosen wallet as a provider.
 * Rejects when the person closes the list without choosing.
 */
export function pick(): Promise<{ provider: EIP1193Provider; walletId: string }> {
  return new Promise((resolve, reject) => {
    const host = document.createElement("div");
    host.setAttribute("data-wallet-picker", "");
    document.body.appendChild(host);
    const root = createRoot(host);
    const unkey = keyboardWay();
    // The control that opened the list gets focus back when it closes (the kit opens it from code, so nothing else returns it).
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const done = (r: { wallet: Wallet } | { error: unknown }) => {
      unkey();
      // Let the modal close before the tree that holds it goes.
      window.setTimeout(() => {
        root.unmount();
        host.remove();
        if (opener?.isConnected && (document.activeElement === document.body || !document.activeElement)) opener.focus();
      }, 0);
      if ("wallet" in r) {
        current = r.wallet;
        resolve({ provider: providerOf(r.wallet), walletId: r.wallet.id });
      } else {
        reject(new Error("You closed the wallet list without choosing a wallet."));
      }
    };
    root.render(
      <ThirdwebProvider>
        <Opener done={done} />
      </ThirdwebProvider>,
    );
  });
}

/**
 * Reconnects, without asking, a wallet chosen here on an earlier visit (a
 * WalletConnect session, or an extension picked from the list). Null when
 * there is none to bring back.
 */
export async function restore(via?: string | null): Promise<{ provider: EIP1193Provider; walletId: string } | null> {
  let found: Wallet | null = null;
  // The list also offers wallets beyond our six ("All wallets"): the one picked last time is brought back whatever it is (13 Dec).
  const wallets: Wallet[] = walletsOf();
  if (via && !wallets.some((w) => w.id === via)) {
    try {
      wallets.push(createWallet(via as Parameters<typeof createWallet>[0]));
    } catch {
      /* an id the kit no longer knows: the six stand */
    }
  }
  const ok = await autoConnect({ client: clientOf(), wallets, chain: chain(), appMetadata: APP, onConnect: (w) => (found = w) }).catch(() => false);
  if (!ok || !found) return null;
  current = found;
  return { provider: providerOf(found), walletId: (found as Wallet).id };
}

/** Ends the session with the chosen wallet (a WalletConnect session is closed on the phone too). */
export async function release(): Promise<void> {
  const w = current;
  current = null;
  await w?.disconnect().catch(() => undefined);
}
