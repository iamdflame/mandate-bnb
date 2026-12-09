# A MANDATE skill for bnb-chain/bnbchain-skills

**What it adds:** `mandate/SKILL.md`. With it, an assistant in Claude Code, Cursor or Codex can find, try and hire BNB Smart Chain agents through MANDATE's public MCP server, at https://www.mandatemarkets.com/api/mcp.

**Why it belongs in BNB's skills:** a builder who ships an agent with BNB Agent Studio can be found and hired from the same tools they built it with. A buyer's assistant can also check an agent's record before paying it.

**Checked on 9 Dec 2026:**
- The server answers `tools/list` with 16 tools.
- `search_agents` returns live results: 767 listed, 30 hireable.

**To open the pull request:**
1. Fork https://github.com/bnb-chain/bnbchain-skills.
2. Place `mandate/` where that repository keeps its skills, and add it to its index if it has one.
3. Open the pull request with this text as its description.
