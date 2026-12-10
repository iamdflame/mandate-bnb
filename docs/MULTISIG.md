# The owner key, and how to stop it being one key

**Status, 10 December 2026: done.** The market is owned by our Safe,
[`0x29408c0aD57d6D4C35B0ae448311F13Abc142f8A`](https://bscscan.com/address/0x29408c0aD57d6D4C35B0ae448311F13Abc142f8A)
on BNB Smart Chain: Safe 1.5.0, any action as owner takes 2 of its 3 signers,
and none of them is the key that owned the market before. The move was one
transaction,
[`0x495648fc…`](https://bscscan.com/tx/0x495648fca40baade77c9fc5e9a65b67c2922856c07dfb1f89568aba69ee9267d),
in block 138,433,389 at 00:19 UTC, for 29,472 gas. It was sent by
`src/scripts/transfer-market-owner.ts`, which first checked that the sending
key owned the market, that the new owner is a Safe the chain answers for with
a threshold of at least 2 and without the sending key among its signers, and
that the call simulates; then it sent it, waited for the receipt and read the
owner back. /adopt, /status and the done list read the owner from the chain
on every visit.

**Before that, the adjudicator.** On 11 September 2026 the adjudicator role
moved to `0x6F29B50ebaF733D980EadfeB3253347d8a12A69C` through the contract's
own two-step handover
([nominate](https://bscscan.com/tx/0x3a6d2620d19edce49aada58509555c31c0e8241a2824845e49daa12cc5e7d302),
[accept](https://bscscan.com/tx/0xf681bf3894dc2af65f34b82c78420445bc610e3838fb33721a85ca138c38eb82)).
So the key that proposes settlements and the owner that resolves challenges to
them are now different parties. The rest of this document is what the owner
can do, the hazards of this contract, and how the move was made, kept as the
record and as the steps for anyone adopting the contract.

## What the owner can and cannot do

`MandateMarketV2 is ReentrancyGuard, Ownable`. Ten functions are `onlyOwner`:

| Function | What it does |
|---|---|
| `resolveChallenge` | Decides a contested epoch, in either direction |
| `resolveSlash` | Decides a contested slash |
| `setPaused` | Stops every value-moving call |
| `setChallengeWindow` · `setMinBond` · `setProposerStake` · `setProtocolFeeBps` · `setMinFineness` | Every market parameter |
| `nominateAdjudicator` | Half of the adjudicator handover |
| `withdrawProtocol` | Sweeps the protocol's own fee balance |

Plus the two it inherits: `transferOwnership` and `renounceOwnership`.

The owner **cannot** mint, cannot withdraw a principal's capital, and cannot
take an agent's bond. Value leaves the contract only by pull payment to the
account it is credited to. So a compromised owner key is not a theft. It is the
ability to resolve disputes wrongly, slash wrongly, and halt the market, which
is enough.

## The live state

| | |
|---|---|
| Market | `0x6052C0ab83a99Fb37aC598c23b8E369fB21C71B2` |
| Owner | `0x29408c0aD57d6D4C35B0ae448311F13Abc142f8A` (Safe, 2 of 3) |
| Adjudicator | `0x6F29B50ebaF733D980EadfeB3253347d8a12A69C` |

Read on 10 December 2026, after the transfer. Until 11 September one key,
`0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90`, held both roles: it proposed
settlements and resolved challenges to them, both sides of the same argument.
Until 10 December that key was still the owner.

## Two hazards specific to this contract

1. **Ownership transfer is one step.** This is plain `Ownable`, not
   `Ownable2Step`. There is no `acceptOwnership`, so an address typed wrong is
   the market ownerless permanently. `contracts/test/MandateMarketV2.t.sol`
   covers the adjudicator's two-step handover and there is no equivalent test
   for the owner's, because there is no two-step to test.
2. **`renounceOwnership` is live.** Inherited, unguarded, and it would leave
   every challenge unresolvable forever.

## Doing it

### 1. Create the Safe

A 2-of-3 Gnosis Safe on BNB Smart Chain, at <https://app.safe.global>. Three
signers on three devices held by at least two people. A 2-of-3 where one person
holds two keys is a 1-of-1 wearing a hat.

### 2. Check the address is a contract

The script does this, and it is the guard that matters:

```solidity
require(size > 0, "NEW_OWNER has no code: this must be a multisig, not an EOA");
```

By hand, before running anything:

```bash
cast code 0xYourSafe --rpc-url https://bsc-dataseed1.binance.org | head -c 20
# anything other than 0x means it is a contract
```

### 3. Transfer

What we ran (checks only without `--send`):

```bash
npx tsx --env-file=.env src/scripts/transfer-market-owner.ts 0xYourSafe --send
```

The Foundry route does the same from `contracts/`:

```bash
cd contracts
MARKET_ADDRESS=0x6052C0ab83a99Fb37aC598c23b8E369fB21C71B2 \
NEW_OWNER=0xYourSafe \
PRIVATE_KEY=$PRIVATE_KEY \
forge script script/TransferOwnership.s.sol \
  --rpc-url https://bsc-dataseed1.binance.org --broadcast
```

It prints the owner before and after and reads it back, and reverts if the move
did not take.

### 4. Split the adjudicator from the owner

Separate from the Safe, and cheaper. The adjudicator role has a proper two-step
handover, so it is safe to move now:

```bash
cast send $MARKET "nominateAdjudicator(address)" 0xNewAdjudicator --private-key $OWNER_KEY
cast send $MARKET "acceptAdjudicator()" --private-key $NEW_ADJUDICATOR_KEY
```

One key proposing settlements and resolving challenges to them is the more
embarrassing half of this, and it does not need a Safe to fix.

### 5. Verify

```bash
cast call $MARKET "owner()(address)"        --rpc-url https://bsc-dataseed1.binance.org
cast call $MARKET "adjudicator()(address)"  --rpc-url https://bsc-dataseed1.binance.org
```

Both should have changed, and to different addresses.

## Gas

It took 29,472 gas, a fraction of a cent. **The cost of this fix was never
money.** It was having three signers who exist, which is why it waited until
10 December.

## What a Safe still does not fix

There is no timelock. A 2-of-3 can pause the market or resolve a challenge in
one transaction with no delay and no notice. For an adopting team the next step
after the Safe is a timelock on the parameter setters, leaving `setPaused`
immediate because a pause that waits two days is not a pause.
