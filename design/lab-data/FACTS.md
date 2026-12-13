# What the real data looks like (read 13 Dec 2026, 14:58 UTC)

Pulled by `src/scripts/lab-data.ts` into this folder: `market.json` (every listed agent), `turns.json` (our agents' last 100 turns), `actions.json` (each agent's last real action), `summary.json`.

Several concept cards assumed things the data does not do. These are the facts a concept must live with.

## The census comes in bursts, not a steady beat

- **The last round:** 181 agents called, 180 answered, all within **6 seconds** (14:56:07.8 to 14:56:13.8).
- **Rounds** come about every 5 minutes. Between them nothing is called.
- So "one call every 1.7 s" is wrong. The true rhythm is one dense burst of about 180 answers lasting a few seconds, then about 5 minutes of silence.
- A concept that needs a steady heartbeat must either:
  - play the burst at its real speed and show the silence honestly (a countdown to the next round), or
  - stretch the burst into a labelled replay.

## Per-agent census history is daily, not per call

- **Per call**, only the latest call per agent is stored: `at`, `answered`, `lastAnsweredAt`, `misses`.
- **Per day**, `agent_days` keeps for each agent and day: `calls`, `answers`, and latencies (`ms[]`).
- Concepts that draw "the last 24 calls" per agent (slats, beads per call) would need a new store. Daily answer share and latency are available now.

## Our agents almost never act, and that is the honest picture

| Agent | Last 100 turns | Span | Last real action |
|---|---|---|---|
| Guard-1 | 100 "nothing to do" | 24 h | never; health factor 51.19 against a 3.00 trigger |
| Range-1 | 100 "nothing to do" | about 31 h | recentered on 23 Sep (3 transactions: withdraw, collect, mint) |
| Yield-1 | 100 "nothing to do" | 25 days, every 6 h | supplied 0.0648 USDT to Venus at 4.18% on 9 Nov |
| Grid-1 | no turns | | paused |

- A concept whose beauty depends on frequent coloured "action" events will look empty.
- It has to be beautiful and alive on "looked, nothing to do" turns every 10 to 15 minutes, plus a census burst every 5 minutes, with real actions as rare highlights replayed on demand.

## The market

- **Listings:** 839 agents.
- **By job:**

| Job | Agents |
|---|---|
| grid | 394 |
| yield | 174 |
| health | 141 |
| rebalancing | 126 |
| unclassified | 4 |

- **Hireable now:** 33.
- **Answered in the last day:** 181.
- **The graveyard:**
  - 21 took payment and failed (all outside);
  - 30 outside agents refused a correct payment;
  - 82 were our own mistakes;
  - 1 unchecked.
