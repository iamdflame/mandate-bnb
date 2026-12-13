# Mandate brand v2: draft

Studio step 4, 13 Dec 2026. A draft for the concept round: three palette directions go into the tournament, and the coded executions decide. What stays fixed: the Seal, the seeded characters, the real-data rules. Sources: `design/BRIEF.md`, `design/REFERENCES.md`, the engine (`src/components/characters/engine.ts`), the rig (`characters/rig.ts`) and the scene contract (`components/scenes/contract.ts`, `lib/scenes/state.ts`, `lib/scenes/inputs.ts`). Every contrast ratio below was computed with the WCAG 2 formula from the hex values shown.

## 1. Platform

- **Who it is for:** a person with money working on BNB Chain (a Venus loan, a PancakeSwap position, stablecoins sitting idle) at the moment they wonder whether to let software touch it. The problem, as we understand it (no user has been interviewed for this draft): they would let an agent act on their money only if they could check what it is allowed to do, and see what it did.
- **Point of view:** an agent you cannot check is a stranger with your keys. The category lists agents by volume and hype; we list them by what the chain says they did, and we show them doing it.
- **Promise:** hire an agent you can check, and watch it work.
- **Personality:** exact, alive, calm. Not loud, not cute, not corporate.
- **Archetype:** the Sage (truth you can check), with the Caregiver in the scenes: Guard watching a loan, the slip held up when it needs you. A Sage brand can carry characters when they are honest witnesses, never mascots selling.
- **Category map** (captured 13 Dec): dark navy or near-black with one green, blue or gold accent; centred search, stat tiles, tickers, token tables; Inter, Geist, IBM Plex. Marque: dark photography, warm serif, bone. Pokter: cream paper, Instrument Sans, green ink. Mandate must be recognisable in that row by two things nobody else has: agents visibly at work, and the deep Treasury green.

## 2. The essence

- **The truth:** every agent here was checked against the chain, and every one of its moves is a transaction you can open.
- **The feeling** (first five seconds): "they're actually working, and I can see exactly what they did."
- **The tension:** alive and exact. Characters with warmth and timing, held to a notary's standard of proof.
- **The one word:** witnessed.

## 3. The mark

The Seal stays as it is: 24 scallops (`r = R(0.976 + 0.024 cos 24t)`) around a five-point M in ink `#06140f`, green `#13b98a` fill, inner ring `#2dd4a4` at 35%. Rules for v2:
- The seal means verified. It appears as the logo, on our agents' chests ("Ours"), on a leashed agent's tag, and in one motion: it stamps once when a check passes for real.
- On Treasury green the seal keeps its green (5.76:1 against `#0b2f25`); on bone paper it needs its own ground (2.29:1 against `#f2f5ee`): a Treasury disc or the one-colour ink version.
- Minimum size 16 px; test it at 16, 32, 180 and 512 px on all three grounds below before any direction ships. Clear space: a quarter of the seal's diameter on every side.
- No redesign in this round.

## 4. Colour

The seal's hue is **166 degrees in OKLCH** (`#13b98a` = `oklch(69.8% 0.141 166)`; 163 degrees is its HSL hue). One jade scale serves all three directions, generated in OKLCH at that hue with the seal pinned at 500:

| Jade | Hex | OKLCH | On sage `#171918` | On Treasury `#0b2f25` | On bone `#f2f5ee` |
|---|---|---|---|---|---|
| 50 | `#e5fef2` | 97.6% 0.030 165 | 16.65 | 13.67 | 1.04 |
| 100 | `#cbf9e5` | 94.5% 0.054 167 | 15.33 | 12.59 | 1.05 |
| 200 | `#9cefcd` | 88.9% 0.094 167 | 13.16 | 10.81 | 1.22 |
| 300 | `#66e2b4` | 83.0% 0.130 166 | 11.02 | 9.05 | 1.46 |
| 400 | `#2cd29f` | 77.1% 0.150 166 | 9.11 | 7.48 | 1.76 |
| **500 (seal)** | `#13b98a` | 69.8% 0.141 166 | 7.01 | 5.76 | 2.29 |
| 600 | `#00976f` | 60.0% 0.124 166 | 4.76 | 3.91 | 3.37 |
| 700 | `#0c7556` | 50.0% 0.100 166 | 3.11 | 2.55 | 5.16 |
| 800 | `#075540` | 40.1% 0.078 168 | 2.00 | 1.65 | 8.00 |
| 900 | `#043a2b` | 31.1% 0.060 169 | 1.38 | 1.14 | 11.59 |
| 950 | `#00261b` | 23.9% 0.048 169 | 1.09 | 1.12 | 14.75 |

Shared across directions: green means one thing (mandated or verified, and the one primary action per view); a green fill carries ink `#06140f` (7.48:1), never white; the four job colours belong to the agents. Red on Treasury: the app's `#f6465d` reaches only 4.11:1 on `#0b2f25`, so stages use `#ff8a7a` (6.33:1 on `#0b2f25`, 5.51:1 on `#0e3a2e`).

### Direction A: Notary Jade, with Treasury moments (the plan's leading candidate, now in the dev app)

Sage greys tinted to the seal's hue for everyday surfaces; the deep Treasury green with bone type for the big moments (scenes, the public hero, receipts).

| Token | Hex | OKLCH |
|---|---|---|
| sidebar | `#0c0e0d` | 16.1% 0.004 164 |
| ground | `#171918` | 21.1% 0.004 165 |
| surface | `#202221` | 24.9% 0.003 165 |
| raised | `#272a29` | 28.2% 0.005 174 |
| line | `#373b39` | 34.8% 0.006 165 |
| text-1 | `#eceeed` | 94.7% 0.003 165 |
| text-2 | `#adb5b2` | 76.6% 0.010 172 |
| text-3 | `#8f9994` | 67.3% 0.014 165 |
| seal | `#13b98a` | 69.8% 0.141 166 |
| jade text | `#1fd8a4` | 78.5% 0.156 167 |
| warn | `#e8a33a` | 76.5% 0.142 73 |
| danger | `#f6465d` | 65.4% 0.211 18 |
| info | `#4f8cff` | 65.7% 0.182 262 |
| Treasury ground | `#0b2f25` | 27.6% 0.045 171 |
| Treasury ground-2 | `#0e3a2e` | 31.5% 0.052 171 |
| bone | `#f2f5ee` | 96.6% 0.010 126 |
| bone-2 | `#b9c8bf` | 81.9% 0.021 160 |
| bone-3 | `#8fa89b` | 70.9% 0.034 163 |

| Text \ ground | sidebar `#0c0e0d` | ground `#171918` | surface `#202221` | raised `#272a29` |
|---|---|---|---|---|
| text-1 `#eceeed` | 16.62 | 15.16 | 13.73 | 12.43 |
| text-2 `#adb5b2` | 9.25 | 8.44 | 7.64 | 6.92 |
| text-3 `#8f9994` | 6.60 | 6.02 | 5.45 | 4.93 |
| seal `#13b98a` | 7.69 | 7.01 | 6.35 | 5.75 |
| jade text `#1fd8a4` | 10.53 | 9.60 | 8.70 | 7.88 |
| warn `#e8a33a` | 8.97 | 8.19 | 7.42 | 6.71 |
| danger `#f6465d` | 5.49 | 5.01 | 4.54 | 4.11 (fails 4.5: not on raised) |
| info `#4f8cff` | 6.02 | 5.49 | 4.97 | 4.50 |

| Text \ Treasury | ground `#0b2f25` | ground-2 `#0e3a2e` |
|---|---|---|
| bone `#f2f5ee` | 13.17 | 11.47 |
| bone-2 `#b9c8bf` | 8.34 | 7.26 |
| bone-3 `#8fa89b` | 5.69 | 4.96 |
| seal `#13b98a` | 5.76 | 5.01 |
| jade text `#1fd8a4` | 7.89 | 6.86 |
| warn `#e8a33a` | 6.72 | 5.85 |
| danger-on-stage `#ff8a7a` | 6.33 | 5.51 |

Job colours as art (3:1 needed): on ground 6.45 to 9.09; on Treasury 5.29 to 7.47.
- **References behind it:** Linear (tone-step dark shell, 1 px rings, no glow), Jupiter portfolio (a dark app shell where green means gains), Griffin (bone text on near-black), and the dev `/app` welcome on Treasury green, which already reads calmer than the public site.
- **AI cluster it must avoid:** "dark acid". It escapes only if the sage stays tinted (never `#0b0d0e`), green stays rationed to one meaning, and Treasury carries the big moments as a lit room. Used as panels only, A slides back into the cluster: its everyday ground is still near-black (L 21%).
- **Fix before it spreads:** the sage scale's names collide with the spacing tokens (`--s-1` to `--s-9`; BRIEF.md). Rename it, for example `--sg-0` to `--sg-12`.

### Direction B: Bottle (the deep green is the room)

The founder's "deepen the green", taken all the way: every surface is a step of deep green, type is bone, the primary action is a bone fill with green ink, and mint marks what is live or verified.

| Token | Hex | OKLCH |
|---|---|---|
| sidebar | `#0a1f19` | 22.0% 0.030 172 |
| ground | `#0f2a22` | 26.1% 0.037 172 |
| surface | `#14332a` | 29.4% 0.041 172 |
| raised | `#1a3d33` | 33.0% 0.045 172 |
| line | `#2a5245` | 40.5% 0.051 171 |
| text-1 (bone) | `#f2f5ee` | 96.6% 0.010 126 |
| text-2 | `#c2d0c7` | 84.4% 0.020 158 |
| text-3 | `#97ada1` | 72.7% 0.030 162 |
| mint (live, verified) | `#5fe0b0` | 82.2% 0.134 166 |
| seal | `#13b98a` | 69.8% 0.141 166 |
| primary: bone fill, ink `#0b2f25` | `#f2f5ee` | 13.17:1 |
| warn | `#f2b45a` | 81.0% 0.129 74 |
| danger | `#ff8a7a` | 75.8% 0.145 29 |
| info | `#8fb4ff` | 77.2% 0.115 264 |

| Text \ ground | sidebar `#0a1f19` | ground `#0f2a22` | surface `#14332a` | raised `#1a3d33` |
|---|---|---|---|---|
| bone `#f2f5ee` | 15.59 | 13.87 | 12.41 | 10.84 |
| text-2 `#c2d0c7` | 10.75 | 9.56 | 8.55 | 7.47 |
| text-3 `#97ada1` | 7.20 | 6.41 | 5.73 | 5.01 |
| mint `#5fe0b0` | 10.45 | 9.29 | 8.31 | 7.26 |
| seal `#13b98a` | 6.81 | 6.06 | 5.42 | 4.74 |
| warn `#f2b45a` | 9.36 | 8.33 | 7.45 | 6.51 |
| danger `#ff8a7a` | 7.50 | 6.67 | 5.97 | 5.21 |
| info `#8fb4ff` | 8.29 | 7.38 | 6.60 | 5.76 |

Fills: ink `#0b2f25` on bone 13.17; ink `#06140f` on mint 11.46. Job colours as art on ground: 5.57 to 7.86.
- **References behind it:** EverSwap (bone serif type on a painted green world; Awwwards palette `#fbfff4` and `#203727`), Phantom (an owned tinted ground carried everywhere), Lando Norris (one bright control on a quiet ground), and Treasury itself.
- **AI cluster it avoids:** "dark acid": the ground is a colour, not black, and the accent is bone, not neon. Risks: a single-hue room tires over a long session, so steps must be clearly lit, not flat; Range's teal and Yield's green sit near the ground's hue, so characters need the stage light (a lighter pool under them) to separate; green can no longer mean "verified" by itself, so mint and the seal carry it.

### Direction C: Banknote (bone paper, a green spine, Treasury stages)

Mine, from the references: the content on bone paper, the structure in Treasury green (the sidebar spine, the stages, the receipts), ink tinted to the seal. Daylight for money: how a statement or a certificate looks, with the agents on dark green stages set into the page like windows.

| Token | Hex | OKLCH |
|---|---|---|
| canvas (paper) | `#f2f5ee` | 96.6% 0.010 126 |
| canvas, cooler alternative | `#eff6f2` | 96.7% 0.009 161 |
| card | `#fbfcf9` | 98.9% 0.004 122 |
| well | `#e7ece4` | 93.7% 0.012 133 |
| line | `#d3dbd2` | 88.3% 0.015 142 |
| spine (sidebar) and stages | `#0b2f25` | 27.6% 0.045 171 |
| spine text, spine text-2 | `#f2f5ee`, `#b9c8bf` | 13.17:1, 8.34:1 on the spine |
| ink (text-1) | `#0f1f19` | 22.3% 0.025 168 |
| text-2 | `#3b4a43` | 39.4% 0.022 165 |
| text-3 | `#5a6a62` | 50.8% 0.023 164 |
| jade ink (links, verified) | `#0b6b51` | 47.0% 0.092 168 |
| seal (fills only, with ink text) | `#13b98a` | 69.8% 0.141 166 |
| warn, danger, info ink | `#8a5a0f`, `#b3261e`, `#1f5fc4` | 50.8% 0.104 71, 50.1% 0.178 29, 50.5% 0.171 260 |
| job inks: range, grid, yield, guard | `#16756b`, `#8a5a0f`, `#2e6f2a`, `#b0433a` | for job labels on paper |

| Text \ ground | canvas `#f2f5ee` | card `#fbfcf9` | well `#e7ece4` |
|---|---|---|---|
| ink `#0f1f19` | 15.50 | 16.58 | 14.24 |
| text-2 `#3b4a43` | 8.49 | 9.08 | 7.80 |
| text-3 `#5a6a62` | 5.19 | 5.55 | 4.77 |
| jade ink `#0b6b51` | 5.89 | 6.30 | 5.41 |
| seal `#13b98a` as text | 2.29 | 2.45 | 2.10 (never as text on paper) |
| warn ink `#8a5a0f` | 5.37 | 5.74 | 4.93 |
| danger ink `#b3261e` | 5.94 | 6.35 | 5.45 |
| info ink `#1f5fc4` | 5.46 | 5.84 | 5.02 |
| range ink `#16756b` | 5.03 | 5.38 | 4.62 |
| yield ink `#2e6f2a` | 5.57 | 5.96 | 5.12 |
| guard ink `#b0433a` | 5.14 | 5.50 | 4.72 |

Fills: ink on seal 7.48. On the cooler paper `#eff6f2`: ink 15.55, text-3 5.21. Stages inside the page use Direction A's Treasury tokens.
- **References behind it:** Vercel Geist (a `#fafafa` canvas and named materials), Stripe docs (a dark data panel inset in a light page), Revoke.cash (one black approvals card on white), Notion AI, Duolingo and Family (characters on white or pale grounds), Ramp (one accent spent only on the action), Griffin (bone as the colour of money paper).
- **AI cluster it avoids:** "dark acid" entirely. It must also avoid "warm cream": that cluster is a cream near `#F4F1EA` (hue about 85) with a serif and a terracotta accent; C's paper leans green (hue 126, or 161 for the cooler one), its display is a grotesk, its accent is jade. Risks: Pokter already sits on cream `#f3f1eb` (hue 91) with green ink and our faces, so C must lead with the green spine and the stages, or it reads as Pokter's cousin; the characters' rim light was drawn for dark grounds, so on paper they stand on a stage or a Treasury plinth, never loose (job colours reach only 1.89 to 2.66 on the card).

**What the tournament should test:** A against B against C on the same two screens (the Desk with live scenes, the public Floor) at 1440 and 390. My expectation, to be overturned by the jury: B is the most ownable, A the safest to ship, C the most surprising in a dark category but the closest to Pokter.

## 5. Type

**Keep the current faces, set with more care:**
- Instrument Sans (display; the variable file carries widths 75 to 100 and weights 400 to 700): headings at -0.03 em to -0.04 em from 48 px up, line height 0.98 to 1.04, three lines at most; the condensed width for big numbers.
- Inter (text and UI): body 16 to 17 px at 1.55, UI 15 px medium, sources 13 px; `tabular-nums` on every figure that changes.
- JetBrains Mono: hashes, addresses, token ids, and the ledger texture only.
- Scale (already in `tokens.css`): one statement 48 to 108 px, page titles 36 to 64, sections 28 to 40, cards 20 to 22, body 17, UI 15, small 14, source 13.

**Two licensed display faces worth buying.** The case: Pokter loads Instrument Sans and JetBrains Mono, so today our closest rival sets type exactly like us. Both options are from Grilli Type, which gives free trial fonts, so both can be tested in the coded executions before anything is bought. Prices as displayed on the foundry's buy pages on 13 Dec 2026, before a licence tier is picked; the final price follows the desktop seats and monthly web visitors chosen. A one-time, perpetual licence. Our price check read the tier data inside the page: the displayed figures match desktop for 3 users plus web up to 10k monthly unique visitors, and a web-only licence at 10k visitors comes to about two thirds of them (not shown until that tier is picked).

1. **GT Standard** (Grilli Type). Full family, 84 styles (six widths from Compressed to Expanded, seven weights, plus Mono widths) **$2,265**; one 7-style width collection $1,312; one style $240 (optical sizes and oblique included); Mono styles $120 each, a 7-style Mono collection $655. Why: it is one system with real range, the craft rule's "one family with widths and optical sizes beats two". Expanded and Extended give display headings a voice no rival has; Compressed sets big figures (health factor, balances) tight; its Mono could carry the hashes and the ledger texture in the same design, replacing JetBrains Mono, which Pokter also uses. Sober, precise, built for numbers: the notary side of the brand.
2. **GT Maru** (Grilli Type). Full family, 14 styles **$945**; Standard collection (5) $586; Mega collection (3 styles: Mini, Midi, Maxi, each with outline, shaded and glow versions) $358; Mono collection (5) $586; one style $120. Why: rounded terminals that match the characters' soft silicone bodies, for the alive side of the brand: scene titles, agent names on stages, the Floor's one statement. Risk: cute. It never sets money, tables or proof; Inter and the figures stay there.

Recommendation: GT Standard first (it fixes the rival collision and lifts every number); GT Maru only if the tournament's character-led concepts win and need a warmer title face.

## 6. Imagery and texture

**One image language: the agents at work, in rooms made of real data.** Characters are drawn by our engine, never generated or traced; props and instruments are drawn from the run's own numbers; the product UI is shown real, at real sizes.
- Do: a character with its instrument and its last real reading in every still (a gauge with the health factor, the marble between the posts, the ladder with filled rungs, the receipt with its hash).
- Do: the group portrait of our four for the Floor and the Desk's office view, each where its state puts it (at its instrument when on duty, aside when asleep, at the front holding the slip when it needs you).
- Don't: a character alone on an empty stage (today's lab stills for Courier, Keeper and Grid); characters as decoration beside text; generated scenery; robot illustrations; stock photography; 3D blobs.
- References: Pixel Agents (place is state), Notion AI (the prop names the role), Lando Norris (the person plus one live card), Oxide (the product as a captioned figure).

**Materials** (borrowed as a practice from Vercel Geist's "Materials"): ground, panel, raised, sheet, stage. Glass only on the sheet (palette, drawers, the phone bar). Grain (2 to 4% noise) only on stages. Shadows layered and tinted to the hue (craft.md), never one grey blur. Radius by hierarchy: 20 to 22 panels, 14 to 16 cards and fields, 10 to 12 controls, pill for chips.

**The ledger field: real transaction hashes as an ASCII texture (ownable).** Griffin draws a field from £ and $ glyphs; ours is drawn from the hex of transactions our agents actually sent.
- Source: only hashes from our records (house runs, leash runs, escrow jobs, receipts), each glyph one hex character in JetBrains Mono (or GT Standard Mono) at 10 to 12 px. Never a random or invented string; if there are not enough real hashes, the field is smaller, not padded.
- Meaning: density is activity. The field behind a stage is that agent's own transactions; behind the public hero, the last 24 hours of our agents'. A newly landed transaction types its line in once; nothing streams when nothing landed.
- Contrast: bone at 6 to 8% over Treasury (1.18 to 1.25:1 against the ground) wherever text may sit over it; bone-3 captions still read 4.54:1 at 8%. Up to 14% only where no text overlaps.
- Use: Treasury stages, the receipt's edge (its own hash as the perforation), the Floor's ground, OG images. On a desktop, hovering a line names it and links to BscScan; it is `aria-hidden` elsewhere.

**The seal's edge.** The seal's own curve repeated as fine concentric lines, a guilloche born from our mark, only on proof surfaces (receipts, the verified moment, proof pages), at 0.5 to 1 px and 12% or less. Never wallpaper.

## 7. Motion

1. **Real events move; nothing performs.** A scene plays a beat only when a run lands: checking 1.2 s, acting 2.4 s, celebrating 1.6 s, failing 1.6 s (`BEAT_MS`). Between runs only breathing and blinking move.
2. **Settle, then stop.** One orchestrated entrance per view (reveal 760 ms on `cubic-bezier(0.16, 1, 0.3, 1)`, 70 ms stagger), then stillness. No fade-up on every section, no loops except breath and the live dot.
3. **Feedback under 300 ms.** Micro 130 ms, UI 220 ms; press scale 0.96; hover never lifts every card.
4. **Springs where the hand is:** sheets, drawers, the phone bar, all interruptible.
5. **Continuity:** a card morphs into its agent page (View Transitions), skipped under reduced motion.
6. **Numbers roll** in tabular figures, and the source line updates with them.
7. **The seal stamps once** when a check passes for real. It is the only celebration we allow, and never on a loss.
8. **Every stream can be paused** (WCAG 2.2.2): the narration rail has Pause, replay is a scrubber (Tines' scrubber, Linear's "worked for 8 sec").
9. **Budgets:** at most 4 moving stages on a desktop, 2 on a tablet, 1 on a phone, "Needs you" first; off-screen and hidden-tab stages stand still; transform and opacity only; at most 300 nodes a stage.
10. **Reduced motion:** every state has a designed still; beats become highlighted rows.
11. **No scroll-jacking.** The Floor may move on its own; the page never steals the wheel.

## 8. The character bible

**Who they are.** Every agent listed on Mandate is drawn. Its body comes from the family of its job; its face comes from its token id, so the same agent looks the same everywhere, to everyone, forever (the engine hashes `job|seed` into its traits). They are witnesses as much as workers: what they do on screen is what their record says they did. Personality in three words: earnest, exact, unhurried. They do not speak in the first person; their narration is plain third-person fact from the record ("Health factor 2.31 is under its 3.00 trigger.").

**The founders.** Our own four, the first of each family, drawn as house characters: fixed proportions (width and height 1, oval eyes, no accessory, no pattern) and a small green seal pin on the chest that reads "Ours". Range-1 `344119` (rebalancing), Grid-1 `344121` (grid trading), Yield-1 `344122` (yield), Guard-1 `344123` (health factor). Their live record on 13 Dec: Range-1 57 of 57 jobs delivered, Yield-1 14 of 14, Guard-1 16 of 16 (`/api/v1/market`).

**Construction** (from the engine). One soft silicone body, a closed volume of four cubic segments; two polished enamel eyes; one enamel signature feature. Light: a key from the top left, a rim in the job colour from behind at the bottom right, a broad matte sheen, sharp speculars on enamel only, a soft cast shadow, a faint coloured floor spill. Seeded traits for everyone else: width 0.86 to 1.10, height 0.86 to 1.06, five eye shapes (oval, round, capsule, wide, lidded), eye gap and size, skin tone plus or minus 0.32, six accessories (spectacles, monocle, scarf, bowtie, headband, pin), six patterns (speckles, belly, band, cap, stripes, freckles), feature height 0.82 to 1.12, three or four ladder rungs, two or three leaves.

| Family (job) | Colour: main, light, ground | Body | Signature feature | Scene | Its instrument | Scene inputs |
|---|---|---|---|---|---|---|
| Range (rebalancing) | `#3cc4b4`, `#86e3d6`, `#0c1a1b` | pebble, wide and low | two range marks on the head with the price ball between them | **Keeper** | a price marble between two range posts | `price, lower, upper, recenterTo, pair` |
| Grid (grid trading) | `#e8a33a`, `#f4cf86`, `#1b150c` | tall block | a ladder inlaid on the front | **Grid** | a ladder of price levels, filled rungs marked | `price, levels, filled` |
| Yield (yield) | `#6fcf6a`, `#b0e8a6`, `#0f190f` | seed | a sprout on the crown | **Courier** | the idle cash it takes out and the receipt card it brings back | `amount, apr, destination, receiptTx, idle, elsewhere` |
| Guard (health factor) | `#ef7a6a`, `#f6b0a3`, `#1c1011` | dome | a shield with a health gauge | **Guard** | a gauge with the liquidation line (1.00), its trigger and the user's trigger | `hf, trigger, liquidation, hfAfter, userTrigger, repaid` |

**The rig** (`characters/rig.ts`). In the engine's 120-unit drawing: `frame` (the viewBox), `ground` (centre of the base), `body`, `head` (where a carried thing rests), `headLine` (what a beam or a slip rests on), `face`, `collar`, `ring` and `tag` (where a leash clips and its tag hangs), and per family `props`: Range `ball` and `brackets`; Grid `ladder` with its climb; Yield `sprout` and `coin`; Guard `shield` with pivot and lift. A scene may omit and draw itself: `leash`, `ground`, `ball`, `brackets`, `shield`, `needle`, `sprout`, `coin`, `spot`, `ladder`. Four views: front, three-quarter, side, back. Under 60 px the engine draws a simplified figure; under 40 px nothing animates.

**The eight scene states** (`lib/scenes/state.ts`; poses from the crew reducer, beats from each landed run):

| State | When (a fact) | The body | The instrument | Plays | The still |
|---|---|---|---|---|---|
| idle | on duty, nothing to do | breathes, blinks, glances at its instrument | the last real reading, steady | loops breath only | facing its instrument, reading shown |
| asleep | paused, unleashed, lapsed, or late (two cadences with no turn) | eyes closed, a slow "z", turned slightly away | dimmed, last reading kept with its age | breath only | eyes closed, the reason in words beside it |
| alarmed | what it watches is in trouble at its last look (health factor under its trigger; position out of range) | leans toward the instrument, eyes wide | the reading in warning colour past its line | loops a slow lean | leaning, the reading past the line |
| checking | a run that looked and sent nothing | a glance and a small nod | a scan passes over it | once, 1.2 s | ends as idle |
| acting | a run that sent something | does its job (below) | moves with the action | once, 2.4 s | the end of the action |
| celebrating | what it sent landed and did what it said | a small hop; the seal stamps the receipt once | settles at the new reading | once, 1.6 s, after acting | the stamped receipt |
| failing | its last attempt did not land | a brief break-apart, then upright, one eye worried | unchanged, "Reverted. Funds unchanged." when that is true | once, 1.6 s | worried, the reason beside it |
| needs-you | a limit it would have to cross to do its job; outranks all | at the front, holding up a slip naming the exact limit | shown behind the slip | holds still until you act | the slip, readable |

**The four job scenes.**
- **Guard.** A gauge on a stand: the red liquidation line at 1.00, its own trigger, the user's trigger if set. One bound value (`hf`) moves the needle, the colour and the pose together, from calm to strain. Acting: it raises its shield and hauls coins up (the repay); the needle eases back to `hfAfter`. No debt: the gauge reads "No loan", never 0.
- **Keeper.** A marble (the price) rolls between two posts (the range `lower` to `upper`). Near an edge, Range leans. Acting: it carries the posts to `recenterTo`, the marble settles between them. Fees appear only if the run recorded them.
- **Courier.** Yield leaves with the idle cash (`amount`, from `idle`) and returns with a receipt card: amount, destination, rate (`apr`), transaction (`receiptTx`). When a better rate exists that it may not use, `elsewhere` is named on the card, not hidden.
- **Grid.** A ladder of price levels (`levels`), the price as a marker; each filled level (`filled`) is a rung it has climbed. Acting: it climbs one rung per fill.

**Around every stage:** an action bubble with the run's own recorded reason; a narration rail of plain lines with Pause; a replay scrubber over stored runs (a scene is a pure function of its state and inputs, so replay is older runs fed in); the agent's name, "Ours" where true, its state in words.

**The office.** On the Desk, all of the user's agents share one room, the way Pixel Agents' office shows who works and who rests: on duty at their instruments, asleep at the side, the one that needs you at the front with its slip. A new turn plays on the agent that took it.

**What they may never do.**
- Pose for mood. A pose is a fact (`poseOf`, `crewState`).
- Fake work: nothing animates as work that did not happen; between runs only breathing moves.
- Engagement tricks on money agents: no streaks, affection meters, confetti, guilt or nagging notifications. Push only for "Needs you".
- Celebrate a loss, a revert or a partial fill.
- Show a number without its source and age; show 0 for "not read".
- Change face between screens, or be drawn for an agent that does not exist; decorative drawings use house or neutral seeds and never stand in for a real agent's state.
- Speak in the first person, sell, or address the user by name.
- Imitate another brand's character, or be generated in a living artist's style.

**The sheet to produce** (brand.md): the four views (the engine draws them), eight expressions (the engine's awake, ready, dozing, working, delivered, failed, graveyard, leashed), poses for each job's action plus the slip and asleep, scale beside the UI (28 to 32 px in lists, 96 to 120 on cards, 150 to 260 on stages), and the do and don't above. v1 is code (SVG and motion); a Rive file can replace any scene through the same state and input names (`riveInputsOf`, state machine "Main").

## 9. Voice

Plain and declarative, "we" for Mandate and "you" for the reader; sentence case; no em dashes or middle dots in product copy.
- Headline: "Your agents, at work on your wallet." (the app welcome today)
- Action: "Hire Guard-1 for 0.01 $U", "Grant the leash", "Revoke".
- Empty: "Nothing needs you. When your loan nears the line, an agent cannot act, or a leash is about to end, it lands here first."
- Error: "That transaction did not land: repayBorrow reverted. Your funds did not move." (the second sentence only when the chain shows it)
- Success: "Delivered on chain, 1 s after payment." with the hash beside it.
Words we use: hire, answer, check, leash, revoke, receipt, escrow, refund, ready, on duty. Words we avoid: revolutionary, seamless, AI-powered, guaranteed, official, lease, house (say "ours").
