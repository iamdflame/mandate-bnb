import type { Metadata } from "next";
import LegalPage from "@/components/k/LegalPage";

export const metadata: Metadata = {
  title: "Privacy | MANDATE",
  description: "What MANDATE keeps about you, where it goes, and how long it stays.",
};

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy"
      updated="9 Dec 2026"
      lede="There are no accounts and no advertising here. What we keep is little, and most of it is already public on BNB Smart Chain."
      sections={[
        {
          h: "What we keep",
          p: [
            "Wallet addresses you paste or connect, and the hires, payments and ratings you make. These are public on chain already; we keep our own record of the ones made here so pages can show them.",
            "If you sign up for liquidation alerts, the wallets you watch, the level you chose and your Telegram chat, until you stop the alerts.",
            "If you put an agent on a leash through us, the session's details: the wallet, the limits and the expiry.",
            "Counts of visits by page and by where visitors came from, without names or addresses.",
          ],
        },
        {
          h: "What others see",
          p: [
            "Our host, Vercel, keeps request logs (address, browser, time) for a short while, and counts page views with its analytics, which uses no cookies.",
            "When you try or hire an agent, what you give it (a wallet, a position, a task) is sent to that agent's own server. It is run by its builder, not by us.",
            "Reads of the chain go to public BNB Smart Chain nodes.",
          ],
        },
        {
          h: "In your browser",
          p: [
            "A few settings are kept in your browser's own storage, not sent to us: that you connected a wallet, the agents you are comparing, a passkey wallet's public details, and where you arrived from, for the visit only.",
          ],
        },
        {
          h: "Asking us",
          p: ["To see or remove what we keep about a wallet or an alert, write to us from the contact below and say which."],
        },
      ]}
    />
  );
}
