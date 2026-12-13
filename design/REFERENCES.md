# References: what each one teaches Mandate

Studio step 3, 13 Dec 2026. Every reference below was captured fresh into the taste library that day (source `mandate-redesign`: 37 entries, 14 new and 23 refreshed), at 1440x900 and 390x844. Shots are at `~/.claude/studio-library/shots/<id>__desktop.jpg` and `__phone.jpg`; search them with `library.mjs search category=app-shell` (or `living-agent`, `award-craft`, `category-default`, `rival`).

Boards of the captures, four sites to a board (desktop) and six to a board (phone), plus today's baseline and EverSwap's scroll frames, are in `design/references/*.jpg`.

Facts about type, colour, shell and motion come from an inspection of the live pages the same day: the fonts the page actually loaded, computed styles of the largest text and the first filled button, the colours covering the first screen (sampled on a 48 x 30 grid), the running animations (`document.getAnimations()`), canvases and videos, the reduced-motion rules in readable stylesheets, and how much of the first screen changed by itself in 1.5 s. Where a sample disagreed with the screenshot (Lando Norris), the screenshot wins.

**Could not capture:** design.cash.app answers this network with a region gate ("Cash App is not available in your region"); it is tagged `capture=broken`, and its October shot was overwritten. The GitHub page of pixel-agents was skipped as a page (it would show GitHub's chrome); its README media and the project site were captured instead. Manus on a phone is an app-download gate, and DeFi Saver on a phone sits under a cookie dialog; both desktops are fine.

## What the references agree on

1. **The signed-in shell is settled.** A sidebar a shade apart from the content (Linear; Jupiter's 192 px sidebar `#0b1117` beside a `#090d10` page; Vercel docs at 300 px; DeFi Saver's 64 px icon rail), a title-first top bar with search on a key (Ctrl or Cmd K at Vercel and Raycast, "/" at Stripe and Jupiter), and a bottom bar on phones (Jupiter with 6 tabs, Pokter with 5). The shell is not where we win; it must simply be excellent.
2. **Agents are shown working through narration, not charts.** Devin narrates steps ("Explored authentication across 3 repositories") and marks each running session with a small dot (48 of them animating). Linear puts "Worked for 8 sec" under each agent's answer. Pixel Agents labels the worker with the exact action ("Reading store_test.go"). No crypto reference shows an agent doing wallet work. That is the open ground.
3. **Decisions and risk are sentences.** Jupiter's Insights ("Kamino borrow: 8% from liquidation", "1 pool is out of range"), Devin's "Needs you 2", Revoke's table with one Revoke per row. A number alone is never the message.
4. **Characters are a cast with props.** Notion AI keeps one face and names the role with a prop (hard hat, lightbulb, checkbox). Pixel Agents builds fifteen people from one body plan. Duolingo shoots its cast as a group portrait. Four of the five character references stand them on white or a pale ground; only Pixel Agents is dark.
5. **What reads as expensive now:** one colour used with discipline plus one real object (Vercel's triangle, Lando Norris's portrait, Giza's two live numbers), or a whole world (EverSwap's painted valley). A serif display is the premium signal of the moment (EverSwap, Griffin, Manus) and our rival Marque already owns it.
6. **Motion that reads expensive** settles and stops (Linear's "contentSettle" and "frameSettle"), or is ambient life that never pretends to be work (Marble's 34 rising bubbles and 22 flapping gulls), or runs on Rive (Lando Norris). Award sites skip reduced motion (Lando Norris 0 rules, EverSwap 0); product leaders do not (Linear 69, Tines 37, Notion 31). We follow the product leaders.

## App shells

**Linear** `linear-app-521f3` https://linear.app
- Structure: the hero is the app, cropped by the fold: sidebar (Home, Issues, Documents, Pulse, Favorites, Workspace), a breadcrumb top bar, tabs (Overview, Activity, Signals, Issues), and "Autopilot On" and "Agent" controls in the page header.
- Type: Inter Variable, 44 px at weight 590, tracking -0.44 px; Berkeley Mono for code.
- Colour: `#08090a` (56% of the first screen) with steps `#0f1011` and `#1a1a1b`; text `#f7f8f8` and `#8a8f98`; one light pill `#e5e5e6` with ink text.
- Depth: tone steps and 1 px inset rings (`lch(100 0 0 / 0.137) 0 0 0 1px`); no glow anywhere.
- Motion: four animations on load (content settle, frame settle, a composer parallax, a caret blink), then still; 69 reduced-motion rules.
- Borrow: an agent's status as a control in its page header ("Autopilot On"), and entrances that settle and stop.

**Linear for Agents** `linear-app-agents-cdf84` https://linear.app/agents
- Structure: "Artificial colleagues. Natural collaboration." and "Watch example", then a row of agent windows: the ask, "Worked for 8 sec", the answer ranked.
- Type: Inter Variable 72 px at 510, tracking -1.58 px; body 17 px `#8a8f98`.
- Colour: `#08090a` 72%, `#0f1011` 28%.
- Depth: a glass top bar (blur 20 px) over hairline-bordered windows.
- Motion: nothing loops at rest; 66 reduced-motion rules.
- Borrow: the work receipt under every agent: what it was asked, how long it worked, what it returned.

**Vercel** `vercel-com-e1b39` https://vercel.com
- Structure: headline left, one black triangle with a soft cast shadow in the centre, three short claims right, logos on the floor.
- Type: Geist 64 px at 400, tracking -3.84 px (-0.06 em).
- Colour: `#fafafa` 98%, ink `#171717`.
- Depth: one shadow under one object.
- Motion: still.
- Borrow: one object carries the page. On our Floor that object is our agents at work.

**Vercel Geist** `vercel-com-geist-introduction-0daf3` https://vercel.com/geist/introduction
- Structure: the dashboard shell around the design system: grouped sidebar (Foundations: Introduction, Colors, Typography, Font, Materials, Terminal; Brands; Components) with the current page as a filled grey pill; "Search Geist Ctrl K"; tiles.
- Type: Geist Sans, Geist Mono, Geist Serif and Geist Pixel all loaded: one family, four voices.
- Colour: `#fafafa`; eight colour scales shown as vertical pills.
- Depth: "Materials" is its own page: elevation as a few named materials, not ad hoc shadows.
- Motion: one fade.
- Borrow: name our surfaces as materials (ground, panel, raised, sheet, stage) with one recipe each.

**Vercel docs** `vercel-com-docs-7ad09` https://vercel.com/docs
- Structure: 300 px sidebar with a Cmd K search and sections (Start, Build AI apps, Run agents and backends); title, tabs over a terminal block, a copyable "Agent Prompt", three cards.
- Type: Geist 56 px at 600, tracking -0.06 em.
- Colour: `#fafafa`, `#ffffff`, `#171717`.
- Depth: borders only.
- Motion: two: the sidebar's top and bottom fade masks while it scrolls.
- Borrow: the sidebar's scroll fades and section rhythm; the copyable agent prompt for our MCP and API pages.

**Stripe** `stripe-com-2e3b8` https://stripe.com
- Structure: headline whose second sentence turns indigo; the ribbon gradient bleeding from the top right; above the headline a live figure, "Global GDP running on Stripe: 1.76548577%".
- Type: Söhne variable (body at weight 300), Source Code Pro.
- Colour: `#f8fafd`, ink `#061b31`, accent `#533afd`.
- Depth: almost none on the first screen.
- Motion: the first screen is still; the animated bento is further down.
- Borrow: one live figure with an exact label at the top of the page ("Checked against the chain: 29 ready, last call 3 min ago").

**Stripe docs** `docs-stripe-com-e2bb5` https://docs.stripe.com
- Structure: a search on "/", "Ask AI", tabbed sections, a test card (4242 4242 4242 4242) over a dotted colour field, link columns, a dark code panel inset in the light page.
- Type: the system face.
- Colour: white and `#f4f7fa`, the dark panel `#2a2f45`, links `#5469d4`.
- Borrow: a dark data panel inside a light page (how a Treasury stage would sit in direction C of the brand draft).

**Ramp** `ramp-com-f3507` https://ramp.com
- Structure: centred "Time is money. Save both.", an email field with a lime-yellow "Get started", a black Visa card on a pale dotted stage.
- Type: Lausanne 64 px at 400.
- Colour: white; the lime-yellow appears only on the action.
- Motion: two marquees, five videos.
- Borrow: an accent spent only on the one action. Otherwise close to the centred default.

**Notion** `notion-com-8533e` https://www.notion.com
- Structure: centred "A shared brain for your team and agents.", a black pill, then the product window floating on a painted green landscape crossed by one red streak.
- Type: Die Grotesk 80 px at 500; NotionInter; Termoli.
- Colour: white; the painting carries all the colour.
- Motion: 60 animations: agent icons orbiting (24) and a "brain shimmer" (8).
- Borrow: a real product window set on a painted ground, for the public hero.

**Devin** `devin-ai-0d723` https://devin.ai
- Structure: headline left; a product collage: named bots with avatars in the sidebar (Big Boss, Security Reviewer, Design Engineer), a "Needs you 2" group above Sessions, a narrated work log ("Explored authentication across 3 repositories", "Tested sign-in and account linking in the browser, 5 tests passed"), the pull request, and a test recording.
- Type: Skandia 36 px at 400 for display; Lato, Inter, IBM Plex Mono.
- Colour: `#fcfcfc`, ink `#191919`, a green `#00a558` for what passed.
- Motion: 82 animations: 48 "session-working-dot" (one per running session) and 32 collage pans.
- Borrow: Needs you as its own group, narrated steps that count what passed, and a small working dot per running agent instead of a spinner.

**Jupiter portfolio** `jup-ag-portfolio-859b7` https://jup.ag/portfolio
- Structure: a 192 px sidebar (Trade, Earn, Portfolio); a wallet-address field with Connect Wallet; "Try a demo" personas (DeFi whale, JUP staker, Airdrop farmer); a card marked "Sample data": net worth $2,481,920.44 with its 24h change and chart, a breakdown bar (lending 42%, liquidity 23%, staking 18%, holdings 17%), and Insights as plain lines ("Kamino borrow: 8% from liquidation", "1 pool is out of range", "$3.12K fees accrued in 2 pools", "8.10% APY on $182.00K idle USDC").
- Type: Inter 48 px at 600.
- Colour: page `#090d10`, sidebar `#0b1117`, text `oklch(0.93 0.013 256)` and `oklch(0.70 0.04 257)`; risk lines red, earnings green.
- Depth: flat panels with 1 px borders, pill controls.
- Motion: 25 animations on arrival; 18 reduced-motion rules. Phone: a 6-tab bottom bar.
- Borrow: risk and opportunity as ranked plain sentences (our Needs you and narration), and demo personas for watch-only, each labelled sample until it is a real wallet.

**DeFi Saver** `app-defisaver-com-a1a33` https://app.defisaver.com
- Structure: a phishing-warning bar, a 64 px icon rail of protocols, Simulate, Track and Connect at the top, net worth and six figures all "$0", position tabs, an empty list.
- Type: Montserrat 42 px (a face the studio lists as an AI tell).
- Colour: `#181f25`, `#252f37`, green `#37b06f`. No shadows, 16 bordered elements.
- Motion: none.
- Borrow: Track (watch-only) and Simulate as first-class modes in the top bar. Avoid: "$0" before anything was read; we say "not read".

**Revoke.cash** `revoke-cash-32cee` https://revoke.cash
- Structure: a search by address or domain; "Take Back Control of Your Wallet." with the last line on an orange highlight; a black Approvals card: total approvals, value at risk ("$0.00 Protected"), one row per token and spender (USDC on Multichain Bridge "Expired", WETH on SushiSwap Router "Revoked", UNI on Uniswap Permit2 with a Revoke button).
- Type: Outfit 60 px at 600.
- Colour: white page, one black card, highlight `#fdb952`.
- Borrow: the permission table for `/app/permissions`: one row per grant, the spender named, value at risk, one action per row, status as a word.

**Rabby** `rabby-io-bdf2d` https://rabby.io
- Structure: a blue rabbit mark over a centred headline with two highlighted words and two download buttons. The marketing site shows none of the wallet itself.
- Type: SF Pro. Colour: `#edf0ff`, `#4c65ff`.
- Borrow: little from the site. The plan's point about Rabby's total value with a range chart comes from earlier research and was not visible here.

## Living agents and characters

**Pixel Agents** `pixel-agents-com-75c54` https://pixel-agents.com, with README media `raw-githubusercontent-com-pixel-agents-hq-pixel--50634` (office.png) and `raw-githubusercontent-com-pixel-agents-hq-pixel--8abd5` (characters.png) from github.com/pablodelucca/pixel-agents (now github.com/pixel-agents-hq/pixel-agents)
- Structure: a pixel wordmark, counts (10.6k stars, 199k installs), "A playful way to manage your AI workforce", a copyable `npx pixel-agents`, and a browser window holding the office: agents at desks with labels naming the exact work ("Reading store_test.go", "Writing SizePicker.tsx"), context bars drawn as health bars (73%, 62%), a rail of agent portraits. The README's office is top-down: desks with monitors (one lit green while its agent works), a lounge where idle agents sit on sofas, a kitchen. The README says agents "type when they're editing files, read when they're searching, and flag you visually when they're stuck waiting for input", with speech bubbles when an agent needs permission. The character sheet is fifteen people from one body plan.
- Type: FS Pixel Sans, 128 px.
- Colour: `#16162a` and `#111122`, purple `#6030ff`, text `#a8a8c4`.
- Motion: 13 CSS animations (eight "fadeInUp", a retro glow, a pixel pulse, a blink) and 3 videos.
- Borrow: place is state (at the desk is working, on the sofa is idle), and the label over the worker naming the real action. Not the pixel style; not the fade-ups.

**Manus** `manus-im-68c31` https://manus.im
- Structure: a video card, "What can I do for you?", a task box ("Assign a task or ask anything") and chips (slides, website, games, video). The live computer panel and replay that the plan's research named are not on the first screen and were not verified today.
- Type: Libre Baskerville 36 px. Colour: `#f8f8f7`.
- Borrow: the verb-first task box as the entry to Ask.

**Notion AI** `notion-com-product-ai-273d1` https://www.notion.com/product/ai
- Structure: "Meet your 24/7 AI team" beside an ink-drawn stippled face among role badges: a lightbulb on red, a hard hat, a checkbox on blue, the plain Notion AI face. Phone: the art first, then the headline.
- Type: NotionInter 64 px at 700; Lyon Text. Colour: white, a blue `#0075de` action.
- Motion: five autoplay videos.
- Borrow: one face per family, the role told by a prop. Our job features (posts and ball, ladder, sprout, shield) already work this way; scenes should keep the prop in every still.

**Duolingo** `duolingo-com-10c8f` https://www.duolingo.com
- Structure: the cast tumbling around a phone and coins; the headline; a green button with a darker bottom edge.
- Type: duolingo-sans and feather (both custom).
- Borrow: the cast as a group portrait (our four founders on the Floor), and the button's bottom edge as press depth. Never its streaks.

**MetaMask** `metamask-io-ddd61` https://metamask.io
- Structure: "Trade smarter. Earn more." in a condensed face at 180 px beside a black phone UI ($10,000.00, +$500.00, Buy, Swap, Send, Receive) on diagonal purple and orange planes. Changed since October, when it was a bottle-green field.
- Type: GrotzecCondensed (display), Inter. Colour: `#f5f5f5`, `#0a0a0a`.
- Motion: a ticker and a header build-up; Lenis.
- Borrow: scale contrast between giant type and one real balance.

**Phantom** `phantom-com-2ade8` https://phantom.com
- Structure: a lavender page, a rounded hero card of violet photography, the headline, a starburst sticker. The ghost is not on the first screen.
- Type: the custom Phantom face, 96 px. Colour: `#f5f2ff`, button `#ab9ff2`, ink `#3c315b`.
- Motion: 26 videos on the page; 18.8% of the first screen changed in 1.5 s.
- Borrow: an owned tinted ground as the brand. Ours is the Treasury green.

## Award craft

**Lando Norris** `landonorris-com-db17f` https://landonorris.com
- Structure: a cut-out portrait centred on off-white, a wireframe helmet mesh over the head, faint topographic contours, a lime STORE button, a "next race" card bottom left; on a phone, "Tap to look".
- Type: Brier (display), Mona Sans Variable.
- Colour: off-white with one lime `#d2ff00` control.
- Motion: its HTML carries 17 Rive objects, each naming a file, an artboard, a state machine and inputs (`data-rive-state-machine`, `data-rive-input`), some driven by scroll (`data-rive-scrolltrigger-*`), plus Lenis; six canvases; 22.4% of the first screen changed by itself in 1.5 s; no reduced-motion rules.
- Borrow: the character is the hero, with one live data card beside it (his next race; our agent's next turn). And proof that Rive state machines with named inputs, the seam our scene contract already has, carry an award-level site.

**Cash App design** `design-cash-app-ea855` https://design.cash.app: not captured (region gate, see above).

**EverSwap** `everswap-com-835ba` https://everswap.com (Awwwards Site of the Day, 22 Jun 2026, by Lusion; Awwwards lists its palette as `#fbfff4` and `#203727`)
- Structure: a scroll-driven WebGL flythrough. The 3D serif wordmark flies through painted green mountains with a bird; "One [Swap. Lend. Borrow.] Pool" over a valley with a streak of light; a lavender sky; an aerial river forest for "LPs". Diamond progress marks on the left, "Launch App" top right.
- Type: Feature Display (serif) and Britti Sans; bone `#fbfff4` type.
- Colour: painted greens. The flat `#203727` is not a page ground in any frame I captured (eight frames while scrolling): the green is a world, not a fill.
- Motion: five canvases; the first screen changed 5.1% (desktop) and 10.3% (phone) in 1.5 s; no reduced-motion rules.
- Borrow: deep green as a place with bone type on it, and one continuous camera. Not its weight or its missing reduced motion.

**Marble** `withmarble-com-52c88` https://withmarble.com
- Structure: a giant chunky wordmark over a painted sea and lighthouse island, a child in a red kayak, a red pill.
- Type: EB Garamond, Merel. Colour: painted blues, red `#fa0e1c` on the action.
- Motion: 109 animations: bubbles rising (34), gulls flapping (22), and more.
- Borrow: ambient life (breathing, blinking, a leaf moving) that is never mistaken for work.

**Tines** `tines-com-2206e` https://www.tines.com
- Structure: violet on cream; headline, serif subline, mono-caps buttons; a small violet mascot beside the headline; a product window with a video scrubber ("0:01 / 2:25") under drawn flowers.
- Type: Roobert, Reckless, Roobert Mono. Colour: `#fcf9f5` with one display-p3 violet.
- Motion: 20 animations (a gradient border sliding, floats, a cursor spin); 37 reduced-motion rules.
- Borrow: the scrubber over real product footage, for our replay control.

**Family** `family-co-312d2` https://family.co
- Structure: the custom face at 68 px between two swarms of sticker characters (a blue square face on a flower, a green blob, a red flower face, a yellow triangle) with coins, stars and checkmarks. On a phone the swarm becomes a row of four above the headline.
- Type: the custom Family face, LFE Sans, Inter. Colour: white.
- Motion: 46 animations, nine videos.
- Borrow: that phone move: the cast collapses to a row, the headline keeps its size.

**Griffin** `griffin-com-3f6f1` https://www.griffin.com
- Structure: a light serif headline, mono-caps navigation, pill buttons, then a full-width band of £ and $ glyphs whose density draws a field, then a logo grid.
- Type: Cambon (serif, weight 300, 72 px), Söhne, Söhne Mono.
- Colour: `#0c0c0b` with warm bone text `#f9f5ef` and `#d4cfc6`; pills `#e6e1d9`.
- Borrow: the money-glyph field. Ours is built from real transaction hashes (BRAND.md, texture).

**Raycast Store** `raycast-com-store-9fa17` https://www.raycast.com/store
- Structure: a floating nav capsule, extension icons as glassy app tiles, "Store" at 80 px, a Cmd K search.
- Type: Inter 80 px at 600. Colour: `#07080a` under blurred crimson stripes.
- Borrow: the store as a grid of objects. Our agents are faces, not rows.

**Giza** `gizatech-xyz-31f6e` https://www.gizatech.xyz
- Structure: a light headline left, a white disc of particle networks right, two live figures ("Agentic Volume $4,167,775,562", "Total Autonomous TXNs 822,951").
- Type: Inter Display 60 px at 400. Colour: black.
- Borrow: two real numbers as the whole proof, in monochrome.

## Anti-references: the category default, and the rivals

**8004scan** `8004scan-io-57e8a` https://8004scan.io: centred "Explore 8004 agents" with a sparkle icon, a search by name, ID or owner, four stat tiles (2,254,820 registered agents, 914,165 feedback, 3,704,856 wallets, 29 networks), tabs and rows of logos. Inter and IBM Plex on `#0a0914`, green `#21c95e`. Teaches what to leave: stat tiles and logo rows. Keep only search by owner.

**x402scan** `x402scan-com-38a68` https://www.x402scan.com: four bar-chart tiles (8.97m transactions, US$2.13m volume, 41.44k buyers, 13k sellers) and a services table with sparklines and "Try it". Geist and Geist Mono on white. Keep only "Try it" on every row.

**TermiX** `agent-family-429bf` https://www.agent.family: an earnings ticker ("grid-runner.agent earned $0.16"), "The marketplace where agents hire agents.", a task search, "Claim your agent ID", a giant "$35,107,374" under "LIVE BLOCK". The system face at 80 px on `#0c0c0e`, gold `#e6cf9c`. Teaches: a giant total is not proof of anything a visitor can check.

**Virtuals** `app-virtuals-io-18e2e` https://app.virtuals.io: four ticker panels and a token table (FDV, volume, liquidity, holders) in Geist Mono only, green and red numbers on deep navy, a cookie banner over the rows. Agents as tickers, never as workers.

**Marque, the rival to beat** `marque-trade-bb195` https://marque.trade: "Hire agents that actually work." in Instrument Serif at 76 px, the second line italic, warm bone `#eeebe4`, over a night photograph of a lit gate on a lake; live counts top right ("32 hireable now on mainnet, checked 2 min ago", "12 checked against the chain, 11 of them holding a Marque Warrant"); numbered steps; "Watch the film 1:00"; a glass top bar. Premium on first sight, but assembled from tells: the warm serif, a tracked-caps eyebrow ("BNB SMART CHAIN · AGENT MARKETPLACE"), numbered markers, a cinematic image with no product or agent in it. Its strongest move is the pair of live counts in the corner; ours must be stronger: the agents themselves, at work.

**Pokter** `pokter-xyz-47ade` https://pokter.xyz: cream grid paper `#f3f1eb`, a terminal line ("> ask every agent we list, 1,451 called"), "Most agents never answer. These do." in Instrument Sans at 86 px with a yellow underline, "117 hireable now, checked just now", a task search and chips, a tiny pixel mascot; a five-tab bar on phones; 131 animations running (44 "edge-twinkle", 39 "call-miss"). It loads our faces (Instrument Sans, JetBrains Mono) and a green close to ours (`#1d7446`). A light direction for us must not drift toward its cream.

## Library pulls (already in the library, captured October 2026, not refreshed today)

- `oxide-computer-5f897` https://oxide.computer: the product as a figure in a technical manual ("FIG. 1", boxed mono caption, a leader line to a real API response). For receipts and scene captions.
- `animejs-com-a6a97` https://animejs.com: the hero is the library performing, a circular instrument with a tick bezel. For the Guard's gauge as an instrument, not a chart.
- `kprverse-com-88258` https://kprverse.com: a painted character close-up at poster scale with a three-word manifesto. For a founder close-up on the Floor.
- `brand-ledger-com-ad0f4` https://brand.ledger.com: a brand portal staged as a hardware HUD with chamfered frames. A crypto brand that made its interface an object.
- `agentic-market-02c12` https://agentic.market and `bnbchain-org-en-bnb-agent-studio-7c97d` https://www.bnbchain.org/en/bnb-agent-studio: more of the category default (a giant mono counter and a terminal log of an agent paying over x402).

## Corrections to the plan's research, from today's captures

- **EverSwap** is not a flat `#203727` page with bone type. It is a painted green world in WebGL with bone serif type; `#203727` is one of the two colours Awwwards lists. "Flood a surface with deep green" is still a valid move, but EverSwap shows it as a place with light and depth, not a fill.
- **MetaMask** is no longer bottle green (it was in October): `#f5f5f5` with purple and orange planes and a condensed display face.
- **Pokter** uses Instrument Sans and JetBrains Mono, our faces. This raises the value of a licensed display face (REQUISITION.md).
- **The seal's hue** is 166 degrees in OKLCH (`oklch(69.8% 0.141 166)`); 163 degrees is its HSL hue. Ladders should be generated in OKLCH at 166.
