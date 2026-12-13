"use client";

import { useMemo, type ReactNode } from "react";
import { DeskWalletProvider, type DeskWallet } from "@/components/account/DeskWallet";
import { useIdentity } from "@/lib/identity/useIdentity";

/**
 * The desk's own sections (YourApprovals, YourHires) read their wallet from
 * DeskWallet. Inside the app they read the person the app shows, connected or
 * watched, and `ready` is true only when that wallet can sign here and now,
 * on the right network: every write those sections hold waits on it, so a
 * watched wallet shows its approvals with Revoke held, never a signature
 * asked of someone else's wallet.
 */
export default function AppDeskWallet({ children }: { children: ReactNode }) {
  const id = useIdentity();
  const value = useMemo<DeskWallet>(() => ({ ...id.wallet, address: id.address, ready: Boolean(id.canSign && id.wallet?.ready) }), [id.wallet, id.address, id.canSign]);
  return <DeskWalletProvider value={value}>{children}</DeskWalletProvider>;
}
