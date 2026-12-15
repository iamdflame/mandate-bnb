"use client";

import Link from "next/link";
import { ArrowRight, Eye } from "lucide-react";
import { useWallet } from "@/lib/chain/wallet";
import { setWatched } from "@/lib/identity/browser";

/**
 * From a checked wallet to the desk that reads it the same way: your own
 * wallet opens your desk; any other is watched there, view only, which signs
 * nothing (R1b rank 15: the watch box existed only on the desk, while
 * disconnected). Connected with another wallet, the desk is that wallet's,
 * so nothing is offered.
 */
export default function OpenOnDesk({ address }: { address: string }) {
  const { address: connected } = useWallet();
  if (connected && connected.toLowerCase() === address.toLowerCase()) {
    return (
      <Link className="k-btn k-btn--sm" href="/app">
        Open your desk <ArrowRight size={15} className="k-btn__go" aria-hidden="true" />
      </Link>
    );
  }
  if (connected) return null;
  return (
    <button
      type="button"
      className="k-btn k-btn--sm"
      onClick={() => {
        if (setWatched(address)) window.location.assign("/app");
      }}
    >
      <Eye size={15} aria-hidden="true" /> Watch it on the desk
    </button>
  );
}
