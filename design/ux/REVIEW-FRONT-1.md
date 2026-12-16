# Front door review, round 1 (16 Dec 2026)

The founder rejected the live first screen of 15 Dec ("YOU MADE THE FRONT PAGE WORSE") and asked for deep research into the best type of front page, then blind reviewers. Today's page was put back (366e73e), and two directions were built as lab pages (487ddbb) on their own deploy, mandate-l1ux2jb8f, with www.mandatemarkets.com untouched.

- **A, the instrument:** every listed agent as a light in a ring, with three of our agents' instruments beside it.
- **B, the board:** one line of words with the wallet check, three instruments in a row, then the board of agents for hire.
- **Control:** today's front page.

## Who reviewed, and how

Ten fresh agents with no build context.

| Reviewer | What they did |
|---|---|
| Five jury judges (art director, UX designer, product designer, brand strategist, creative developer) | Scored blind first screens (desktop and phone) of A, B, the control, TermiX, Polymarket and ultrasound.money. Awwwards rubric (Design 40, Usability 30, Creativity 20, Content 10), calibrated against three anchors. Trimmed mean. Each also said whether a studio or an AI made each page. |
| One arena judge | 13 blind side-by-side pairs, sides shuffled. |
| Three strangers in character (a DeFi borrower, a fintech newcomer, a BNB Chain ecosystem judge) | A five-second test, then the full pages. |
| One detail specialist | Checked the live pages. |

The keys were opened only after every result was in.

## Jury (trimmed weighted mean; the studio bar is 7.5)

| Page | Score | Design | Usability | Creativity | Content | Called AI-made |
|---|---|---|---|---|---|---|
| TermiX | 7.07 | 7.40 | 6.80 | 7.00 | 6.50 | 0 of 5 |
| A | 6.42 | 6.30 | 5.90 | 7.00 | 6.80 | 5 of 5 |
| Polymarket | 6.40 | 6.20 | 7.90 | 4.40 | 7.30 | 0 of 5 |
| ultrasound.money | 6.30 | 6.50 | 5.70 | 6.80 | 5.90 | 0 of 5 |
| B | 5.77 | 5.70 | 6.30 | 4.60 | 6.80 | 5 of 5 |
| Control | 5.03 | 4.90 | 3.80 | 6.40 | 6.10 | 5 of 5 |

None reached 7.5.

## Arena (13 blind pairs)

- **Control:** won all 3 desktop pairs.
- **A and B:** each won 2 of 3 desktop pairs (against ultrasound and Flightradar24) and lost narrowly to Polymarket.
- **Phone:** A and B lost all 4 phone pairs, because neither put an action on the first phone screen.

## Strangers

- **Wei, BNB ecosystem:** ranked A, B, control.
  - Called A "alive".
  - Asked for the honest funnel (840 listed, 175 answered, 28 for hire).
  - Flagged 28 against 34 ready, and five agents with an identical record.
- **Ana, fintech newcomer:** ranked control, B, A.
  - She trusted the control's escrow steps and leash table.
  - The ring meant nothing to her.
- **Dami, DeFi borrower:** ranked B, control, A.
  - Said B "gets to my problem fastest".
  - Called the control's lower half the best part of all three.
  - Said the word "AI" lowers his trust.

## Detail pass, the HIGH findings

1. **S1.** A failed read was cached as "Ready to hire 0".
2. **S2.** An overdue agent still said "Watching".
3. **S3.** The lede promised a leash for every hire, though most hires are one paid answer.
4. **S4.** Range-1 has been out of range since September, with its cap spent. Raising the cap is the founder's decision.
5. **S5.** "432.0 BNB in USDT" could be misread as a quantity of BNB.
6. **A1.** The ring's lights were coloured by job, while its legend described answer state.
7. **A2.** "175/175" read as every agent answering.

## Found along the way

- **Shared wallet records.** Four agents paid at one wallet each showed that wallet's whole record as their own. `warmKernelRecords` built its map before the escrow quotes had loaded. Fixed in 71dcb86.
- **The 28 against 34 count.** Both pages use one predicate. The difference came from pages cached at different times.
- **Today's page on a phone is broken** (mandate-next):
  - the two-column hero never collapses;
  - the character names run together;
  - the headline breaks one word per line.

## What round 2 changed (71dcb86)

One shared body under two first screens:

- **C:** B's clear first screen. Guard-1 at work sits beside the words.
- **A2:** the ring as the hero, coloured by answer state. "28 ready to hire, of 840 listed" sits in its middle, and the funnel beside it.

Both share:

- our agents at work, the board, and the control's three trust sections (escrow, the limits on your wallet, the record of failures);
- every HIGH finding above that code can fix;
- no corner notches, pill tags or mono captions;
- an action on the first phone screen.

The round 2 deploy is mandate-p06h61hdm, and its record is REVIEW-FRONT-2.md.
