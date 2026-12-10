/**
 * Who an address is, as an owner: one key, or a Safe and how many of its
 * signers it takes. Read from the chain, so the pages that name our market
 * contract's owner (/adopt, /status, the done list) say what is true now
 * rather than what was true when they were written.
 *
 * An EIP-7702 account carries a delegation designator (0xef0100 and an
 * address) as its code; it is still one key, and is said so.
 */

import type { Address } from "viem";
import { marketClient } from "@/lib/chain/market";

const SAFE_ABI = [
  { type: "function", name: "getThreshold", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "getOwners", stateMutability: "view", inputs: [], outputs: [{ type: "address[]" }] },
] as const;

export type OwnerKind =
  | { kind: "safe"; threshold: number; signers: Address[] }
  | { kind: "key"; delegated: boolean }
  | { kind: "contract" };

/** Null when the chain could not be read: never reported as one key or as a Safe. */
export async function ownerKind(address: Address): Promise<OwnerKind | null> {
  const code = await marketClient.getCode({ address }).catch(() => undefined);
  if (code === undefined) return null;
  if (!code || code === "0x") return { kind: "key", delegated: false };
  if (code.toLowerCase().startsWith("0xef0100")) return { kind: "key", delegated: true };
  const [threshold, signers] = await Promise.all([
    marketClient.readContract({ address, abi: SAFE_ABI, functionName: "getThreshold" }).catch(() => null),
    marketClient.readContract({ address, abi: SAFE_ABI, functionName: "getOwners" }).catch(() => null),
  ]);
  return threshold !== null && signers ? { kind: "safe", threshold: Number(threshold), signers: [...signers] } : { kind: "contract" };
}

/** "A Safe that takes 2 of its 3 signers", "One key", in words. */
export function ownerWords(k: OwnerKind | null): string {
  if (!k) return "Not read just now.";
  if (k.kind === "safe") return `A Safe: any action as owner takes ${k.threshold} of its ${k.signers.length} signers.`;
  if (k.kind === "contract") return "A contract, not a single key.";
  return k.delegated ? "One key, an account whose only code is an EIP-7702 delegation." : "One key, not a multisig.";
}
