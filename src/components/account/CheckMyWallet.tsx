"use client";

import { useRef } from "react";
import { Wallet } from "lucide-react";
import { useWallet } from "@/lib/chain/wallet";

/**
 * "Check my wallet", for a visitor whose wallet is connected: it fills the
 * check's own field with that address and submits the form, so the result is
 * the same shareable /diagnose?q= page a pasted address gives (13 Dec: a
 * connected visitor had to copy their own address in). Nothing is asked of
 * the wallet here; the hook only reflects a connection already made.
 * Not connected, or already looking at that wallet, it shows nothing.
 */
export default function CheckMyWallet({ current, className = "" }: { current: string; className?: string }) {
  const { address } = useWallet();
  const self = useRef<HTMLButtonElement>(null);
  if (!address || address.toLowerCase() === current.trim().toLowerCase()) return null;
  const go = () => {
    const form = self.current?.closest("form");
    const field = form?.querySelector<HTMLInputElement>('input[name="q"]');
    if (!form || !field) {
      window.location.assign(`/diagnose?q=${address}`);
      return;
    }
    field.value = address;
    if (typeof form.requestSubmit === "function") form.requestSubmit();
    else form.submit();
  };
  return (
    <button ref={self} type="button" className={`k-btn k-btn--ghost k-btn--sm ac-mine ${className}`.trim()} onClick={go} title={`Check ${address}`}>
      <Wallet size={15} aria-hidden="true" /> <span className="ac-mine__t">Check my wallet</span> <span className="k-mono ac-mine__a">{`${address.slice(0, 6)}…${address.slice(-4)}`}</span>
    </button>
  );
}
