"use client";

import Permissions from "@/components/v2/portfolio/Permissions";

/**
 * What agents may do on the connected wallet, read live for its address.
 *
 * The desk shows this only once a wallet is connected (components/account/
 * DeskYours), so there is no logged-out state here: it used to carry its own
 * Connect button, one of five on the page.
 */
export default function YourAgents() {
  return (
    // Its jobs with capital have their own section above; this is only what agents may do.
    <div className="ac-yours">
      <Permissions embedded />
    </div>
  );
}
