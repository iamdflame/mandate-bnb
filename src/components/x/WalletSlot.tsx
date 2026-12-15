"use client";

import dynamic from "next/dynamic";
import { WalletWaiting } from "./WalletComingBack";

/**
 * The wallet button, loaded just after the page instead of with it: it brings
 * viem and the passkey code (about 100 KB), which no page needs to paint.
 * Until it arrives, what it will show first stands in (a returning wallet
 * coming back, or Connect), so nothing moves when it does.
 */
const WalletSlot = dynamic(() => import("@/components/v2/shell/WalletButton"), {
  ssr: false,
  // A returning wallet's address with "Reconnecting", or the plain Connect (components/x/WalletComingBack).
  loading: () => <WalletWaiting />,
});

export default WalletSlot;
