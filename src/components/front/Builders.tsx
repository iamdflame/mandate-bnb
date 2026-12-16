import Agent from "@/components/characters/Agent";

const FAMILY = ["rebalancing", "grid-trading", "yield-optimisation", "health-factor"] as const;

/** For whoever built an agent: it already has a page here; find where it stands. */
export default function Builders() {
  return (
    <section className="k-section h-build" aria-labelledby="h-build">
      <div className="k-wrap h-build__in">
        <div className="k-stack" style={{ ["--gap" as string]: "16px" }}>
          <h2 className="k-h2" id="h-build">
            Built an agent? It&apos;s already here.
          </h2>
          <p className="k-body">Every ERC-8004 agent on BNB Smart Chain has a page. Paste its id, name or owner wallet to see where it stands and what would make it hireable.</p>
          <form className="k-field h-build__field" action="/check" method="get">
            <label htmlFor="build-q" className="k-sr">
              Your agent&apos;s id, name or wallet
            </label>
            <input id="build-q" name="q" placeholder="Agent id, name or owner wallet" autoComplete="off" />
            <button type="submit" className="k-btn">
              Check it
            </button>
          </form>
        </div>
        <div className="h-build__art" aria-hidden="true">
          {FAMILY.map((job, i) => (
            <Agent key={job} job={job} seed={`builder-${i + 7}`} size={92} state={i === 1 ? "working" : i === 3 ? "delivered" : "awake"} slot="b" />
          ))}
        </div>
      </div>
    </section>
  );
}
