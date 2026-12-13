/**
 * The browser half of identity: the hint cookie and the watched address.
 *
 * Kept free of React so the wallet hook (lib/chain/wallet) can note a
 * connection the moment it happens, wherever on the site it happens, and the
 * app finds the person already known when they open it.
 */

import { IDENTITY_COOKIE, identityCookieValue, isAddress, parseIdentityCookie, type Identity } from "./resolve";

const YEAR = 365 * 24 * 3600;
const WATCH_KEY = "mandate:watch";
/** The wallet this browser last connected: the desk stays its own, view only, until the wallet answers or the person disconnects. */
const LAST_WALLET_KEY = "mandate:last-wallet";

/** The wallet this browser last connected, if it has not disconnected since. */
export function readLastWallet(): `0x${string}` | null {
  try {
    const v = window.localStorage.getItem(LAST_WALLET_KEY);
    return isAddress(v) ? v : null;
  } catch {
    return null;
  }
}

/** Writes the hint, or clears it for nobody. Never throws: the hint is a convenience. */
export function writeIdentityCookie(id: Identity): void {
  try {
    const value = identityCookieValue(id);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = value
      ? `${IDENTITY_COOKIE}=${value}; Path=/; Max-Age=${YEAR}; SameSite=Lax${secure}`
      : `${IDENTITY_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  } catch {
    /* blocked cookies: the app still works, it just starts from the browser's own reading */
  }
}

/** The hint as this browser holds it. */
export function readIdentityCookie(): Identity {
  try {
    const m = document.cookie.split("; ").find((c) => c.startsWith(`${IDENTITY_COOKIE}=`));
    return parseIdentityCookie(m ? decodeURIComponent(m.slice(IDENTITY_COOKIE.length + 1)) : null);
  } catch {
    return parseIdentityCookie(null);
  }
}

/**
 * A wallet connected or disconnected somewhere on the site. A connection
 * always wins; a disconnect clears the hint only if it named that wallet,
 * so a watched address survives a wallet coming and going.
 */
export function noteWallet(address: string | null): void {
  if (address && isAddress(address)) {
    try {
      window.localStorage.setItem(LAST_WALLET_KEY, address);
    } catch {
      /* private window: the cookie still carries it this visit */
    }
    writeIdentityCookie({ address, kind: "wallet", canSign: true });
    window.dispatchEvent(new Event("mandate:identity"));
    return;
  }
  // A disconnect is the only thing that forgets the wallet.
  try {
    window.localStorage.removeItem(LAST_WALLET_KEY);
  } catch {
    /* nothing kept */
  }
  const current = readIdentityCookie();
  if (current.kind === "wallet") {
    const watched = readWatched();
    writeIdentityCookie(watched ? { address: watched, kind: "watch", canSign: false } : { address: null, kind: "none", canSign: false });
    window.dispatchEvent(new Event("mandate:identity"));
  }
}

/** The address this browser watches, if one was pasted. */
export function readWatched(): `0x${string}` | null {
  try {
    const v = window.localStorage.getItem(WATCH_KEY);
    return isAddress(v) ? v : null;
  } catch {
    return null;
  }
}

/** Watch an address: view its agents, funds and permissions without connecting anything. */
export function setWatched(address: string): boolean {
  if (!isAddress(address)) return false;
  try {
    window.localStorage.setItem(WATCH_KEY, address);
  } catch {
    /* private window: the watch lasts this visit through the cookie */
  }
  if (readIdentityCookie().kind !== "wallet") writeIdentityCookie({ address, kind: "watch", canSign: false });
  window.dispatchEvent(new Event("mandate:identity"));
  return true;
}

export function forgetWatched(): void {
  try {
    window.localStorage.removeItem(WATCH_KEY);
  } catch {
    /* nothing kept */
  }
  if (readIdentityCookie().kind === "watch") writeIdentityCookie({ address: null, kind: "none", canSign: false });
  window.dispatchEvent(new Event("mandate:identity"));
}
