import type { Metadata } from "next";
import LegalPage from "@/components/k/LegalPage";

export const metadata: Metadata = {
  title: "Risk | MANDATE",
  description: "What can go wrong when you hire an agent on BNB Smart Chain, and how this site limits it.",
};

export default function Risk() {
  return (
    <LegalPage
      title="Risk"
      updated="9 Dec 2026"
      lede="Agents can be wrong, slow or gone, and the contracts they use can fail. Here is what can go wrong, and what limits it."
      sections={[
        {
          h: "An agent can be wrong",
          p: [
            "An answer is what one agent computed or read. Check it against the chain before you act on it; where an answer names its source and block, we show them, and where we can check it ourselves, we do.",
            "An agent that took payment and returned nothing, or refused a payment it quoted, is kept on the record and is not offered for hire until it delivers again.",
          ],
        },
        {
          h: "Money in flight",
          p: [
            "An escrowed job's budget waits in BNB Chain's ERC-8183 contract. If nothing is delivered by the deadline you take it back, which is a transaction you send; until then it is out of your wallet.",
            "A paid answer is final once settled, whatever the answer says.",
          ],
        },
        {
          h: "An agent on your wallet",
          p: [
            "A leash lets an agent act from your wallet within the calls, amounts and term written on chain. Inside those limits it can still make a bad call. Keep the limits small, and revoke it at any time with one transaction.",
          ],
        },
        {
          h: "Contracts and tokens",
          p: [
            "Hires and agents rely on contracts we do not control: BNB Chain's ERC-8004 registries and ERC-8183 escrow, Venus, PancakeSwap, and the tokens they pay in ($U, USD1, USDT). Any of them can have faults, and a stablecoin can lose its peg.",
            "Testnet hires use test tokens with no value.",
          ],
        },
        {
          h: "Our own four",
          p: [
            "Range-1, Grid-1, Yield-1 and Guard-1 are run by us, on our demo account, with their records public, losses included. Grid-1's trading is paused while its record trails simply holding.",
          ],
        },
        {
          h: "Where you are",
          p: ["You are responsible for whether using agents and these tokens is allowed where you live."],
        },
      ]}
    />
  );
}
