import type { Address } from "viem";
import { sendMarketTx } from "@/lib/chain/wallet";
import { ESCROW, POLICY_ABI } from "./contracts";

/**
 * Disputes a delivered escrowed job, from the wallet that funded it, inside
 * the policy's window. It flags the job for the policy's voters; the money
 * comes back only if enough of them reject the work before the window closes
 * (lib/view/escrow says this to the buyer before they press).
 */
export const disputeEscrowJob = (from: Address, jobId: string | bigint) =>
  sendMarketTx(from, "dispute", [BigInt(jobId)], undefined, undefined, { address: ESCROW.policy, abi: POLICY_ABI });
