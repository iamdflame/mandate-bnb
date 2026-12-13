"use client";

import { Wallet } from "lucide-react";
import Agent from "@/components/characters/Agent";
import OpenInWallet from "@/components/x/OpenInWallet";
import { PasskeyStart } from "@/components/x/Passkey";
import { useDeskWallet } from "./DeskWallet";

/**
 * My desk without a wallet: one panel, one way in. It replaced five Connect
 * buttons and three different dead ends, one per section (13 Dec): connect a
 * wallet, or make one with a passkey where this browser can. A press that
 * finds no wallet says so here, with the way in on a phone.
 */
export default function DeskConnect() {
  const { available, connect, connectError } = useDeskWallet();
  return (
    <section className="ac-dconnect k-panel k-panel--raised" id="connect" aria-labelledby="h-connect">
      <div className="ac-dconnect__art" aria-hidden="true">
        <Agent job="health-factor" seed="desk-door" size={88} state="awake" slot="dconnect" />
      </div>
      <div className="ac-dconnect__copy">
        <h2 className="k-h3" id="h-connect">
          Connect a wallet to open your desk
        </h2>
        <p className="k-small">
          Your hires, the agents on your wallets, your approvals and your jobs with capital, read from the chain for your address. Connecting shows us your address and nothing else.
        </p>
      </div>
      <div className="ac-dconnect__act">
        <button type="button" className="k-btn k-btn--primary" onClick={() => void connect().catch(() => undefined)}>
          <Wallet size={16} aria-hidden="true" /> Connect wallet
        </button>
        <PasskeyStart compact />
      </div>
      {connectError ? (
        <div className="ac-dconnect__err">
          <p className="k-note k-note--err" role="alert">
            {connectError}
          </p>
          {available ? null : <OpenInWallet label="On a phone? Open this page in your wallet app" />}
        </div>
      ) : null}
    </section>
  );
}
