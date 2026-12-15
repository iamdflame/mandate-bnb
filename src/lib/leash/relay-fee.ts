/**
 * What the relay takes, per day, for a leashed agent's own actions, paid in BNB
 * from the passkey wallet. Kept apart from policy.ts so the desk (a browser
 * module) can read it: policy.ts carries server-only imports.
 */

import { parseEther } from "viem";

export const RELAY_PER_DAY = {
  "yield-1": parseEther("0.0005"),
  "guard-1": parseEther("0.0005"),
} as const;

/** What a withdrawal leaves in the passkey wallet: the relay is paid for that withdrawal from it, so it cannot be taken back too. */
export const WITHDRAW_KEEPS_BNB = parseEther("0.0003");
