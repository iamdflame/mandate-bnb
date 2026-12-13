"use client";

import type { ReactNode } from "react";
import { useIdentity } from "@/lib/identity/useIdentity";
import WaysIn from "./WaysIn";

/**
 * A section of the app needs a wallet to show: skeletons while a returning
 * person's wallet answers, the three ways in for someone not known yet, and
 * the section itself once there is an address.
 */
export default function Known({ title, lede, children }: { title: string; lede: string; children: ReactNode }) {
  const id = useIdentity();
  return (
    <div className="ap-section">
      <header className="ap-desk__head">
        <h1 className="ap-h1">{title}</h1>
        <p className="ap-lede">{lede}</p>
      </header>
      {id.address ? (
        children
      ) : id.phase === "checking" ? (
        <div className="ap-grid" aria-busy="true" aria-label="Reading your wallet">
          <span className="ap-skel" style={{ height: 120 }} />
          <span className="ap-skel" style={{ height: 120 }} />
        </div>
      ) : (
        <div className="ap-card ap-card--pad ap-known">
          <p className="ap-card__h">Open your desk to see this</p>
          <p className="ap-src">Connect a wallet, make one with a passkey, or paste any address to watch it. Looking signs nothing.</p>
          <WaysIn idPrefix="ap-known" />
        </div>
      )}
    </div>
  );
}
