# Review round 2 (15 Dec 2026)

Five fresh blind reviewers used the test copy (a fork of BNB Smart Chain, a local copy of the database, a test wallet) for the same 14 tasks as round 1b: a product designer, a DeFi product designer, a first-time user who is not crypto-native, a phone specialist, and an accessibility specialist. Batches 1 to 6 were in the build. Raw reports: the scratchpad's `review/R2/`.

## Numbers

| | Round 1b (9 reviewers) | Round 2 (5 reviewers) |
|---|---|---|
| Tasks fully done | 81% (102 of 126) | 86% (60 of 70) |
| Tasks failed | none | none |
| Mean ease per task (1 to 7) | 4.55 | 5.03 |
| SUS | 31.1 | 39.5 (48, 40, 40, 38, 33) |

Every reviewer ranked Aave's market page well above the same page with its design removed (gaps of 5 to 6 points), so their scales read the right way round.

Per task: T4 (escrow hire, close, come back) was partial for 3 of 5 and T14 (the phone) partial for all 5; every other task was fully done by at least 4 of 5.

## The structure test (two menus, as text, order shuffled per reviewer)

All five chose **one header everywhere** (Agents, Desk with tabs, Activity, Help; a bottom bar on the phone) over today's public site plus a separate desk area. The plan's rule was to build it unless the other won by 15 points; it won none.

## What the round found that was not the product

Three reviewers' escrow hires (jobs 57299, 57300, 57302) landed on database rows left from an earlier copy of the chain, so the answer named another wallet, Funds said "No money in escrow", the dispute button and the closing notice did not show. Checked on the fork: each row's wallet differed from the job's client. The 8 stale rows were removed. On a clean account the same flow works: the notice appears on closing ("Paying Mandate Guard-1… Open"), turns to "Mandate Guard-1 answered. Read it" when it delivers (140 s on the copy), Funds lists "Money in escrow, pays out 22 Dec" with a Dispute button. In production a job number cannot repeat, so this cannot happen there.

The phone has no passkey in the copy, so the leash could not be granted or revoked on the phone; a real phone has one. What the product said about it was wrong, and is fixed (below).

## Fixed in e257105, checked on the rebuilt copy

- "Nothing needs you" was said while a passkey wallet was still being read; a relay need appeared a minute later. The desk and Needs now wait for every read (passkey wallets and escrow included). A need now leads the desk, ahead of the stage that filled the phone's first screen.
- The leash page says before step 1 that the agent works on a new passkey wallet, never on the connected one. A "You sign" line under the limits follows them as typed. The BNB asked for covers every day of the term (it covered one).
- A refused passkey was worded "you closed the prompt"; it also means "this device has no passkey for this wallet", and now says both.
- A tap on the phone menu before the page was ready did nothing; it is kept and opens the menu.
- The agent page's side card: Paid work wrapped to 7 lines; stacked, 3.
- Page titles: "| MANDATE" everywhere (17 said "| Mandate").

## Open

- The agent page's counts disagree: "17 jobs for 13 outside buyers" (every marketplace, since 26 Sept), a tile "17 outside buyers" and "25 of 25 escrowed jobs" (Mandate only), and "45 paid jobs and answers for 22 outside buyers" in the checks. Mandate's own escrow count is larger than the every-marketplace one, so the windows differ; it needs one source, not new words.
- The leash's cost is never set against what it earns: about $0.22 a day of relay to manage 5 USDT earning about $0.0003 a day.
- Words a newcomer does not know on the agent page (health factor, oracle, ERC-8183, x402, relay, KeyStore).
- Search results mix agents that only report with ones that act; the cards do not say which.
- A per-answer payment whose settlement failed returns to the form and is not listed under Activity, Failures.
- The agent page's "You hired Guard-1 once" does not update after a second hire without a reload.
- The desk takes 13 to 15 s to read on the copy (slow chain reads through the fork); not measured on production.
