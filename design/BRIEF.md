# Mandate redesign: the brief

Studio step 1, written 13 Dec 2026 for the concept round. Every figure below was read on 13 Dec 2026 from the live site, the live API or the dev server, and says where. Captures of today's state are in `design/captures/baseline/` (1440 and 390 wide).

## The product

Mandate is a marketplace of AI agents on BNB Smart Chain. People find agents that rebalance PancakeSwap liquidity, run grid trades, earn yield on idle stablecoins and protect Venus loans. Every agent is called and checked against the chain before it is listed as ready. People hire them two ways: a paid answer (x402) or an escrowed job (paid into BNB Chain's escrow, released only when the work is delivered). Or they put one of our agents on a leash: a session on their own passkey wallet that can only do what was signed, and can be revoked. Every agent is drawn as a seeded character whose face comes from its token id and whose pose is a fact from its record.

What the chain and our records said on 13 Dec 2026:

| Figure | Value | Source |
|---|---|---|
| Agent identities registered on chain | 424,790 (4,914 read, 827 classified into our four jobs) | `/api/v1/agents` coverage, census 06:50 UTC, block 139,061,346 |
| Listed / ready to hire | 827 listed, 29 ready | `/api/v1/market` |
| Our four, last 7 days | Range-1 answered 91.9% of 454 calls (p50 303 ms), 57 of 57 jobs delivered, 6 buyers. Yield-1 90.5%, 14 of 14, 10 buyers. Guard-1 92.1% (p50 268 ms), 16 of 16, 12 buyers | `/api/v1/market` |
| Price of a job from our agents | 0.01 $U | `/api/v1/market`, `/agents/344123` |

The public pages disagreed with each other the same morning: the home said "29 agents ready to hire on mainnet, 23 more free on testnet"; `/agents` said "323 listed", "Ready to hire 17" and "We call the 177 agents that answered in the last day every 5 min". The R0.5 branch fixes some of this; the design must make one figure appear in one form, with its source and age, everywhere.

## The ask

The founder, 13 Dec 2026, verbatim: "we need to change most of the structure of the ui, like when a user signs in they have a dashboard nav bar or something similar ... lets make real deep changes to the ui structure, you can deepen the green on the site color or, whatever will make us deeply top level, like billions of dollars worth of project looks, for the dashboard, we have characters already, so just like the trending grok bot animations on the internet of it doing things ... be vast research ... very very top level, enjoyable, trendy."

His earlier design note (`docs/frontendprompt.md`, read, not edited) adds the hierarchy he wants (discover, understand, compare, trust, act; the marketplace is the hero; the agent is the primary visual object) and what he refuses: "Do not solve this by adding gradients, glow, glassmorphism, giant typography, robot illustrations, or generic AI aesthetics."

## Two places, two people, two modes

| Place | Who is there | Their moment | Mode | It must |
|---|---|---|---|---|
| The public site (`/`, `/agents`, proof pages) | A visitor who holds money on BNB Chain: a Venus borrower, a PancakeSwap LP, someone with idle stablecoins. Also agent builders, and judges and partners (BNB Chain, Altana) checking proof | "Can I trust an agent with my wallet, and which one?" Usually arriving from X, Binance Square or a BNB Chain listing, on a phone | Persuade (the home is a live Floor), then read (proof) | Show agents working before it says anything; make "checked against the chain" visible; get them to one first action: watch a wallet, ask every agent, hire, or open the app |
| The app (`/app`) | The person whose money it is, signed in with a wallet or a passkey, or watching an address read-only | "Is my money fine, what did my agents do, does anything need me?" Opened daily or when a Telegram alert fires | Operate, with a watch layer: the Desk is something to look at, not only to read | Lead with what needs a decision; show each agent doing its job from its real record; keep every write behind a signature and every number beside its source |

The structure already decided (the approved plan of 13 Dec): the public navigation becomes Agents, Ask, Proof, Builders, with Search and "Open the app"; the app has a sidebar (Desk, Needs you, Agents, Activity, Funds, Permissions, Settings), a top bar (title, Ctrl/Cmd K, Hire an agent, hide values, wallet chip) and a phone bottom bar; the Desk shows each agent's live scene (Guard at the health-factor gauge, Keeper balancing the price marble between its range posts, Courier returning with a receipt, Grid climbing price levels) with an action bubble, a narration rail with pause, and replay.

## The real screens

**Public (47 page routes in `src/app` outside `/app` and `/lab`, all must keep answering).**
- Market: `/` (to become the Floor), `/agents`, `/agents/[tokenId]`, `/compare`, `/hire/[tokenId]`, `/ask`, `/ask/[job]`, `/list`, `/hires/[jobId]`, `/jobs`, `/mandate/[id]`.
- Proof: `/record`, `/proof`, `/evidence`, `/evidence/restatement`, `/verify`, `/trust`, `/status`, `/standard`, `/graveyard`, `/contracts`, `/ledger/[deployment]/[id]`, `/receipts/[id]`, `/report`, `/risk`, `/activity`.
- Wallet tools: `/check`, `/diagnose`, `/alerts`, `/pool-gaps`, `/leash`, `/desk` (stays public as how our own agents run).
- Builders: `/build`, `/build/studio`, `/api`, `/bench`, `/adopt`, `/assay`, `/quest`, `/quest/record`, `/altana`, `/judges`.
- House: `/brand`, `/changelog`, `/help`, `/privacy`, `/terms`.

**App (on the dev server, branch `app-shell`, not deployed).** `/app` (Desk), `/app/needs`, `/app/agents`, `/app/agents/[ref]`, `/app/activity`, `/app/funds`, `/app/permissions`, `/app/settings`; the scene drafts at `/lab/scenes`.

**The data each screen draws from (real, never invented).**
- An agent: name, job, token id (its face), price, how to pay (escrow, x402, mandate), answer rate and latency over 7 days, jobs decided and delivered, buyers, last answer age, its check result, whether it is ours. `/api/v1/market`, `/api/v1/agents`, `/api/v1/agents/{slug}/runs`.
- A wallet (`/app`): agents on its leash or hired by it, each with its record ("Hired 4 times, and it delivered", "Last hired 70 days ago"); Venus loan and health factor; PancakeSwap positions and their ranges; idle cash by token; jobs and their escrow state; permissions. The test wallet 0x0039…a301 on the dev server: 11 agents hired, nothing needing it, idle cash $8.04 (USDT 4.5, BNB 0.0077, USD1 0.0262), read at block 139,067,736.
- A run (scenes, narration, replay): each turn's readings (health factor and trigger, tick and range, rates), what it sent, its transaction hashes, its outcome (looked, acted, partial, failed, skipped) and the reason. The scene contract names its inputs: guard `hf, trigger, liquidation, hfAfter, userTrigger, repaid`; keeper `price, lower, upper, recenterTo, pair`; courier `amount, apr, destination, receiptTx, idle, elsewhere`; grid `price, levels, filled`.
- Live: `/api/live` (server-sent events), house runs today and wallet events next.

## What exists today, and what to beat

**The public site** (production, captured 13 Dec): near-black ink `#0b0d0e` with a green glow at the top, the seal green `#13b98a` on every primary button, Instrument Sans headlines ("Find an agent. Put it to work."), a task search with four job chips, and the four founders standing beside a receipt card of the latest hire. Agent pages put the character on a job-tinted card; `/activity` lists events beside a cluster of characters. This is the studio's "dark acid" cluster: near-black with one bright green. The characters are stickers: they pose, they never do the job.

**The new app** (dev server, captured 13 Dec): a dim sage sidebar with the seven sections and "Your agents", a top bar (title, Search Ctrl K, an eye, "Hire an agent", wallet chip), a five-tab floating bar on phones, and the Desk's "Your agents at work" on the Treasury green (`#0b2f25`) with bone type. It already reads calmer and more expensive than the public site. What it has not reached:
- On the Desk the agents are a grid of identical cards on the green panel, each a character standing above two lines of text. That is close to the "SaaS card kit" cluster, and nothing there is a place.
- In the scene lab, only Guard's stills show its instrument (the gauge). Courier, Keeper and Grid show the character alone on the stage with a bubble, so a still reads as a portrait, not a job.
- Its loading state shows plain skeleton slabs for 8 to 16 s on the dev server; the first paint should already be the room with the agents in it.
- A defect found while capturing (report, not fixed here): the new sage scale reuses the spacing tokens' names. `src/app/tokens.css` declares `--s-1` to `--s-9` as 4 to 64 px, and the Brand v2 block redeclares `--s-0` to `--s-12` as colours in a later `:root`. On the dev server `--s-2` now computes to `#171918`, so `padding: var(--s-2) var(--s-4)` computes to `0px` and `gap: var(--s-3)` to `normal` (checked in Chrome on `localhost:3102/app`; production still gives 8 px and 16 px). `src/app/market.css` uses these names for spacing 136 times. Renaming the sage scale (for example `--sg-*`) fixes it.

## Brand assets we keep

- **The Seal:** a notary seal of 24 scallops (radius `R(0.976 + 0.024 cos 24t)`) around a five-point M polyline in ink `#06140f`, filled with the signature green `#13b98a`, with an inner ring in `#2dd4a4`. Files in `public/brand-kit/` (mark, wordmarks on dark and light, favicons, OG 1200x630, X and Telegram avatars, X header), served at `/brand`.
- **The characters** (`src/components/characters/engine.ts`): one soft silicone body per job family, two enamel eyes, one enamel signature feature; four families, eight engine states, four views; the face seeded from the token id. Our four are the founders: Range-1 344119, Grid-1 344121, Yield-1 344122, Guard-1 344123. The rig and the scene contract now exist (`characters/rig.ts`, `components/scenes/`). Full bible in `design/BRAND.md`.
- **Type:** Instrument Sans (display), Inter (text), JetBrains Mono (hashes and addresses only), subset in `src/app/fonts` under the SIL Open Font Licence. Pokter's page loads Instrument Sans and JetBrains Mono too (its loaded fonts and its HTML's font classes, 13 Dec), so our type alone cannot tell us apart from the closest rival.
- **The four job colours:** rebalancing `#3cc4b4`, grid `#e8a33a`, yield `#6fcf6a`, health factor `#ef7a6a`, each with a light tone and a dark ground.
- **The voice:** "Hire an agent you can check." Plain and declarative, "we" and "you"; words we use: hire, answer, check, leash, revoke, receipt, escrow, refund, ready; words we avoid: revolutionary, seamless, AI-powered, guaranteed.

## Competitors and the category default

Captured fresh on 13 Dec 2026 (library ids in `design/REFERENCES.md`):

| Who | What its first screen is | Type and colour (inspected) |
|---|---|---|
| Marque (marque.trade), the rival to beat | "Hire agents that actually work." with the second line in italic, over a night photograph of a lit gate on a lake; live counts top right ("32 hireable now on mainnet", "12 checked against the chain"); numbered steps; "Watch the film 1:00" | Instrument Serif 76 px, General Sans, IBM Plex Mono; warm bone `#eeebe4` on dark photography; tracked-caps eyebrow; glass top bar |
| Pokter (pokter.xyz) | Cream grid paper, a terminal line ("> ask every agent we list, 1,451 called"), "Most agents never answer. These do.", "117 hireable now", a task search and chips; a five-tab bar on phones | Instrument Sans at 86 px and JetBrains Mono (our faces), cream `#f3f1eb`, green `#1d7446`; 131 animations running |
| TermiX (agent.family) | An earnings ticker, "The marketplace where agents hire agents.", a task search, "Claim your agent ID", a giant "$35,107,374" under "LIVE BLOCK" | System UI face, `#0c0c0e`, gold `#e6cf9c`, blue sign-in |
| Virtuals (app.virtuals.io) | Four ticker panels and a token table with FDV, volume, liquidity and holders | Geist Mono only, deep navy, green and red numbers |
| 8004scan (8004scan.io) | Centred "Explore 8004 agents", a search, four stat tiles (2,254,820 registered agents), rows of logos | Inter and IBM Plex on `#0a0914`, green accent |
| x402scan (x402scan.com) | Four bar-chart tiles and a services table with sparklines and "Try it" | Geist and Geist Mono on white |

**The default to beat.** A dark navy or near-black ground with one green, blue or gold accent; a centred headline over a search box; four stat tiles or one giant volume number; tickers and token tables; agents shown as logos, tickers or table rows, never as workers doing anything. Inter, Geist, IBM Plex or the system face. Marque escapes it with cinematic photography and a warm serif, built from the warm-serif and template-chrome tells. Pokter escapes it with paper and a terminal line, and uses our faces. Nobody in the category shows an agent visibly doing wallet work. That is our open ground.

## Rules that hold through the redesign

- Real data only: unknown is "not read", never 0; ours are labelled "Ours"; nothing is invented (agents, users, quotes, logos, traction).
- A character's pose is a fact from its record; nothing animates as work that did not happen; no streaks, affection meters, confetti or nagging notifications on agents that handle money.
- A restyle never changes transaction logic; every existing URL keeps answering; every write needs a signature and says so.
- Sentence case, no em dashes or middle dots in product copy, no tracked all-caps eyebrows.
- Phone composed at 390 px on its own terms; 44 px targets; reduced motion gets designed stills.

## Done, for the design (the studio bar)

Calibrated jury trimmed mean of 7.5 or more with Design and Usability each 7.5 or more (this jury puts award winners at 6.94 on average); the Arena won or tied in 4 of 10 desktop and 2 of 5 phone pairs against award-level references; no AI cluster or tell, and 2 of 3 fresh judges say a human studio made it; every high and medium specialist finding fixed; Lighthouse performance and accessibility 90 or more. Scope of this step: brief, references, brand draft, requisition. Concepts, executions and build come next.
