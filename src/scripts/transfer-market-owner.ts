/**
 * Moves our market contract's ownership to a Safe.
 *
 *   npx tsx --env-file=.env src/scripts/transfer-market-owner.ts 0xSafe          # checks, sends nothing
 *   npx tsx --env-file=.env src/scripts/transfer-market-owner.ts 0xSafe --send   # sends the transfer
 *
 * MandateMarketV2 is plain Ownable: the transfer is one step, with no accept.
 * An address typed wrong leaves the market without an owner for good, so this
 * refuses unless the new owner is a Safe the chain answers for, taking at
 * least 2 signers, none of them the key giving it up. It simulates the call
 * before sending, waits for the receipt, and reads the owner back.
 * docs/MULTISIG.md has the background.
 */

import { formatEther, getAddress, isAddress, type Address, type Hex } from "viem";
import { marketClient, walletFor } from "@/lib/chain/market";
import { MARKET_V2 } from "@/lib/chain/deployments";
import { MANDATE_MARKET_V2_ABI } from "@/lib/chain/abiV2";
import { ownerKind } from "@/lib/chain/safe";

const args = process.argv.slice(2);
const send = args.includes("--send");
const target = args.find((a) => isAddress(a));

async function main() {
  if (!target) throw new Error("Name the Safe: transfer-market-owner.ts 0xSafe [--send]");
  const safe = getAddress(target);
  const key = process.env.PRIVATE_KEY;
  if (!key) throw new Error("PRIVATE_KEY (the market's current owner) is not set");
  const wallet = walletFor((key.startsWith("0x") ? key : `0x${key}`) as Hex);
  const me = wallet.account.address;

  const owner = (await marketClient.readContract({ address: MARKET_V2, abi: MANDATE_MARKET_V2_ABI, functionName: "owner" })) as Address;
  console.log(`market            ${MARKET_V2}`);
  console.log(`owner now         ${owner}`);
  console.log(`this key          ${me}`);
  if (owner.toLowerCase() === safe.toLowerCase()) {
    console.log("The Safe already owns the market. Nothing to do.");
    return;
  }
  if (owner.toLowerCase() !== me.toLowerCase()) throw new Error("This key is not the market's owner, so it cannot transfer it.");

  const kind = await ownerKind(safe);
  if (!kind) throw new Error("The chain could not be read for the Safe just now; nothing sent.");
  if (kind.kind !== "safe") throw new Error(`${safe} is not a Safe the chain answers for (${kind.kind}); nothing sent.`);
  console.log(`new owner         ${safe}, a Safe taking ${kind.threshold} of ${kind.signers.length} signers`);
  for (const s of kind.signers) console.log(`  signer          ${s}`);
  if (kind.threshold < 2) throw new Error("The Safe takes one signer, which is one key with extra steps; nothing sent.");
  if (kind.signers.some((s) => s.toLowerCase() === me.toLowerCase())) throw new Error("The key giving up ownership is one of the Safe's signers; nothing sent.");

  // The call as the chain would run it, before anything is signed.
  await marketClient.simulateContract({ account: wallet.account, address: MARKET_V2, abi: MANDATE_MARKET_V2_ABI, functionName: "transferOwnership", args: [safe] });
  const balance = await marketClient.getBalance({ address: me });
  console.log(`gas money         ${formatEther(balance)} BNB on the owner key`);
  if (!send) {
    console.log("\nChecks passed and the call simulates. Run again with --send to transfer.");
    return;
  }

  const hash = await wallet.writeContract({ address: MARKET_V2, abi: MANDATE_MARKET_V2_ABI, functionName: "transferOwnership", args: [safe] });
  console.log(`sent              ${hash}`);
  const receipt = await marketClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`The transfer reverted in block ${receipt.blockNumber}.`);
  const after = (await marketClient.readContract({ address: MARKET_V2, abi: MANDATE_MARKET_V2_ABI, functionName: "owner" })) as Address;
  console.log(`owner after       ${after}  (block ${receipt.blockNumber})`);
  if (after.toLowerCase() !== safe.toLowerCase()) throw new Error("The owner read back is not the Safe. Look at the transaction before doing anything else.");
  console.log(`\nDone: the Safe owns the market. https://bscscan.com/tx/${hash}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error((e as Error).message.split("\n")[0]);
    process.exit(1);
  },
);
