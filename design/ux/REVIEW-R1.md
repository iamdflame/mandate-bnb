# Review round 1: nine strangers used Mandate with fake money

Run on 15 Dec 2026, on the code of aec87a7 (Phase 0 and Phase A).

**How it was run:**
- **The copy:** Mandate on a private copy of BNB Smart Chain (an Anvil fork of mainnet, every real contract present), a local database seeded from production, and a test wallet with 100 BNB, 250 USDT, 50 USD1 and 50 $U per reviewer.
- **The leash relay:** a stand-in replaced the Altana relay for the leash, so nothing reached mainnet.
- **The reviewers:** nine fresh agents with no repository access and no knowledge of what we intended. Each had a persona:
  - senior product designer;
  - interaction designer;
  - DeFi product designer;
  - content designer;
  - accessibility specialist;
  - mobile specialist;
  - a newcomer who is not crypto-native;
  - a crypto-native power user;
  - a fintech trust and risk reviewer.
- **What they did:** 14 tasks each (T1 to T14 in the plan), carried out for real. They paid for answers, hired with escrow, granted a leash and revoked it.
- **Calibration:** each first scored Aave's app and the same page with its styling removed. All nine ranked Aave higher, by 5 to 7 points out of 10, so they can tell good from bad.

Round R1 was stopped on 14 Dec because the copy itself broke: its upstream connection failed, passkeys didn't work on localhost, and the leash went to the real Altana relay. R1b is the first round where every flow worked end to end. The raw reports, screenshots and grouping sit in the scratchpad (`testcopy/review/R1b/`). Each group below lists only what reviewers met, mapped to the file where the cause sits.

## Where we stand against the bar

| Measure | R1b | Bar |
|---|---|---|
| Tasks fully done | 102 of 126 (81%) | 90% |
| Tasks failed | 0 | none on T3, T5, T6, T8, T10 |
| Mean ease (SEQ, 1 to 7) | 4.55 | 6 |
| SUS (0 to 100) | 31.1 (25 to 43) | 80 |
| Open problems at severity 3 or 4 | 30 groups | 0 |
| Blind pairs against the best | not run this round | half won |

Nothing failed outright. Every reviewer got only part of the way on T7 ("explain your account") and T14 (the phone). Five got part of the way on T11 ("find the transaction behind the last action"). The hardest tasks by ease were:
- T7: explain your account, 2.0;
- T4: hire with escrow and find the money, 3.2;
- T14: the phone, 3.3.

The easiest were T6, getting to your desk (6.2), and T5, reconnecting (5.9). Phase 0's reconnect fix held for all nine.

| Task | Full | Partial | Failed | Mean ease | Mean steps |
|---|---|---|---|---|---|
| T1 five-second test | 9 | 0 | 0 | 5.0 | 1 |
| T2 find and judge Guard-1 | 9 | 0 | 0 | 4.8 | 4 |
| T3 pay per answer, find it again | 9 | 0 | 0 | 4.3 | 13 |
| T4 escrow hire, close, find money | 8 | 1 | 0 | 3.2 | 15 |
| T5 connect, reload, return | 9 | 0 | 0 | 5.9 | 4 |
| T6 home to desk | 9 | 0 | 0 | 6.2 | 1 |
| T7 explain the account | 0 | 9 | 0 | 2.0 | 17 |
| T8 leash Yield-1 at 5 USDT | 9 | 0 | 0 | 4.1 | 8 |
| T9 something needs you | 9 | 0 | 0 | 5.7 | 2 |
| T10 stop an agent | 9 | 0 | 0 | 4.6 | 6 |
| T11 find the transaction | 4 | 5 | 0 | 4.1 | 2 |
| T12 get help | 9 | 0 | 0 | 4.4 | 4 |
| T13 disconnect | 9 | 0 | 0 | 5.4 | 3 |
| T14 phone: pay, desk, stop | 0 | 9 | 0 | 3.3 | 21 |

## What they asked for, in their own words

Seven of the nine named the same one change: **one record per wallet that every page reads.**

> "Build one ledger per wallet. It records every grant (with its real cap, wallet and expiry), every revoke, transfer, escrow, payment and agent action, each with its tx. Funds, Permissions, Needs you, Check a wallet and the home page all read from it." (trust)

> "Make the site use what it already knows about my wallet, in plain words, before I pay or act. It knew I had no Venus loan but let me pay three times to be told so." (newcomer)

> "Make the passkey wallet behind a leash a permanent, visible thing." (mobile)

> "Make the connect modal fully keyboard-operable with visible focus." (accessibility)

**What they want kept:**
- **The paid-answer panel:** its three plain steps, "Nothing has left your wallet yet", and the toast that follows you after you close it ("answered. Read it").
- **Revoke:** one press, the leash drawn cut, a transaction link.
- **The leash card before a grant:** "Can touch / Cap / Ends / Cannot / Take it back", updated live.
- **The escrow job page:** a dated timeline with a transaction for each step.

## The top twenty

**How the list is ranked:**
- The score is the highest severity in a group (Nielsen, 0 to 4) times the number of reviewers who met it.
- Severity 4 goes first whatever the count, because one person losing money or access is enough.
- 292 problems fell into 62 groups: 4 at severity 4, 26 at 3, 30 at 2 and 2 at 1.

1. **passkey-unlock** (score 32, severity 4, 8 of 9): On the phone, Unlock does nothing three times with no message; the error box runs off a 390 px screen in developer words.
2. **leash-readback** (score 24, severity 4, 6 of 9): The card beside a live leash granted at 5 USDT says 'never more than the 1 USDT you approve' (the form default); 'Daily limit you signed: not read'; 'idle 5.00' when 4.50 is held.
3. **connect-keyboard** (score 4, severity 4, 1 of 9): In the connect modal Tab never leaves Close and focus is not visible, so a keyboard user cannot pick a wallet.
4. **passkey-new** (score 4, severity 4, 1 of 9): 'Make a new one instead' replaced a funded passkey wallet with no warning; after reload the old one and its money left the page.
5. **hire-reopens** (score 27, severity 3, 9 of 9): 'Hire for $0.01 a job' reopens the earlier answer; 'Ask again' then selects '$0.05 an answer, paid now', not the escrow that was pressed.
6. **counts** (score 27, severity 3, 9 of 9): One page: 'all 17 jobs for 13 outside buyers since 26 Sept', 'Outside buyers 24', '36 of 36', 'all 56 paid jobs for 24 outside buyers'; 'Answers: Not measured yet' beside '629 of 692'.
7. **precheck** (score 27, severity 3, 9 of 9): People paid up to four times to be told 'This wallet has no Venus position', though the site reads that for free.
8. **activity-gaps** (score 27, severity 3, 9 of 9): Your activity leaves out the leash grant, the revoke and the funding sends to the passkey wallet, though it promises 'every hire ... with the transaction'.
9. **home-status** (score 27, severity 3, 9 of 9): The first screen labels our own agents 'not answering' and Grid-1 'paused, lost to holding'; '35 min ago' beside 'called every 5 min'.
10. **escrow-funds** (score 24, severity 3, 8 of 9): Funds and the account value leave out $U and the money held in escrow.
11. **leash-after-grant** (score 24, severity 3, 8 of 9): Right after 'Yield-1 is on a leash', step 3 says 'Add about 0.0012 BNB first' with a bright green Send: an invitation to pay the registry fee twice.
12. **two-readings** (score 24, severity 3, 8 of 9): Check a wallet: '$1.65 idle, one thing needs doing'. The desk, same address: '$3.27 across 2 wallets', Yield-1 on duty, 'Nothing needs you'.
13. **a11y-names** (score 24, severity 3, 8 of 9): Payment radios are named 'on'; limit inputs by their values; header icons, BscScan links and filters have no names.
14. **help** (score 24, severity 3, 8 of 9): No Help or Contact in the desk, its search or the desktop top nav; searching 'help' says 'Nothing matches'.
15. **watch** (score 24, severity 3, 8 of 9): To see the agents on a shared wallet: 'Check a wallet' shows idle money only, both searches say 'Nothing matches' for an address, and the watch box exists only on the desk while disconnected.
16. **dispute** (score 24, severity 3, 8 of 9): Every screen says 'unless you dispute'; there is no Dispute button anywhere, and Help does not say how.
17. **disconnect-leash** (score 18, severity 2, 9 of 9): After Disconnect, /leash still shows the passkey wallet, its balances and history, and offers 'Withdraw to my connected wallet' with none connected.
18. **revoked-state** (score 18, severity 3, 6 of 9): A revoked Yield-1 is drawn 'acting' or 'asleep'; 'Revoked 22 Dec' is the old expiry, not the revoke (15 Dec).
19. **palette** (score 18, severity 3, 6 of 9): Search lists developer commands ('npm run sybil'), has no close on the phone, and shows keyboard hints on a touch screen.
20. **stage-truth** (score 16, severity 2, 8 of 9): The desk animation puts Guard-1's 0.05 USD1 on Yield-1, stacks labels over each other, and shows Guard-1 'on a job' while its card says 'between hires'.

## Every group, by theme

Rank is the place in the whole list. The score is the highest severity times the number of reviewers (of 9).

### 1. One record of the wallet's money and permissions

| Rank | Score | Sev | Reviewers | What they met | Where the cause is | The fix |
|---|---|---|---|---|---|---|
| 8 | 27 | 3 | 9 of 9 | Your activity leaves out the leash grant, the revoke and the funding sends to the passkey wallet, though it promises 'every hire ... with the transaction'. | src/app/app/activity/page.tsx, src/components/app/ActivityList.tsx; grants and revokes are in user_leashes (granted_at, revoked_at, revoke_tx); funding sends are recorded nowhere (LeashWizard sends them). | One per-wallet record that every page reads: answers, escrow held and released, grants, cap changes, revokes, funding sends, agent turns, each with its state, amount, deadline, action and transaction. |
| 10 | 24 | 3 | 8 of 9 | Funds and the account value leave out $U and the money held in escrow. | src/lib/core/wallet.ts (accountOf's token list has no $U), src/components/app/Funds.tsx; escrow held is in src/lib/escrow/jobs.ts. | Count $U. Add an 'In escrow' line: amount, job, release date, and its action. |
| 16 | 24 | 3 | 8 of 9 | Every screen says 'unless you dispute'; there is no Dispute button anywhere, and Help does not say how. | Copy: src/lib/hire/escrow-watch.ts:59-61, src/lib/hire/escrow.ts:110, src/app/agents/[tokenId]/page.tsx:943, src/app/help/page.tsx:241, src/app/page.tsx:418. The policy (0x9C01…6dE5, not ours) has dispute(jobId), client-only, plus 5 voters and a quorum of 3 (read from mainnet 15 Dec). On a throwaway fork the buyer's dispute was accepted, then with no votes the job still paid out after the window. | A Dispute button inside the window, worded as it works: it asks the escrow's own reviewers (5, appointed by its admin, not by us) to look; if 3 reject the work before the window closes, the money comes back, otherwise it pays out. Replace every bare 'unless you dispute'. |
| 22 | 15 | 3 | 5 of 9 | 'Put an agent on your own wallet' makes a second passkey wallet to fund; the desk header names the connected wallet while Yield-1 works on the other. | /leash copy (LeashWizard.tsx), src/app/app/page.tsx header. | Say it plainly before step 1: 'It works on a new wallet you fund and can empty at any time'. Show both wallets wherever the account is shown. |
| 26 | 12 | 3 | 4 of 9 | 'Nothing needs you' while the leashed wallet had about a day of relay gas left, and after a revoke with money left in the passkey wallet. | src/app/app/needs/page.tsx, src/components/app/NeedList.tsx. | Needs: gas runs out in N days (add BNB), money left in a wallet no agent uses (withdraw), escrow inside its dispute window. |
| 30 | 10 | 2 | 5 of 9 | 'Saved to your desk', but the desk and the agent's desk page show only 'Paid call: it answered'; the link looks like plain text. | src/components/app/Desk.tsx log rows, src/components/app/AgentDetail.tsx; the panel's 'Saved to your desk' link. | The desk row reads 'Guard-1 answered: {first line}' and opens the answer (Phase A leftover). Style the link as a link. |
| 34 | 9 | 3 | 3 of 9 | Permissions says 'No standing approvals. Nothing ... can move your tokens' while Yield-1 holds a live session on the passkey wallet; the leash row has no total cap and says '$0.50 a day' for 0.5 USDT. | src/components/x/YourApprovals.tsx:111, src/app/app/permissions/page.tsx. | List every wallet the person owns here, the passkey wallet included, with each session's wallet, cap, daily limit, used and left. |
| 38 | 8 | 2 | 4 of 9 | Three times for one job: panel 'in escrow until 05:02', job page 'Deadline 05:31', form '30 min'. 'Answered in 5.1 s' after a 40 s wait; home 'Delivered 1 s after payment'. | src/lib/hire/escrow-watch.ts (release = submittedAt + window), /hires/[jobId] (expiredAt deadline), the home 'Latest hire' card. | Name each clock once: 'pays out on', 'refund if no answer by'. Time from the press, not from the seller's start. |
| 42 | 6 | 2 | 3 of 9 | Each paid answer listed twice; escrowed jobs listed under 'Answers you paid for' as if paid; rows cut off with no cue to open. | src/components/app/Answers.tsx, src/components/app/ActivityList.tsx. | One row per event, its money state on the row, an open cue. |
| 49 | 3 | 3 | 1 of 9 | 'Account value across 2 wallets' leaves out a newly funded passkey wallet. | src/lib/core/wallet.ts (the owned wallets list). | Count every wallet made here, from the moment it holds funds. |
| 54 | 2 | 2 | 1 of 9 | After a revoke, 4.5 USDT and 0.5 USDT on Venus stay in the passkey wallet and nothing says so. | LeashWizard.tsx after revoke; Needs. | After a revoke: 'X is left in that wallet. Withdraw it.' |

### 2. The leash says what is true

| Rank | Score | Sev | Reviewers | What they met | Where the cause is | The fix |
|---|---|---|---|---|---|---|
| 1 | 32 | 4 | 8 of 9 | On the phone, Unlock does nothing three times with no message; the error box runs off a 390 px screen in developer words. | LeashWizard.tsx unlock path, src/components/x/Passkey.tsx; partly the harness (the phone had no passkey), but a person on a new device meets the same silence. | A timeout and a plain message: 'This passkey is on another device. Use that device, or ...'. Wrap the error. |
| 2 | 24 | 4 | 6 of 9 | The card beside a live leash granted at 5 USDT says 'never more than the 1 USDT you approve' (the form default); 'Daily limit you signed: not read'; 'idle 5.00' when 4.50 is held. | The total cap is not stored: user_leashes keeps daily_usdt and expiry only (src/lib/db/tables.ts:132). The card follows the form state (LeashWizard.tsx). | Store the cap at grant. With a live leash, show its terms from the record and the chain; the form appears only under 'Change'. |
| 4 | 4 | 4 | 1 of 9 | 'Make a new one instead' replaced a funded passkey wallet with no warning; after reload the old one and its money left the page. | LeashWizard.tsx:480 and remember(), which keeps one address; src/components/x/Passkey.tsx:103. | Keep every wallet made here; warn before setting a funded one aside. |
| 11 | 24 | 3 | 8 of 9 | Right after 'Yield-1 is on a leash', step 3 says 'Add about 0.0012 BNB first' with a bright green Send: an invitation to pay the registry fee twice. | LeashWizard.tsx:307 toSend, and the fee check still counting the first-action fee once it is paid (own finding 1). | After a grant the steps fold into the live leash card; Send shows only when the balance is short. |
| 17 | 18 | 2 | 9 of 9 | After Disconnect, /leash still shows the passkey wallet, its balances and history, and offers 'Withdraw to my connected wallet' with none connected. | LeashWizard.tsx remember() (localStorage). | Hide it behind the wallet that owns it; offer 'Forget on this browser'. |
| 18 | 18 | 3 | 6 of 9 | A revoked Yield-1 is drawn 'acting' or 'asleep'; 'Revoked 22 Dec' is the old expiry, not the revoke (15 Dec). | src/components/app/AgentDetail.tsx:131 shows expiry; Sections.tsx:239; poseOf has no stopped pose for a revoked leash. | Revoked at its real time with its transaction; a 'stopped' state everywhere; no 'acting'. |
| 20 | 16 | 2 | 8 of 9 | The desk animation puts Guard-1's 0.05 USD1 on Yield-1, stacks labels over each other, and shows Guard-1 'on a job' while its card says 'between hires'. | src/components/app/Office.tsx / the desk stage. | Each chip on the agent it belongs to; one state per agent from one source; no overlap at 390 px. |
| 24 | 12 | 3 | 4 of 9 | 'Sending…' for 35 to 40 s with no hint; the toast says 'confirm in your wallet' through five transactions with no count; closing the escrow panel at the wallet step showed no toast at all. | LeashWizard sends; the hire toast in src/lib/hire/asks.ts and AskHost. | Show the hash the moment it exists, 'n of 5', and what is being waited on. |
| 39 | 8 | 2 | 4 of 9 | The BNB to send moves 0.0037, 0.0031, 0.0019, 0.0012 as the page reads; Send stays armed after the funds arrive. | LeashWizard.tsx need/toSend (own finding 2). | Show 'Reading' until balances and the fee are read; disable Send once the balance covers it. |
| 48 | 3 | 3 | 1 of 9 | Setting up a 5 USDT leash cost about 0.0024 BNB (about $1) for an agent earning about $0.002 a week. | The KeyStore fee on a new passkey wallet, paid twice by design (8b51d14). | Show the set-up cost against what the agent expects to earn before the grant. |
| 59 | 2 | 2 | 1 of 9 | Change or revoke leaves the desk for the public /leash page and needs two presses. | src/app/app/permissions/page.tsx links out to /leash (plan 4.1). | Change and revoke inside the desk, one press to stop. |

### 3. Hiring asks the right question

| Rank | Score | Sev | Reviewers | What they met | Where the cause is | The fix |
|---|---|---|---|---|---|---|
| 5 | 27 | 3 | 9 of 9 | 'Hire for $0.01 a job' reopens the earlier answer; 'Ask again' then selects '$0.05 an answer, paid now', not the escrow that was pressed. | src/components/x/HireDrawer.tsx:244-254 opens the last ask; the rail default (own finding 6). | A hire button opens a fresh form on the rail its label names; the last answer sits a link away ('Your last answer'). |
| 7 | 27 | 3 | 9 of 9 | People paid up to four times to be told 'This wallet has no Venus position', though the site reads that for free. | src/components/hire/AskView.tsx; the free read exists: readVenus in src/lib/diagnose/positions.ts. | A free check before paying: 'This wallet has no Venus loan, so Guard-1 has nothing to read. Pay anyway?' Warn on a repeat question. |
| 25 | 12 | 3 | 4 of 9 | Guard-1's headline says it repays your debt; a hire buys a report. Protection is the leash, linked far down the page. | The agent page hero, src/app/agents/[tokenId]/page.tsx, and our listing text. | Two clear actions: 'Get a report, $0.01' and 'Let it repay for you'. |
| 27 | 10 | 2 | 5 of 9 | The two ways to pay contradict each other: 'your wallet asks you once' against 'five transactions'; escrow $0.01 against a single answer at $0.05 for the same answer. | Home 'How it works', the agent page pay copy, AskView. | One explanation of the two ways, the same everywhere, with why the prices differ. |
| 36 | 8 | 2 | 4 of 9 | The answer shows a row 'Paid: 4 fields'. | src/components/k/AnswerView.tsx. | Drop or rename the row. |
| 37 | 8 | 2 | 4 of 9 | Disconnected, the panel asks for an address and has no Connect; the header button behind it can't be pressed. | AskView / HireDrawer. | 'Connect your wallet' inside the panel. |
| 43 | 6 | 2 | 3 of 9 | A $0.01 escrow asks five confirmations, with steps like 'Bind it to the policy'. | src/lib/hire/escrow.ts step labels. | One step when the wallet batches; the five folded under Details with plain names. |
| 55 | 2 | 2 | 1 of 9 | The price read at open went stale while connecting; the first Pay only printed an error. | AskView price read. | Re-read the price silently on Pay. |

### 4. Any wallet, one reading

| Rank | Score | Sev | Reviewers | What they met | Where the cause is | The fix |
|---|---|---|---|---|---|---|
| 12 | 24 | 3 | 8 of 9 | Check a wallet: '$1.65 idle, one thing needs doing'. The desk, same address: '$3.27 across 2 wallets', Yield-1 on duty, 'Nothing needs you'. | /diagnose reads one wallet's idle cash; the desk adds the owned passkey wallet and the Venus supply (src/lib/core/wallet.ts). | One reading of a wallet behind both pages; when the scope differs, say so. |
| 15 | 24 | 3 | 8 of 9 | To see the agents on a shared wallet: 'Check a wallet' shows idle money only, both searches say 'Nothing matches' for an address, and the watch box exists only on the desk while disconnected. | src/components/app/WaysIn.tsx:39, src/components/shell/Palette.tsx, src/app/diagnose/page.tsx. | Any pasted address, anywhere, leads to one view of that wallet: value, agents on it, their last actions. |
| 28 | 10 | 2 | 5 of 9 | Watching someone else's wallet, the desk says 'Your agents', 'Daily limit you signed', 'Nothing needs you'. | src/components/app/Desk.tsx, Sections.tsx. | Third-person words when watching. |

### 5. Figures that agree

| Rank | Score | Sev | Reviewers | What they met | Where the cause is | The fix |
|---|---|---|---|---|---|---|
| 6 | 27 | 3 | 9 of 9 | One page: 'all 17 jobs for 13 outside buyers since 26 Sept', 'Outside buyers 24', '36 of 36', 'all 56 paid jobs for 24 outside buyers'; 'Answers: Not measured yet' beside '629 of 692'. | The 'since 26 Sept' line is the kernel-wide record (src/lib/view/record.ts); the others count this market, live. Not labelled. | Name each scope ('on the ERC-8183 kernel since 26 Sept', 'here'); one definition per figure. |
| 9 | 27 | 3 | 9 of 9 | The first screen labels our own agents 'not answering' and Grid-1 'paused, lost to holding'; '35 min ago' beside 'called every 5 min'. | 'Not answering' and the ages are copy artifacts (census refresh off; production shows it 0 times). 'Paused, lost to holding' is real (production shows it twice). | Keep the truth, but the first screen should not open on a failure label: show a working agent first. |
| 23 | 14 | 2 | 7 of 9 | 'All 838' highlighted while 141 are listed; on the phone the first agent card is two screens down. | src/app/agents/page.tsx. | Open on 'Ready'; put a card on the phone's first screen. |
| 31 | 10 | 2 | 5 of 9 | 'BNB 430.15' beside the wallet reads as a balance; it is the price. | The desk header strip. | 'BNB price $430.15', or drop it. |
| 35 | 9 | 3 | 3 of 9 | The only proof Guard-1 repays is a repay at health factor 3.00 on our demo account 95 days ago. | The agent page Performance section. | Say what it proves and what it doesn't; add a near-liquidation case when one exists. |
| 46 | 4 | 2 | 2 of 9 | 'Latest hire 18 min ago' after two hires 5 min earlier; 'answered 56 min ago' just after it answered. | Home card and agent ages (partly the copy's refresh). | Re-check on the round's own deploy. |
| 60 | 2 | 2 | 1 of 9 | 'Recommended' puts our own agent first; the conflict is not explained. | src/app/agents/page.tsx order. | Say why it ranks first, or rank by the same rule as everyone. |

### 6. Getting around

| Rank | Score | Sev | Reviewers | What they met | Where the cause is | The fix |
|---|---|---|---|---|---|---|
| 14 | 24 | 3 | 8 of 9 | No Help or Contact in the desk, its search or the desktop top nav; searching 'help' says 'Nothing matches'. | src/components/app/nav.ts, AppFrame.tsx, src/components/shell/Palette.tsx. | 'Get help' in the desk, the top nav and search, with who answers and when. |
| 19 | 18 | 3 | 6 of 9 | Search lists developer commands ('npm run sybil'), has no close on the phone, and shows keyboard hints on a touch screen. | src/components/shell/Palette.tsx. | Buyer results only; a close button; touch hints on touch. |
| 21 | 15 | 3 | 5 of 9 | The phone tab bar has no Permissions, so stopping an agent needs search. | src/components/app/nav.ts. | Permissions (or 'Stop an agent') one tap away. |
| 29 | 10 | 2 | 5 of 9 | Grey skeletons for 10 to 17 s on the desk and Funds; nav clicks with no feedback for 3 s. | Partly the copy (reads go through the fork); re-measure on the deploy. | Measure on the deploy; show what is read first. |
| 44 | 6 | 2 | 3 of 9 | For 1 to 3 s after a load the header shows 'Your desk' beside 'Connect wallet'. | The public header and the reconnect (Phase 0 leftover). | The last-known address with a reconnecting mark. |
| 45 | 6 | 3 | 2 of 9 | Two desks (/app and /desk) and two shells; desk actions throw you to public pages. | Plan 4.1. | One frame, one desk. |
| 52 | 2 | 2 | 1 of 9 | On the phone the header has only a menu; Connect and Disconnect are deep inside it; the first menu tap after a load is ignored. | The public header. | Wallet state visible in the phone header. |
| 56 | 2 | 2 | 1 of 9 | The desk opens on 'Reading', 'BNB Not read', then the heading swaps and the layout jumps. | src/components/app/Desk.tsx. | Hold the layout; no 'not read' while reading. |
| 58 | 2 | 2 | 1 of 9 | 'Reading your earlier answers…' never resolved for one reviewer. | src/components/app/Answers.tsx:96 fetch has no timeout. Not reproduced 15 Dec: all 12 test wallets answer in under 0.7 s. | A timeout and a 'Read again'. |
| 61 | 1 | 1 | 1 of 9 | The home page is the same for a returning person with agents and escrow. | src/app/page.tsx (plan 4.1). | Show the signed-in person their desk. |
| 62 | 1 | 1 | 1 of 9 | A page briefly drew at 40% width, blurred, during navigation. | src/app/template.tsx. | Check the route fade. |

### 7. Words

| Rank | Score | Sev | Reviewers | What they met | Where the cause is | The fix |
|---|---|---|---|---|---|---|
| 32 | 9 | 3 | 3 of 9 | One price appears as '$0.01', '0.01 $U', '0.05 USD1', 'USDT', '$0.50 a day'; $U is never explained; dates as '22/12/2026' and '22 Dec, 05:39 UTC'. | Site-wide. | Dollars first, the token once; one date format. |
| 33 | 9 | 3 | 3 of 9 | x402, ERC-8004, ERC-8183, KeyStore, relay, session, Permit2, EIP-7702 shown to buyers. | Agent page, pay panels, Permissions. | Plain words in the flow; the standard one tap away. |
| 40 | 6 | 2 | 3 of 9 | '1 minutes later'; the desk footnote 'A look is a scan to the place it reads...'; 'Guard-17 days'. | Home, desk footnote, escrow step label. | Rewrite. |
| 47 | 4 | 2 | 2 of 9 | /record is 16,500 px with no search, and lists a buyer's wallet publicly with nothing said at payment. | src/app/record/page.tsx. | Search by wallet or agent; say at payment that hires are public. |
| 51 | 2 | 2 | 1 of 9 | One page has three names (Live, Live market, Record); a single answer is called a hire; 'Check a position' against 'Check a wallet'. | Site-wide. | One name per thing. |

### 8. Access

| Rank | Score | Sev | Reviewers | What they met | Where the cause is | The fix |
|---|---|---|---|---|---|---|
| 3 | 4 | 4 | 1 of 9 | In the connect modal Tab never leaves Close and focus is not visible, so a keyboard user cannot pick a wallet. | src/components/wallet/pick.tsx. From the tool's report; confirm with a real keyboard. | Focus order through the wallets, a visible focus ring. |
| 13 | 24 | 3 | 8 of 9 | Payment radios are named 'on'; limit inputs by their values; header icons, BscScan links and filters have no names. | AskView radios, LeashWizard inputs, AppFrame/WalletChip icons, TxLink (src/components/app/parts.tsx:31) (own finding 9). | Name every control. |
| 41 | 6 | 2 | 3 of 9 | The price card's value wraps to six lines; the tab bar covers a filter; a clipped placeholder; the leash label 1000 px above its inputs. | Agent page side card, Activity, /diagnose, /leash. | Fix each. |
| 50 | 2 | 2 | 1 of 9 | Agent state shown by a coloured dot only; public pages move with no pause; 'Revoke now' about 3.3:1; focus not moved to a new answer; agent cards without headings. | Sidebar, characters.css, the danger button, AskView, AgentCard. | Fix each. |
| 53 | 2 | 2 | 1 of 9 | Text inputs show only a faint glow on focus. | system.css field focus. | A visible focus ring. |
| 57 | 2 | 2 | 1 of 9 | 'Hover a cell for the turn' on a phone. | The 32-turn strip. | Tap to open. |

## Found by us, not by the panel

These come from repairing the copy and running every flow by hand on 15 Dec. Items 1, 2 and 6 are also in the groups above.

1. **The leash asks for BNB it already has:** `LeashWizard.tsx:307` (in `leash-after-grant`).
2. **The BNB estimate moves while the page reads:** in `bnb-moves`.
3. **Two wallet readings.** `useWallet` keeps its state per component (`src/lib/chain/wallet.ts:159`). A connect in one place reaches the others only through provider events: on /leash, the header still said "Connect wallet" after the page connected. Plan 4.1 moves the identity to the root.
4. **Stopping takes two presses after a reload.** "Unlock to revoke" only unlocks; "Revoke now" comes 10 to 20 s later.
5. **A failed agent turn shows the relay's raw words:** "Could not finish: An error occurred while executing calls." It doesn't say why (the wallet could not pay gas) or what to do.
6. **The chosen way to pay is lost on "Ask again":** in `hire-reopens`.
7. **A slow seller after payment.** When the seller took over 45 s, `src/app/api/x402/relay/route.ts:91` gave up after the payment had moved.
   - The late answer is recorded nowhere.
   - The seller's error is dropped.
   - The person reads "we could not tell whether it settled", which can be checked.
8. **An escrow delivery failure leaves no trace.** `src/app/api/escrow/jobs/route.ts:56` runs `deliver()` in `after()` and swallows its error. The job stays funded with no note, and the buyer watches "working" until the refund window.
9. **Two header buttons have no name:** in `a11y-names`.
10. **Yield-1's page offers no way to put it to work.** /agents/344122 has no link to the leash.

## What came from the copy, not the product

- **"Not answering" on the home page:** the copy's census refresh is off, so answer ages only grow. The live site shows it 0 times, the copy 4 times (checked 15 Dec). "Paused, lost to holding" is real: the live site shows it twice.
- **"Called every 5 min" against "last call 37 min ago",** and the stale "latest hire": the same cause.
- **Slow loads (10 to 17 s of skeletons):** every read goes through the fork to a public node. Re-measure on the round's own deploy before acting.
- **The silent passkey unlock on the phone:** the phone context had no passkey, because each browser context has its own test authenticator. A person on a second device meets the same thing, so the silence is a product fault. Its frequency on the copy is not.
- **"Reading your earlier answers…" stuck:** not reproduced. All 12 test wallets' answers read back in under 0.7 s on 15 Dec. The missing timeout is real.
- **The counts:** the reviewers' own hires moved the live counts during the round (24 outside buyers, 36 jobs). The contradiction itself is in the code: the "since 26 Sept" line counts the whole kernel, the others count this market, and neither says so.

## What the next round changes in the test setup

- The test wallet's "reject" and "slow" modes reset on every navigation, so one reviewer's rejection never reached a later signature. They will be kept in the browser's storage.
- Briefs will say the phone has no passkey yet, as on a new device.
- Run the blind pairs (transaction feedback, revoke, positions, activity, the paid answer) and the tree test for plan 4.1. Neither was run in R1b.

## Order of work for Phase 4

The panel's order, grouped so each batch ships whole and can be checked on the fork:

1. **Money that adds up:**
   - one record per wallet (activity, funds with $U and escrow, the passkey wallet counted, needs, permissions over every owned wallet);
   - Dispute where the contract allows it (`dispute(jobId)` on the policy);
   - escrow clocks named once.

   Ranks 8, 10, 16 and the rest of theme 1.
2. **The leash tells the truth:**
   - store the cap and read terms back from the record;
   - no Send after a grant;
   - revoked as revoked, with its real time;
   - unlock that fails out loud;
   - never set aside a funded wallet;
   - forget on disconnect.

   Ranks 1, 2, 4, 11, 17, 18 and the rest of theme 2.
3. **Hiring asks the right question:**
   - a hire button opens a fresh form on its own rail;
   - a free check before paying;
   - Guard-1's two actions;
   - one explanation of the two ways to pay;
   - Connect inside the panel.

   Ranks 5, 7 and theme 3.
4. **Any wallet, one reading:**
   - a pasted address goes to one view, anywhere;
   - Check a wallet and the desk read the same thing;
   - counts with their scope named.

   Ranks 6, 12, 15 and themes 4 and 5.
5. **Getting around and words:**
   - Help in the desk and search;
   - Permissions on the phone bar;
   - buyer-only search;
   - then the shell work of plan 4.1 after its tree test.
6. **Access:** the connect modal's keyboard trap first (confirm it with a real keyboard), names on every control, visible focus.

Batches 1 to 3 are the founder's own complaints made specific: "the feedback mechanism is very very poor", "even when i pay an agent for answer the feedback was very very bad", and the desk that feels forced.
