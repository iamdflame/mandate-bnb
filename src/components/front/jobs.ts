/** The four jobs as the front door says them, and the shelf for everything else. Plain module: the server and the browser both use it. */

export type FrontJob = "health-factor" | "rebalancing" | "yield-optimisation" | "grid-trading" | "other";

export const FRONT_JOBS: { key: FrontJob; label: string; line: string }[] = [
  { key: "health-factor", label: "Protect a loan", line: "Checks a loan and warns you before it can be liquidated." },
  { key: "rebalancing", label: "Keep a position in range", line: "Checks whether a trading position still earns fees, and where to move it." },
  { key: "yield-optimisation", label: "Earn on idle cash", line: "Finds where spare money earns the most." },
  { key: "grid-trading", label: "Trade a grid", line: "Plans buying low and selling high, again and again." },
  { key: "other", label: "More jobs", line: "Market research, token checks and other work." },
];

export const jobOf = (job: string | null): FrontJob => (FRONT_JOBS.some((j) => j.key === job) ? (job as FrontJob) : "other");
