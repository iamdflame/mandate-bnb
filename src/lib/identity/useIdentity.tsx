"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { hasConnectedBefore, useWallet } from "@/lib/chain/wallet";
import { remembered } from "@/lib/passkey/webauthn";
import { readIdentityCookie, readLastWallet, readWatched, writeIdentityCookie } from "./browser";
import { NOBODY, resolveIdentity, type Identity } from "./resolve";

export type AppWallet = ReturnType<typeof useWallet>;

export interface AppIdentity extends Identity {
  /**
   * checking: a returning person whose wallet has not answered yet; the app
   * shows skeletons, never a logged-out gate. ready: the answer is in.
   */
  phase: "checking" | "ready";
  /** The one wallet reading the whole app shares (each useWallet call holds its own state). */
  wallet: AppWallet;
}

const Ctx = createContext<AppIdentity | null>(null);

/** How long a remembered wallet is given to answer before the app stops waiting for it. */
const SETTLE_MS = 15_000;

/**
 * Reads the wallet once for the whole app and resolves who is using it
 * (lib/identity/resolve). The server's first render came from the hint
 * cookie (`initial`), so the address and the sections' skeletons are already
 * in place; this confirms or corrects it in the browser.
 */
export function IdentityProvider({ initial, children }: { initial: Identity; children: ReactNode }) {
  const wallet = useWallet();
  const [passkey, setPasskey] = useState<string | null>(null);
  const [watched, setWatchedState] = useState<string | null>(null);
  const [lastWallet, setLastWallet] = useState<string | null>(null);
  /*
    stored: the browser has read the passkey wallet and the watched address it
    remembers. Until then (the server's render and the browser's first, which
    must match it) the hint cookie speaks, so someone watching a wallet sees
    their desk at once, not the welcome for a beat (13 Dec).
    waiting: a wallet this browser connected before is given a few seconds to
    answer; both start false so the first render is the server's.
  */
  const [stored, setStored] = useState(false);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    const read = () => {
      setPasskey(remembered()?.address ?? null);
      setWatchedState(readWatched());
      // Someone who connected before this was kept has it in the hint cookie instead.
      const hinted = readIdentityCookie();
      setLastWallet(readLastWallet() ?? (hasConnectedBefore() && hinted.kind === "wallet" ? hinted.address : null));
      setStored(true);
    };
    read();
    window.addEventListener("mandate:identity", read);
    window.addEventListener("mandate:passkey-opened", read);
    window.addEventListener("storage", read);
    // A remembered wallet gets a few seconds to answer; after that the app stops waiting.
    const again = hasConnectedBefore();
    setWaiting(again);
    const t = again ? window.setTimeout(() => setWaiting(false), SETTLE_MS) : 0;
    return () => {
      window.removeEventListener("mandate:identity", read);
      window.removeEventListener("mandate:passkey-opened", read);
      window.removeEventListener("storage", read);
      window.clearTimeout(t);
    };
  }, []);

  const resolved = useMemo(() => resolveIdentity({ connected: wallet.address, passkey, watched, remembered: lastWallet }), [wallet.address, passkey, watched, lastWallet]);
  const checking = waiting && !wallet.address;
  const holding = (!stored || checking) && resolved.kind === "none";
  const id: Identity = useMemo(() => (holding ? { ...initial, canSign: false } : resolved), [holding, initial, resolved]);

  // Keep the hint in step with what the browser knows, once it knows (a wallet writes its own, lib/chain/wallet).
  useEffect(() => {
    if (!stored || checking || resolved.kind === "wallet") return;
    writeIdentityCookie(resolved);
  }, [stored, checking, resolved]);

  const value = useMemo<AppIdentity>(() => ({ ...id, phase: checking ? "checking" : "ready", wallet }), [id, checking, wallet]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Who is using the app, and the shared wallet reading. */
export function useIdentity(): AppIdentity {
  const v = useContext(Ctx);
  if (!v) return { ...NOBODY, phase: "ready", wallet: null as unknown as AppWallet };
  return v;
}
