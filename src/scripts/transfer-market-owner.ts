/**
 * Moves the ownership of every market we deployed to a Safe.
 *
 *   npx tsx --env-file=.env src/scripts/transfer-market-owner.ts 0xSafe          # checks, sends nothing
 *   npx tsx --env-file=.env src/scripts/transfer-market-owner.ts 0xSafe --send   # sends the transfers
 *
 * v2 is the market new mandates open on; v1 and v0 are superseded and still
 * hold real mandates, so their owner can still pause them and resolve their
 * challenges. All three are plain Ownable: the transfer is one step, with no
 * accept. An address typed wrong leaves a market without an owner for good, so
 * this refuses unless the new owner is a Safe the chain answers for, taking at
 * least 2 signers, none of them the key giving it up. A market the Safe owns
 * already is skipped. Every market is checked and its transfer simulated
 * before anything is sent; then each is sent in turn, its receipt waited for
 * and its owner read back. docs/MULTISIG.md has the background.
 */

import { formatEther, getAddress, isAddress, parseAbi, type Address, type Hex } from "viem";
import { marketClient, walletFor } from "@/lib/chain/market";
import { DEPLOYMENTS } from "@/lib/chain/deployments";
import { ownerKind } from "@/lib/chain/safe";

const OWNABLE = parseAbi(["function owner() view returns (address)", "function transferOwnership(address newOwner)"]);

const args = process.argv.slice(2);
const send = args.includes("--send");
const target = args.find((a) => isAddress(a));
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

async function main() {
  if (!target) throw new Error("Name the Safe: transfer-market-owner.ts 0xSafe [--send]");
  const safe = getAddress(target);
  const key = process.env.PRIVATE_KEY;
  if (!key) throw new Error("PRIVATE_KEY (the markets' current owner) is not set");
  const wallet = walletFor((key.startsWith("0x") ? key : `0x${key}`) as Hex);
  const me = wallet.account.address;
  console.log(`this key          ${me}`);

  const kind = await ownerKind(safe);
  if (!kind) throw new Error("The chain could not be read for the Safe just now; nothing sent.");
  if (kind.kind !== "safe") throw new Error(`${safe} is not a Safe the chain answers for (${kind.kind}); nothing sent.`);
  console.log(`new owner         ${safe}, a Safe taking ${kind.threshold} of ${kind.signers.length} signers`);
  for (const s of kind.signers) console.log(`  signer          ${s}`);
  if (kind.threshold < 2) throw new Error("The Safe takes one signer, which is one key with extra steps; nothing sent.");
  if (kind.signers.some((s) => same(s, me))) throw new Error("The key giving up ownership is one of the Safe's signers; nothing sent.");

  // Every market checked, and its call run as the chain would run it, before anything is signed.
  const todo: typeof DEPLOYMENTS = [];
  for (const d of DEPLOYMENTS) {
    const owner = (await marketClient.readContract({ address: d.address, abi: OWNABLE, functionName: "owner" })) as Address;
    console.log(`\nmarket ${d.label.padEnd(10)} ${d.address}`);
    console.log(`owner now         ${owner}`);
    if (same(owner, safe)) {
      console.log("                  the Safe owns it already");
      continue;
    }
    if (!same(owner, me)) throw new Error(`This key is not the owner of market ${d.label}, so it cannot transfer it; nothing sent.`);
    await marketClient.simulateContract({ account: wallet.account, address: d.address, abi: OWNABLE, functionName: "transferOwnership", args: [safe] });
    console.log("                  checked; the transfer simulates");
    todo.push(d);
  }
  if (!todo.length) {
    console.log("\nThe Safe owns every market. Nothing to do.");
    return;
  }
  const balance = await marketClient.getBalance({ address: me });
  console.log(`\ngas money         ${formatEther(balance)} BNB on the owner key`);
  if (!send) {
    console.log(`\nChecks passed for ${todo.map((d) => d.label).join(", ")}. Run again with --send to transfer.`);
    return;
  }

  for (const d of todo) {
    const hash = await wallet.writeContract({ address: d.address, abi: OWNABLE, functionName: "transferOwnership", args: [safe] });
    console.log(`\n${d.label} sent           ${hash}`);
    const receipt = await marketClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error(`The transfer of ${d.label} reverted in block ${receipt.blockNumber}. Later markets were not sent.`);
    const after = (await marketClient.readContract({ address: d.address, abi: OWNABLE, functionName: "owner" })) as Address;
    console.log(`${d.label} owner after    ${after}  (block ${receipt.blockNumber})`);
    if (!same(after, safe)) throw new Error(`The owner of ${d.label} read back is not the Safe. Look at the transaction before doing anything else.`);
    console.log(`${d.label} done           https://bscscan.com/tx/${hash}`);
  }
  console.log("\nDone: the Safe owns every market.");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error((e as Error).message.split("\n")[0]);
    process.exit(1);
  },
);
