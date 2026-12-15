# Scan of every route, round 1

Scanned 2026-12-15 01:13 UTC on the test copy (commit aec87a7 on a fork of BNB Smart Chain, with a copy of production's database). 61 routes at phone (390), tablet (768) and desktop (1440) widths, each signed out, connected with a test wallet and watching the founder's wallet: 549 page loads. Screenshots are in the scratchpad's scan-shots folder, named route-width-state.

The test copy runs on one machine and its chain is a fork that fetches state on first use, so load times here are slower than production's; Lighthouse below measures the same pages on the same copy.

## Totals

| Check | Page loads with a finding |
|---|---|
| HTTP error on a real route | 9 |
| Console or page errors | 549 |
| Failed requests to the site itself | 549 |
| Horizontal overflow | 0 |
| Same-page anchors that point nowhere | 9 |
| Loads not quiet within 8 s (see below) | 87 |
| axe rules broken at serious or critical | 8 rules |
| Internal links broken | 2 of 322 |

## HTTP errors

- `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` phone out: 404
- `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` phone in: 404
- `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` phone watch: 404
- `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` tablet out: 404
- `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` tablet watch: 404
- `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` tablet in: 404
- `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` desktop out: 404
- `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` desktop watch: 404
- `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` desktop in: 404

Test-copy artifacts, not product defects: the Vercel Analytics script exists only on Vercel (every 404 below that names it); the 502s from /api/v1/diagnose came while the fork was still fetching cold chain state and the endpoint answers in 0.7 s since; aborted requests are navigations away; the ledger sample was out of range (a wrong sample, not a broken page). The anchors #answer, #escrow and #try open the hire drawer by script, so they have no element by that id.

## Console and page errors, grouped

- 567× on `/`, `/activity`, `/adopt`, `/agents`, `/agents/344123`, `/agents/344121` and 55 more: Failed to load resource: the server responded with a status of N (Not Found)
- 6× on `/app/agents`, `/app/agents/344122`: Failed to load resource: the server responded with a status of N (Bad Gateway)

## Failed requests to the site

- 404 /_vercel/insights/script.js (from `/`, `/activity`, `/adopt`, `/agents`, `/agents/344123`)
- net::ERR_ABORTED http://127.0.0.1:3200/_vercel/insights/script.js (from `/`, `/activity`, `/adopt`, `/agents`, `/agents/344123`)
- net::ERR_ABORTED http://127.0.0.1:8545/ (from `/adopt`, `/agents`, `/agents/344123`, `/agents/344121`, `/alerts`)
- 502 /api/v1/diagnose/0x… (from `/app/agents`, `/app/agents/344122`)
- net::ERR_ABORTED http://127.0.0.1:3200/guide/mandate-guide.mp4 (from `/guide`)
- 404 /ledger/0x…/0 (from `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0`)
- 404 /this-page-does-not-exist (from `/this-page-does-not-exist`)

## Anchors that point nowhere

- `/agents/344123` out: /agents/344123#escrow, /agents/344123#try, /agents/344123#answer
- `/agents/344123` watch: /agents/344123#escrow, /agents/344123#try, /agents/344123#answer
- `/agents/344123` out: /agents/344123#escrow, /agents/344123#try, /agents/344123#answer
- `/agents/344123` in: /agents/344123#escrow, /agents/344123#try, /agents/344123#answer
- `/agents/344123` watch: /agents/344123#escrow, /agents/344123#try, /agents/344123#answer
- `/agents/344123` out: /agents/344123#escrow, /agents/344123#try, /agents/344123#answer
- `/agents/344123` watch: /agents/344123#escrow, /agents/344123#try, /agents/344123#answer
- `/agents/344123` in: /agents/344123#escrow, /agents/344123#try, /agents/344123#answer
- `/agents/344123` in: /agents/344123#escrow, /agents/344123#try, /agents/344123#answer

## Internal links broken

- `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` 404 (linked as "Skip to content" from `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0`)
- `/this-page-does-not-exist` 404 (linked as "Skip to content" from `/this-page-does-not-exist`)

## Internal links that redirect

- `/categories` → `/agents` (from `/status`)

## Accessibility (axe, WCAG 2.2 AA), serious and critical

- **label-content-name-mismatch** (serious) on 58 routes, 646 elements: Elements must have their visible text as part of their accessible name. E.g. `li:nth-child(1) > .h-receipt__tx.k-mono[target="_blank"]`, `li:nth-child(2) > .h-receipt__tx.k-mono[target="_blank"]`, `li:nth-child(3) > .h-receipt__tx.k-mono[target="_blank"]`, `.k-nav__search`
- **color-contrast** (serious) on 24 routes, 99 elements: Elements must meet minimum color contrast ratio thresholds. E.g. `kbd`, `.k-tab[aria-current="page"][href$="agents"] > .k-tab__n`, `tr:nth-child(1) > th[scope="row"] > .x-cmpt__hint`, `tr:nth-child(2) > th[scope="row"] > .x-cmpt__hint`
- **scrollable-region-focusable** (serious) on 9 routes, 54 elements: Scrollable region must have keyboard access. E.g. `section[aria-labelledby="ad-report"] > .k-table-wrap`, `section[aria-labelledby="ad-load"] > .k-table-wrap`, `.k-table-wrap`, `.bd-line:nth-child(1) > .bd-line__t`
- **aria-required-attr** (critical) on 8 routes, 48 elements: Required ARIA attributes must be provided. E.g. `.ap-resize`
- **link-in-text-block** (serious) on 1 routes, 18 elements: Links must be distinguishable without relying on color. E.g. `.h-leash__receipt > a[target="_blank"][rel="noreferrer"]:nth-child(1)`, `a[target="_blank"][rel="noreferrer"]:nth-child(2)`, `.h-leash__receipt > a[target="_blank"][rel="noreferrer"]:nth-child(2)`
- **nested-interactive** (serious) on 1 routes, 216 elements: Interactive controls must not be nested. E.g. `section[aria-label="Today"] > .ac-tape > .ac-tape__item[data-kind="job"] > details > summary`, `.ac-tape__item[data-kind="paid"] > details > summary`, `.ac-tape__item[data-kind="responded"]:nth-child(3) > details > summary`
- **target-size** (serious) on 1 routes, 15 elements: All touch targets must be 24px large, or leave sufficient space. E.g. `.al-leashes > .al-act:nth-child(2) > .al-act__txs > .k-mono[target="_blank"][rel="noreferrer"]`, `.al-leashes > .al-act:nth-child(3) > .al-act__txs > .k-mono[target="_blank"][rel="noreferrer"]:nth-child(1)`
- **aria-prohibited-attr** (serious) on 1 routes, 3 elements: Elements must only use permitted ARIA attributes. E.g. `.ap-funds`

## Words

Read by hand: the em dashes are in outside agents' own names ("Brain on BNB — Venus Health Factor Monitor"), which we never rewrite, except one of ours on `/proof`: an assay finding in `src/data/assays.json` ("no separation of custody — the autonomy is a label"). The JSON on `/api` is a documented example response. "not read" and the old desk names are listed as found.

- **dash**: "—" on `/`, `/agents`, `/ask`, `/ask/health-factor`, `/compare` +8
- **notRead**: "not read" on `/adopt`, `/app`, `/changelog`, `/standard`; "Not read" on `/app`
- **rawJson**: "{ "ok":" on `/api`; "{
  "ok":" on `/api`
- **deskNames**: "Our account" on `/changelog`, `/desk`; "My Desk" on `/changelog`; "My desk" on `/desk`; "dashboard" on `/hire/344123`
- **avoid**: "lease" on `/changelog`

## Slowest loads

Measured from navigation until the network went quiet, capped at 25 s. A page that keeps polling for live data never goes quiet, so 25.2 s means "still polling", not "25 s to show". Loads past the cap (over 26 s) also spent several seconds before the page itself arrived.

- `/agents` phone in: 35.1 s
- `/activity` phone in: 31.6 s
- `/activity` phone watch: 31.6 s
- `/activity` phone out: 31.5 s
- `/activity` desktop watch: 27.4 s
- `/activity` tablet out: 25.8 s
- `/activity` desktop out: 25.7 s
- `/activity` tablet watch: 25.6 s
- `/activity` tablet in: 25.6 s
- `/activity` desktop in: 25.6 s
- `/agents/344123` desktop in: 25.3 s
- `/lab/core` phone out: 25.3 s
- `/altana` desktop in: 25.2 s
- `/alerts` tablet in: 25.2 s
- `/api` phone in: 25.2 s
- `/app` tablet watch: 25.2 s
- `/app` tablet in: 25.2 s
- `/app` phone in: 25.2 s
- `/app` phone watch: 25.2 s
- `/app/agents` desktop watch: 25.2 s
- `/lab/core` desktop out: 25.2 s
- `/app/funds` desktop in: 25.2 s
- `/lab/core` tablet in: 25.2 s
- `/lab/core` desktop in: 25.2 s
- `/lab/core` tablet out: 25.2 s

## Shells and names, per route

Which frame each route renders in (site header or app frame), and its page title, from the desktop connected run.

| Route | Frame | Title | First heading |
|---|---|---|---|
| `/` | site | MANDATE / BNB Smart Chain Agent Marketplace | Find an agent.
Put it to work. |
| `/activity` | site | Live market / MANDATE | The market, as it happens. |
| `/adopt` | site | Running Mandate / MANDATE | Running Mandate |
| `/agents` | site | Agents / MANDATE | Hire an agent |
| `/agents/344123` | site | Mandate Guard-1 / MANDATE | Mandate Guard-1 |
| `/agents/344121` | site | Mandate Grid-1 / MANDATE | Mandate Grid-1 |
| `/alerts` | site | Liquidation alerts / MANDATE | Liquidation alerts |
| `/altana` | site | Mandate on Altana / MANDATE | An agent here can only do what its leash allows |
| `/api` | site | The assay as public infrastructure / Mandate | The marketplace, as data. |
| `/app` | app | Your desk / Mandate | Your desk |
| `/app/activity` | app | Activity / Mandate | Activity |
| `/app/agents` | app | Your agents / Mandate | Agents |
| `/app/agents/344122` | app | Your agent / Mandate | Agent |
| `/app/funds` | app | Funds / Mandate | Funds |
| `/app/needs` | app | Needs you / Mandate | Needs you |
| `/app/permissions` | app | Permissions / Mandate | Permissions |
| `/app/settings` | app | Settings / Mandate | Settings |
| `/ask` | site | Ask every agent at once / MANDATE | Ask every agent at once |
| `/ask/health-factor` | site | Ask every health factor monitoring agent at once / MANDATE | Ask every agent at once |
| `/assay` | site | The method in full / Mandate | We do not score agents. We test them. |
| `/bench` | site | Run a check yourself / Mandate | Put any agent on the bench. |
| `/brand` | site | Brand / MANDATE | Brand kit |
| `/build` | site | Build an agent / MANDATE | Build an agent |
| `/build/studio` | site | Built with BNB Agent Studio? Make it hireable / MANDATE | Built with BNB Agent Studio? Make it hireable here. |
| `/changelog` | site | What we shipped / MANDATE | What we shipped |
| `/check` | site | Does your agent qualify for Set and Earn? / MANDATE | Set and Earn has closed. See how your agent reads. |
| `/compare` | site | Compare agents / MANDATE | Compare agents |
| `/contracts` | site | Contracts / MANDATE | What you sign against. |
| `/desk` | site | My Desk / MANDATE | My desk |
| `/diagnose` | site | Check a position / Mandate | Is your wallet doing anything? |
| `/evidence` | site | Evidence / Mandate | Everything, including what went wrong. |
| `/evidence/restatement` | site | Where we were wrong / Mandate | We measured our own agents wrong, and slashed their bonds for it. |
| `/graveyard` | site | Graveyard / MANDATE | What failed stays on the record. |
| `/guide` | site | The guide, in 55 seconds / MANDATE | Mandate in 55 seconds |
| `/help` | site | Help / MANDATE | How hiring works |
| `/hire/344123` | site | Hire Mandate Guard-1 / Mandate | A job with capital for Mandate Guard-1 |
| `/hires/57298` | site | Guard-1 read the health of Venus account 0xf910…4121, for $0.01 / MANDATE | Guard-1 read the health of Venus account 0xf910…4121, for $0.01 |
| `/jobs` | site | Jobs / MANDATE | Jobs with capital |
| `/judges` | site | Judge walk / Mandate | Six beats, mainnet |
| `/lab/core` | site | The core / MANDATE | The core |
| `/lab/core/cast` | none | Cast lab / MANDATE |  |
| `/lab/scenes` | site | Scene lab / MANDATE | Scene lab |
| `/leash` | site | Put an agent on a leash / MANDATE | Put an agent on your own wallet. |
| `/ledger/0xeD331c44183EFF1e8eDc31f6C60AfDA187681544/0` | site | Mandate 0 on 0xeD331c44183EFF1e8eDc31f6C60AfDA187681544, the full record / Mandate | This page is out of range. |
| `/list` | site | List your agent / MANDATE | Every agent is already listed. See where yours stands. |
| `/mandate/0` | site | Mandate 0, the full record / Mandate | Grid Trading, job #0 |
| `/pool-gaps` | site | Pool gaps / MANDATE | Pool gaps |
| `/privacy` | site | Privacy / MANDATE | Privacy |
| `/proof` | site | Proof / MANDATE | Does hiring an agent beat doing it yourself? |
| `/quest` | site | Set and Earn / MANDATE | Set and Earn has closed |
| `/quest/record` | site | Set and Earn, the final record / MANDATE | Set and Earn, the final record |
| `/receipts/0` | site | Receipt for job 0 / Mandate | Job #0 |
| `/record` | site | The record / MANDATE | The record |
| `/report` | site | The state of agents on BNB Smart Chain / MANDATE | The state of agents on BNB Smart Chain |
| `/risk` | site | Risk / MANDATE | Risk |
| `/standard` | site | The MANDATE standard / MANDATE | Same question, checked by code. |
| `/status` | site | Status / Mandate | Hiring works. |
| `/terms` | site | Terms / MANDATE | Terms |
| `/trust` | site | How we check / Mandate | Every agent for hire answered our call in the last day. |
| `/verify` | site | How we check agents / Mandate | Six questions, asked of every agent. |
| `/this-page-does-not-exist` | site | Not found / MANDATE | This page is out of range. |
