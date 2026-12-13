"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Wallet } from "lucide-react";
import { connectWords, useWallet } from "@/lib/chain/wallet";
import { activeProvider } from "@/lib/chain/provider";

/**
 * "Use my wallet" on /check: most builders know the wallet they registered
 * from, not their agent's id, so the connected wallet lists the agents it
 * owns and each is one tap from its check. Connecting asks for nothing but
 * the address; nothing is signed.
 */
export default function CheckMine() {
  const { address, connect } = useWallet();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setError(null);
    if (address) {
      router.push(`/check?q=${address}`);
      return;
    }
    const provider = activeProvider();
    if (!provider) {
      setError("No wallet in this browser. Paste the wallet address you registered from instead.");
      return;
    }
    setBusy(true);
    try {
      await connect();
      const [first] = ((await provider.request({ method: "eth_accounts" })) as string[] | undefined) ?? [];
      if (first) router.push(`/check?q=${first}`);
      else setError("The wallet did not share an address. Paste it instead.");
    } catch (e) {
      setError(`${connectWords(e)} Or paste the wallet address you registered from.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bd-mine">
      <button type="button" className="k-btn k-btn--sm" onClick={() => void go()} disabled={busy}>
        <Wallet size={16} aria-hidden="true" />
        {busy ? "Connecting…" : address ? "Check the agents my wallet owns" : "Use my wallet"}
      </button>
      {error ? (
        <p className="k-small bd-mine__err" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
