"use client";

import { createContext, useContext } from "react";
import type { useWallet } from "@/lib/chain/wallet";

export type DeskWallet = ReturnType<typeof useWallet>;

const Ctx = createContext<DeskWallet | null>(null);

/**
 * The desk reads the wallet once, in DeskYours, and every section reads that.
 *
 * Each section used to hold its own reading, so each started disconnected and
 * learned the address on its own a second later: the logged-out gates flashed
 * for returning users, and the page asked the wallet for its accounts six
 * times. The sections only render once the desk knows the wallet is connected.
 */
export const DeskWalletProvider = Ctx.Provider;

export function useDeskWallet(): DeskWallet {
  const w = useContext(Ctx);
  if (!w) throw new Error("A desk section renders inside DeskYours, which reads the wallet once for all of them.");
  return w;
}
