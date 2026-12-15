"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { readIdentityCookie } from "@/lib/identity/browser";
import type { IdentityKind } from "@/lib/identity/resolve";

/** Who this browser is to the desk, from the hint the wallet writes (lib/identity); never asks the wallet. "none" until read. */
export function useDeskKind(): IdentityKind {
  const [kind, setKind] = useState<IdentityKind>("none");
  useEffect(() => {
    const read = () => setKind(readIdentityCookie().kind);
    read();
    window.addEventListener("mandate:identity", read);
    window.addEventListener("focus", read);
    return () => {
      window.removeEventListener("mandate:identity", read);
      window.removeEventListener("focus", read);
    };
  }, []);
  return kind;
}

/** Whether this browser has a wallet or passkey wallet connected here. */
export function useSignedIn(): boolean {
  const kind = useDeskKind();
  return kind === "wallet" || kind === "passkey";
}

/**
 * The way into the desk (/app), on every page and for everyone (R1b ranks 15
 * and 45: it showed only after a wallet connected, so a person watching a
 * wallet, or not yet connected, never found the desk). Its words follow who
 * is looking: "Your desk" once a wallet or passkey wallet is connected here,
 * "Desk" otherwise; the desk itself offers the ways in.
 */
export default function DeskLink({ className, children }: { className?: string; children?: (signedIn: boolean) => ReactNode }) {
  const kind = useDeskKind();
  const mine = kind === "wallet" || kind === "passkey";
  return (
    <Link href="/app" className={className}>
      {children ? children(mine) : mine ? "Your desk" : "Desk"}
    </Link>
  );
}
