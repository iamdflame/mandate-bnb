import type { Address } from "viem";

/**
 * Our demo account: the wallet a free try reads when the visitor has named
 * none. Kept apart from lib/demo, which reads files, so a browser component
 * can name it too.
 */
export const DEMO_ADDRESS: Address = "0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90";
