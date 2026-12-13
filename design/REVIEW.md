# Review log

Each round: what was shot, the calibrated jury's scores, the blind pairs, and what changed. The jury is the studio's (calibrated 27 Nov 2026: award winners average 6.94 on its scale, premium templates 5.68, ordinary sites 4.07). The bar is 7.5.

## Round 1, 13 Dec 2026, production build of 4177bd3

**Shot:** home, /agents, an agent page, /activity, and the app watching our demo account (Desk, an agent page, Permissions, Funds), at 1440 and 390, on live data.

**Jury:** seven fresh judges (art director, UX designer, creative developer, brand strategist, motion designer, typographer, product designer). Each was anchored on three library captures: landonorris.com for Site of the Year, xapobank.com for Honorable Mention, and moneyminder.com for ordinary.

| Part | Trimmed weighted | Design | Usability | Creativity | Content |
|---|---|---|---|---|---|
| Public site | 5.61 | 5.54 | 5.82 | 5.32 | 5.94 |
| App | 6.00 | 5.98 | 5.78 | 6.60 | 5.66 |

**AI-made test:** all seven judges said "AI coding assistant" for both parts.

**Arena:** blind pairs with sides shuffled, and each key opened only after judging. We won 4 of 15.

| Pair | Ours | Against | Result |
|---|---|---|---|
| d01 | Desk | Pixel Agents | lost 6.8 to 7.9 |
| d02 | Agent page | Manus | won 7.5 to 7.2 |
| d03 | Desk | Devin | lost 6.8 to 7.6 |
| d04 | Agent page | Linear agents | lost 7.5 to 8.2 |
| d05 | Funds | Jupiter portfolio | lost 6.2 to 7.8 |
| d06 | Permissions | revoke.cash | lost 6.1 to 7.1 |
| d07 | Home | Marque (captured fresh 13 Dec) | lost 7.4 to 7.6 |
| d08 | Home | Pokter (fresh) | won 7.4 to 5.7 |
| d09 | /agents | app.virtuals.io | won 7.4 to 5.5 |
| d10 | /activity | Notion AI | lost 6.6 to 8.0 |
| p01 | Desk, phone | Grok companion app | lost 6.2 to 7.5 |
| p02 | Agent page, phone | Manus | won 7.2 to 5.5 |
| p03 | Home, phone | Marque (fresh) | lost 7.4 to 7.6 |
| p04 | /agents, phone | Pokter (fresh) | lost 6.0 to 7.8 |
| p05 | Desk, phone | Duolingo | lost 6.2 to 8.7 |

**What every judge said**

The scenes are the one original, memorable idea, called "the strongest thing in the product". What was found against us:

- **Scenes:** the replayed Range-1 scene showed BNB at 780 while its caption said 450.5, so it read as a contradiction. Its bubble covered the scene's own figures. The scenes sat three containers deep.
- **Copy:** machine-literal lines throughout ("Each drawn as its own record stands", "Only 0 USDT is idle above..."). The same sentence appeared in up to four places.
- **Demo state:** the address pill sat beside "Connect your wallet", so the page contradicted itself. The one item that needs the owner sat below the fold.
- **Home hero:** a log card with truncated machine text over a loose cluster of characters, with no staged moment.
- **Phone /agents:** the first card showed an empty panel, the tab row was cut at "Checked 1", and the status line broke apart.
- **Permissions:** no summary, and no visible revoke.
- **Funds:** unlabelled range bars.
- **Not acted on yet:**
  - the template section order of the long home page;
  - one typeface for every role;
  - outside agents wearing our characters;
  - truncated labels on /record and /activity.

**Changed after round 1:**

- **Scenes:**
  - a replay is marked on the stage itself ("Replay, 23 Sept") as well as in its tag;
  - the bubble is a caption docked under the scene, never over it;
  - scene stations lost their card, so they sit straight on the floor;
  - the last action is said once.
- **Copy:**
  - "Drawn from their own records. They move only when they act.";
  - Yield-1 now says "Nothing to supply: ...".
- **Demo:**
  - the wallet chip reads "Demo account";
  - a one-line note with "Connect yours";
  - Needs you comes first, as a single line on phone;
  - a fade above the phone bar.
- **Phone /agents:**
  - faces sit at the top of their column;
  - the four views fit the width;
  - the status line is one sentence, with the testnet note on its own line.
- **Permissions:** a summary strip (live sessions, next to end, KeyStore agrees), and an owner-only Revoke on each live session.
- **Funds:** range bars labelled with the price and the range's ends; "Out of range" is a pill.
- **Home hero:** one large stage. Our agents take turns replaying their last real action from their own records, dated, with a picker and "Watch them live".

## Round 2, 13 Dec 2026, production build of 24c8918

Same shots, same anchors, seven new judges.

| Part | Trimmed weighted | Design | Usability | Creativity | Content |
|---|---|---|---|---|---|
| Public site | 5.95 (round 1: 5.61) | 5.82 | 6.08 | 5.86 | 6.12 |
| App | 6.02 (round 1: 6.00) | 6.08 | 5.72 | 6.58 | 5.46 |

**AI-made test:** all seven still said "AI coding assistant".

**Arena:** 4 of 15 won.
- Wins: Pokter, app.virtuals.io, and Manus (desktop and phone).
- Lost narrowly: Marque, 7.3 to 7.6 on desktop and 7.4 to 7.6 on phone.
- Lost clearly: Grok's companion app on phone (6.0 to 7.5), Duolingo (6.0 to 8.6), Pixel Agents, Devin, Linear agents, Jupiter and revoke.cash.

**What the app judges agreed on**

- A replay that plays by itself puts a past price beside today's text, and the scene reads as wrong about the present. The fix they asked for: show now by default and replay on demand.
- The need is written in protocol words and has no action.
- "Replay" is said four times.
- The phone desk does not lead with a scene.
- There are no figures at the top of the desk.
- The agent page's right column is empty.

**Changed after round 2:**

- **Scenes:** they open on now. "Replay its last action" runs on demand, marked once.
- **Needs:** written in the owner's words, with the record behind "Details".
- **Desk:** opens on three figures (loan health, positions in range, idle cash). On phone the scene leads.
- **Agent page:** its facts fill the right column.
- **Home:** the stage is given more of the hero, and the link paragraph is cut.

## Round 3, 13 Dec 2026, production build of 83d3f62

| Part | Trimmed weighted | Design | Usability | Creativity | Content |
|---|---|---|---|---|---|
| Public site | 5.96 (5.61, then 5.95) | 5.86 | 6.02 | 5.92 | 6.04 |
| App | 6.25 (6.00, then 6.02) | 6.18 | 6.16 | 6.70 | 5.62 |

**AI-made test:** all seven still said "AI coding assistant".

**Arena:** 3 of 15 won.
- Wins: Pokter, app.virtuals.io, and Manus on phone.
- Lost narrowly: Marque, 7.3 to 7.6 on both widths.
- Lost to Grok's companion app on phone, 6.3 to 7.4.

**A capture fault:** these captures show the home hero's fallback cast, not the staged scene. The build's 4 s read of our agents' runs timed out, so the page fell back. The timeout is now 12 s.

**What stands between us and the bar (7.5), in the judges' words across all three rounds:**

- **The shell is the stock dark dashboard kit:** sidebar, Ctrl K pill, pill chips, one tight grotesk for every role. Every round, every judge called both parts AI-made. That calls for a type and identity decision through the studio's concept process, not more polish.
- **The demo account looks stalled:**
  - 0 of 3 positions in range;
  - Range-1 out of cap for 81 days;
  - a $0.06 loan;
  - $0.92 idle.

  These are true readings of a tiny wallet, and the judges read them as "the product failing". They need the founder: fund the demo, give Range-1 a fresh cap, and keep at least one agent acting.
- **Market cards carry 7 to 10 lines of small grey text;** outside agents wear our characters; labels truncate on /record and /activity.
- **The long home page follows the template's section order;** the judges want the escrow story told as one staged scene.
