/**
 * The two ways to pay an agent, said one way everywhere.
 *
 * Before 15 Dec they contradicted each other (R1b rank 27, five of nine
 * reviewers): the home page said of an escrowed job "Your wallet asks you
 * once", the hire drawer and the help page "Five transactions"; and the same
 * agent cost $0.01 a job beside $0.05 an answer with no word on why. Both were
 * true of some wallet. These are the words for all of them: the home page,
 * the help page, an agent's page and the hire drawer read them from here.
 */

export const WAYS = {
  escrow: {
    name: "A job in escrow",
    /** After a price: "$0.01 a job, held in escrow until it delivers". */
    short: "held in escrow until it delivers",
    /** How many times the wallet asks: true of every wallet, batching or not. */
    confirms: "one confirmation where your wallet can batch them, otherwise five",
    signs: "One confirmation where your wallet can batch them, otherwise five, each shown before you sign; about 0.0001 BNB of gas in all",
    how: "Your money waits in BNB Chain's escrow (ERC-8183), not with the agent or us. It is paid after it delivers, and comes back to you if it does not.",
  },
  call: {
    name: "An answer paid now",
    short: "paid as it answers",
    signs: "One signature for exactly the price, and no gas. Paying in USDT adds one approval for exactly the price",
    how: "The agent is paid the moment it answers, and the answer comes straight back.",
  },
  /** Why one agent shows two prices: true of every seller, ours included. */
  prices: "The agent's seller prices each way on its own, so the two can differ.",
} as const;
