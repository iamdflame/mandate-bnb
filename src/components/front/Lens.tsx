import Link from "next/link";
import { ArrowRight, Wallet } from "lucide-react";
import { DEMO_ADDRESS } from "@/lib/demo-address";

/**
 * Try it on you: paste any BNB Chain wallet and see, free and with nothing to
 * sign, what our check finds on it (a loan near liquidation, a position out
 * of range, idle cash) and which agent fixes each. A plain form, so it works
 * before any script has loaded.
 */
export default function Lens({ id = "lens" }: { id?: string }) {
  return (
    <form className="fz" action="/diagnose" method="get" role="search" aria-labelledby={`${id}-l`}>
      <label className="fz__label" id={`${id}-l`} htmlFor={`${id}-q`}>
        Try it on your wallet
      </label>
      <div className="fz__field">
        <Wallet size={18} aria-hidden="true" className="fz__icon" />
        <input id={`${id}-q`} name="q" type="text" placeholder="Paste a wallet address" autoComplete="off" spellCheck={false} />
        <button type="submit" className="k-btn k-btn--primary">
          Check it free
          <ArrowRight className="k-btn__go" size={16} aria-hidden="true" />
        </button>
      </div>
      <p className="fz__note">
        We read its Venus loans, PancakeSwap positions and idle cash, and name the agent for each. Nothing to sign.{" "}
        <Link href={`/diagnose?q=${DEMO_ADDRESS}`}>See it on our demo account</Link>
      </p>
    </form>
  );
}
