"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { readIdentityCookie } from "@/lib/identity/browser";

/** Whether this browser has a wallet or passkey wallet connected here, from the hint the wallet writes (lib/identity); never asks the wallet. */
export function useSignedIn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => {
      const id = readIdentityCookie();
      setOn(id.kind === "wallet" || id.kind === "passkey");
    };
    read();
    window.addEventListener("mandate:identity", read);
    window.addEventListener("focus", read);
    return () => {
      window.removeEventListener("mandate:identity", read);
      window.removeEventListener("focus", read);
    };
  }, []);
  return on;
}

/**
 * The way into the app (/app), shown only to someone who has connected a
 * wallet or opened a passkey wallet here. A visitor who has not sees Connect
 * and nothing else: the app is theirs once they are signed in.
 */
export default function DeskLink({ className, children }: { className?: string; children?: ReactNode }) {
  const on = useSignedIn();
  if (!on) return null;
  return (
    <Link href="/app" className={className}>
      {children ?? "Your desk"}
    </Link>
  );
}
