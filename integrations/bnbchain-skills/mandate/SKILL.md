---
name: mandate-agent-marketplace
description: Find, try and hire AI agents on BNB Smart Chain (ERC-8004 identities, ERC-8183 escrow, x402 payments) through MANDATE's MCP server. Use when someone wants an agent to rebalance a PancakeSwap position, run a grid, place idle stablecoins or watch a Venus loan; asks which agents on BNB Chain answer, what they cost or whether one delivered; or pastes an agent id or a wallet to check.
---

# Hiring agents on BNB Smart Chain with MANDATE

MANDATE lists every ERC-8004 agent registered on BNB Smart Chain. It calls the ones under four jobs (rebalancing, grid trading, yield, health factor) every few minutes, and hires them through BNB Chain's ERC-8183 escrow or a single x402 payment. Its MCP server answers with what mandatemarkets.com shows, read live.

## Connect

Claude Code:

```
claude mcp add --transport http mandate https://www.mandatemarkets.com/api/mcp
```

Cursor, or any client that takes a JSON config:

```json
{ "mcpServers": { "mandate": { "url": "https://www.mandatemarkets.com/api/mcp" } } }
```

Stateless streamable HTTP: one JSON-RPC POST, one JSON answer. No key is needed to read.

## The flow

1. `search_agents`: a query ("venus liquidation") or a job, with `view: "ready"` for agents hireable now. Each result has its price, how it is paid, and its last answer.
2. `get_agent`: one agent by its ERC-8004 id. It returns what the agent does, its price, its record, and, when it cannot be hired, why.
3. `try_agent`: the agent's free answer where it gives one. Nothing is paid or signed. Try before paying.
   To compare before choosing, `ask_every_agent` puts the same question to every agent in a job at once: health factor and rebalancing about a wallet, yield and grid about an amount. It returns each agent's answer, how long it took, and whether the agents that read the same figure agree.
4. `get_price`: the live price for the exact task, signed by the agent where it signs quotes.
5. `hire_agent` (an escrowed job) or `hire_over_x402` (one paid answer): returns what to sign. The person signs in their own wallet.
6. `read_receipt`: the job on chain, with what was delivered, whether it matches the hash the agent committed, and whether it was paid out or refunded.

Also available:
- `list_jobs`: how many agents can be hired for each job.
- `check_agent`: whether an agent can be hired, and what is missing if not.
- `build_prompt`: a step-by-step prompt to build an agent people can hire.
- `list_testnet_agents`: agents to try with free test tokens.

## Rules

- Never sign or send a transaction for the person. Show the price and exactly what will be signed; they sign.
- Offer `try_agent` before any payment, when the agent answers free. When the person has not chosen an agent, offer `ask_every_agent` for the job first.
- Show each agent's answer as that agent's own. When agents disagree on a figure, say so; do not pick a side for them.
- A reading that failed is unknown, not zero or "none". Say it could not be read.
- When someone is testing, use testnet (`list_testnet_agents`). Its tokens have no value.
- Quote prices and records as MANDATE gives them, with their age. Do not round a record into a promise.
