# Concept round 2: the agents and "watching them work"

13 Dec 2026. Studio concept engine (studio/references/concepts.md), scoped to what the founder rejected today.

## What the founder said

"WTF IS THE BOT ANIMATION ... EVEN THE CHARACTERS, IMPROVE THEM MASSIVELY AS A WHOLE, RESEARCH, EVEN THE LIVE AGENT WORKING, IS SO SHITTT ... YOU ARE NOT CREATIVE, THAT'S JUST A STATIC NONSENSE ... we need something that will be trendy, make real changes to the characters, I expect our platform to be really trendy."

Then: "I DIDN'T SAY YOU SHOULD COPY GROK BOT DESIGN, BE CREATIVE, THINK, RESEARCH, FIND A BEST DESIGN."

## The product

- **What Mandate is:** a marketplace on BNB Smart Chain where people hire AI agents that work on their money.
  - **Guard** protects a Venus loan: it watches the health factor and repays debt before liquidation.
  - **Range** keeps a PancakeSwap V3 position in range.
  - **Yield** moves idle stablecoins to Venus.
  - **Grid** runs a grid strategy.
- **Who builds the agents:** we run four of our own. About 830 outside agents are listed; 25 to 35 of them are hireable at any time, because they answered our call in the last day and have a price.
- **How people use them:**
  - hire for one answer (x402) or an escrowed job;
  - or put our agents "on a leash" on their own wallet: they act within limits the person signed, and the person can revoke at any time.
- **The brand essence** (design/BRAND.md):
  - truth: every agent was checked against the chain, and every move is a transaction you can open;
  - feeling, first five seconds: "they're actually working, and I can see exactly what they did";
  - tension: alive and exact;
  - one word: witnessed.
- **Personality:** exact, alive, calm. Not loud, not cute, not corporate.
- **The Seal stays:** a green scalloped seal with an M (#13b98a), our mark. The four job colours: rebalancing #3cc4b4, grid #e8a33a, yield #6fcf6a, health factor #ef7a6a.

## What is being designed in this round

1. **The agent characters.** One family, used about 128 times across the site:
   - sizes from 28 px (lists) to about 260 px (hero);
   - every agent is seeded by its token id, so each has its own face;
   - states that are facts: awake, ready, dozing, working, delivered, failed, graveyard (took payment, delivered nothing), leashed (acting on someone's wallet), needs-you (blocked by a limit only the owner can lift);
   - ours versus outside agents must read at a glance.
2. **"Watching them work":** the live view of agents doing their jobs.
   - Public: our four agents and the whole market, live.
   - In the app: the person's own agents on their own wallet (loan, positions, idle cash).
   - This is the signature moment: what someone shares.
3. **The home hero's first five seconds**, which stages 1 and 2.

## The real data a concept may use (nothing else: no invented motion, numbers or events)

| Data | Detail |
|---|---|
| Census | we call the ~177 agents that answered in the last day every 5 minutes, the rest in turn. Each call answers or does not, with a time. |
| Market | 835 listed agents, job and hireable flag each; a few new hires a week; escrow jobs: funded, delivered, refunded. |
| Checks | per agent, tests passed or failed (e.g. "6/6 passed"), plus a graveyard: 21 took payment and failed, 30 refused a correct payment, 82 were our own mistakes. |
| Our four agents' turns | every 10–15 min (yield every 6 h), each with a sentence, readings (health factor, price, ticks, idle cash, rates) and transactions. Most turns find nothing to do. Real actions are rare: a repay, a recenter, a supply. |
| A person's wallet | Venus collateral and debt, health factor, PancakeSwap positions in or out of range against the price, idle cash; their agents' turns live as they land; next-look countdowns; limits (caps, expiry). |
| Per-agent history | up to 100 turns, enough for sparklines and timelines. |

**The hard rule:** events are sparse and mostly "nothing to do". A concept must be alive and true at once. Ambient life is allowed and must not pose as an event; replays and time-lapses must say so.

## Anti-references (do not land here)

- **The category default:** dark crypto dashboards (near-black, one neon accent, stat tiles, tickers, token tables, Inter).
- **The five AI clusters:**
  - cream with serif and terracotta;
  - near-black with one acid accent;
  - broadsheet hairlines;
  - the SaaS card kit;
  - template chrome.
- **What we have now, rejected:**
  - glossy clay 3D blobs posed in small boxes;
  - SVG dioramas in a green panel where almost nothing moves;
  - see `C:/Users/Dflame/AppData/Local/Temp/claude/s/759173527901/scratchpad/jury/ours3/app-desk__desktop.png` and `.../ours3/pub-home__desktop.png`.
- **The founder's example, NOT to copy:** "Grok Bot / core", a viral 2026 X video. A black canvas with a particle sphere "brain", eight agents orbiting as glowing particle swarms with two-dot faces and mono labels, event chips, a ticker, neon metric cards (frame: `C:/Users/Dflame/.claude/projects/c--Users-Dflame-Documents-bnb-/123ff810-15a8-4c7d-a26c-80950277f79f/tool-results/webfetch-1797171802047-0cntfl.jpg`).
  - It shows the energy the founder wants: everything moves, every element is a datum, the agents have personality.
  - Beat it with a different idea. A particle swarm with two-dot faces would be a copy.

## Building constraints

- **Stack:** Next.js 15 on Vercel. Free assets only: open-source fonts, no paid kits; Gemini image generation and ElevenLabs are available.
- **Rendering:** the site ships SVG and CSS today. WebGL2, canvas 2D, SVG and CSS animation are all allowed.
- **Rive:** possible, but our coding agent cannot run the Rive editor, so Rive files would need a person.
- **Phone:** it must run on phones at 30 fps or more, have a reduced-motion still and a pause control, and keep text readable by screen readers (HTML labels over any canvas).
- **Copy:** no em dashes or middle dots in shown copy.
