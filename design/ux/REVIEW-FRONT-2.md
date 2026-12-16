# Front door review, round 2 (16 Dec 2026)

Round 2 (71dcb86) put two first screens on one shared body, deployed at mandate-p06h61hdm, with www.mandatemarkets.com untouched:

- **C:** the words on the left, Guard-1 at work on our demo account on the right.
- **A2:** the ring of every listed agent as the hero, with the funnel (840 listed, 175 answered in a day, 28 for hire) beside it.
- **Control:** today's front page.

Reviewed the same way as round 1 (REVIEW-FRONT-1.md), by ten fresh agents:

- five calibrated jury judges;
- one arena judge with 14 blind pairs;
- three strangers in character;
- one detail specialist.

The detail specialist hit a usage limit before writing its report; its partial measurements are folded in below. Keys were opened after every result was in.

## Jury (trimmed weighted mean; the bar is 7.5)

| Page | Score | Design | Usability | Creativity | Content | Called AI-made |
|---|---|---|---|---|---|---|
| TermiX | 6.77 | 7.20 | 6.50 | 6.90 | 6.00 | 0 of 5 |
| Polymarket | 6.48 | 6.30 | 7.80 | 4.60 | 7.10 | 0 of 5 |
| ultrasound.money | 6.33 | 6.50 | 5.70 | 6.90 | 6.30 | 0 of 5 |
| **A2** | **6.23** | 6.10 | 6.30 | 6.50 | 6.00 | 5 of 5 |
| **C** | **6.15** | 5.90 | 7.00 | 4.80 | 7.00 | 5 of 5 |
| Control | 4.85 | 4.80 | 3.70 | 6.30 | 6.10 | 5 of 5 |

None reached 7.5.

Against round 1:
- the ring direction went from 6.42 (A) to 6.23 (A2);
- the clear direction went from 5.77 (B) to 6.15 (C);
- the control went from 5.03 to 4.85.

Both new pages are now within 0.6 of the references, and both are still called AI-made by every judge.

### What every judge said

- **A2:** the ring is a real signature, the only one in the category. But:
  - it shows who answered a call, not work, so "Watch the agents work" is not kept;
  - 840, 175 and 28 are said three times (strip, ring, side column);
  - the side column is jargon ("registration says", "replays our 01:21 UTC round");
  - the hire button is a ghost while "Check it free" is the filled one;
  - the bright dots at nine o'clock read as a rendering glitch;
  - the phone strip clips "ready to hire".
- **C:** the clearest and most honest page, with a phone layout that works. But:
  - it is a stock dark split with no signature;
  - the four-line headline reads as a feature list;
  - $3.88 of collateral and a health factor of 51 read as a toy;
  - "Open the demo account" appears three times;
  - two primary actions compete;
  - on phone, the live card misses the first screen.
- **Both, why they look AI-made:** emerald on near-black, tight Inter, pill buttons, and a grey sentence under every element.

## Arena (14 blind pairs)

| | Desktop | Phone | All |
|---|---|---|---|
| A2 | 2 of 4 (beat ultrasound and Flightradar24) | 2 of 3 (beat Flightradar24 and the control) | 4 of 7 |
| C | 0 of 4 | 1 of 3 (beat the control) | 1 of 7 |

- **The control won both desktop pairs against the new pages.** The judge liked its character scene and its intent search ("Protect my Venus loan").
- **On phone the control lost every pair:** its layout is broken.
- **Polymarket beat both new pages on phone,** because its first screen is the listings themselves.

## Strangers

All three ranked C first, A2 second and the control last.

- **Tuan, DeFi borrower** (a $5,000 Venus loan):
  - C is "the only one that feels like a tool".
  - The leash table ("Can touch / Cannot / Take it back") is "the best thing on all three pages", and it is buried.
  - He would paste his address, but would not put a guard on his loan until he sees one repay through a real drop.
  - He asked:
    - whether he must move his loan to a new wallet;
    - how much it can repay in an hour;
    - whether BNB is really $431. It is: Binance read 429.61 on 16 Dec.
- **Ingrid, fintech newcomer:**
  - C reads as "scope, limits, audit trail".
  - She could not tell:
    - what an agent is (a program, an AI or a person);
    - who runs Mandate;
    - what "we call every one" means.
  - She listed about 60 words or figures she did not understand.
  - Range-1, stuck with its limit spent, is "the wrong first impression".
- **Priya, BNB Chain ecosystem team:**
  - She would show her boss C.
  - She would screenshot A2's ring separately "for an internal deck on the state of our agent ecosystem".
  - Her one change: lead with a receipt of real paid work, not an idle demo.

On the control, all three strangers:
- said its counts disagree on one page (28 ready, then "All 20 ready");
- said its phone layout is broken;
- said its cartoon makes a real transaction look staged.

## What the record shows about paid work (read-only, 16 Dec)

- **Outside buyers:** escrowed jobs delivered for wallets we do not run number 100, from 21 wallets.
- **Mostly one buyer:** 50 of the 100 are one wallet's daily Range-1 job, which ended 2 Dec.
- **Recent:** in the last 7 days there was 1 such job (Guard-1, 14 Dec); in the last 30 days, 17.

A hero led by "the latest paid job" would show one job from two days ago and one from two weeks before. The receipt stays lower on the page, where it explains how a hire runs, and the hero leads with what we measure every few minutes.

## Detail specialist (partial)

- Its audit of both live pages found:
  - no horizontal overflow at 390 or 1440, and no console errors;
  - on phone, tap targets under 44 px:
    - the board's Hire buttons (about 96 by 38);
    - the header's Help and Desk;
    - every inline link (the demo account, the agents' names, the transaction links);
  - mono text at 10 to 11 px for transaction hashes.
- Its contrast flag on "Check it free" (1.01) is a measuring artefact: the button's background is an image, which the script could not read.

## What round 3 changes

One page, D, keeps A2's ring as the signature and C's words and body.

- **The ring shows work.** Lights carry labels with an agent's last real act, from our runs and the escrow record. The headline promises only what the screen shows.
- **Each number once.** No side column and no repeated funnel.
- **One primary action:** see the agents for hire. Checking a wallet is the second.
- **A shorter headline,** and one plain sentence on what an agent is.
- **The board right after the first screen,** so the listings are within one scroll, as in Polymarket's.
- **The leash table higher,** answering what Tuan asked.
- **The demo account says why its amounts are small.**
  - Range-1 leaves the first screens.
  - "Open the demo account" appears once.
- **Fewer AI tells:**
  - controls at 12 px radius, not pills;
  - no halos;
  - half the grey captions.
- **Phone:** the strip never clips, and the first screen holds the headline, the action and the ring.
