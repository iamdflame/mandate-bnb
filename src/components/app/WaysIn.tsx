"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { useIdentity } from "@/lib/identity/useIdentity";
import { setWatched } from "@/lib/identity/browser";
import { PasskeyStart } from "@/components/x/Passkey";

/**
 * The three ways into the app, wherever someone is not known yet: connect a
 * wallet, make a passkey wallet (no extension needed), or paste any address
 * to watch it. Watching signs nothing and changes nothing; it shows what the
 * chain shows about that wallet. `idPrefix` keeps two of these on one page
 * (the wallet chip's panel and the desk's welcome) from sharing an id.
 */
export default function WaysIn({ idPrefix = "ap-ways", onDone }: { idPrefix?: string; onDone?: () => void }) {
  const id = useIdentity();
  const [paste, setPaste] = useState("");
  const [bad, setBad] = useState(false);
  const watch = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = setWatched(paste.trim());
    setBad(!ok);
    if (ok) onDone?.();
  };
  const field = `${idPrefix}-watch`;
  return (
    <div className="ap-ways">
      {id.wallet?.available ? (
        <button type="button" className="k-btn k-btn--primary k-btn--block" onClick={() => void id.wallet.connect().then(() => onDone?.()).catch(() => undefined)}>
          Connect a wallet
        </button>
      ) : null}
      <PasskeyStart compact />
      <form className="ap-watch" onSubmit={watch}>
        <label htmlFor={field} className="k-sr">
          Wallet address to watch
        </label>
        <input id={field} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Or paste an address to watch" autoComplete="off" spellCheck={false} aria-invalid={bad || undefined} aria-describedby={bad ? `${field}-bad` : undefined} />
        <button type="submit" className="k-btn k-btn--sm">
          <Eye size={15} aria-hidden="true" /> Watch
        </button>
      </form>
      {bad ? (
        <p id={`${field}-bad`} className="ap-bad">
          That is not a wallet address: 0x followed by 40 letters and digits.
        </p>
      ) : null}
    </div>
  );
}
