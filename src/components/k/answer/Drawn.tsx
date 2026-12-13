import type { Drawn as DrawnShape, DrawnGrid, DrawnHealth, DrawnPick, DrawnPreview, DrawnRanges, DrawnRanking } from "@/lib/view/answer";
import Clamp from "@/components/k/Clamp";

/**
 * An answer, drawn. Each figure lays out values the agent sent (lib/view/
 * answer finds them); the scale under a health factor is Venus's own, where
 * below 1 a loan can be liquidated. The exact bytes stay one tap away in
 * AnswerView, under the drawing.
 */

const usd = (n: number) => (Math.abs(n) >= 1000 ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : Math.abs(n) >= 1 ? `$${n.toFixed(2)}` : `$${n.toPrecision(3)}`);
const price = (n: number) => (n >= 1000 ? n.toLocaleString("en-US", { maximumFractionDigits: 0 }) : n >= 1 ? n.toFixed(2) : n.toPrecision(4));

function Health({ d }: { d: DrawnHealth }) {
  // The scale runs from 0 to 3; a loan past 3 sits at the end, and the number says how far.
  const MAX = 3;
  const at = d.hf === null ? null : (Math.max(0, Math.min(d.hf, MAX)) / MAX) * 100;
  const zone = d.hf === null ? "none" : d.hf < 1 ? "liquidatable" : d.hf < 1.05 ? "danger" : d.hf < 1.5 ? "thin" : "healthy";
  const words = { none: "Nothing borrowed, so it cannot be liquidated", liquidatable: "Below 1: it can be liquidated now", danger: "One ordinary price move from liquidation", thin: "Thin headroom", healthy: "Healthy" }[zone];
  return (
    <figure className="k-draw k-draw--health" data-zone={zone}>
      <div className="k-draw__head">
        <span className="k-draw__big k-num">{d.hf === null ? "No debt" : d.hf.toFixed(2)}</span>
        <span className="k-draw__cap">
          {d.hf === null ? null : <>Health factor. </>}
          {words}
        </span>
      </div>
      {at !== null ? (
        <div className="k-gauge" role="img" aria-label={`Health factor ${d.hf!.toFixed(2)}, on a scale where 1 is liquidation`}>
          <div className="k-gauge__track">
            <span className="k-gauge__zone" data-z="red" style={{ left: 0, width: `${100 / MAX}%` }} />
            <span className="k-gauge__zone" data-z="amber" style={{ left: `${100 / MAX}%`, width: `${(0.5 * 100) / MAX}%` }} />
            <span className="k-gauge__zone" data-z="green" style={{ left: `${(1.5 * 100) / MAX}%`, right: 0 }} />
            <span className="k-gauge__mark" style={{ left: `${at}%` }} />
          </div>
          <div className="k-gauge__ticks k-num" aria-hidden="true">
            <span style={{ left: `${100 / MAX}%` }}>1</span>
            <span style={{ left: `${(1.5 * 100) / MAX}%` }}>1.5</span>
            <span style={{ left: "100%" }}>3+</span>
          </div>
        </div>
      ) : null}
      <dl className="k-draw__facts">
        {d.collateralUsd !== null ? (
          <div>
            <dt>Collateral</dt>
            <dd className="k-num">{usd(d.collateralUsd)}</dd>
          </div>
        ) : null}
        {d.debtUsd !== null ? (
          <div>
            <dt>Debt</dt>
            <dd className="k-num">{usd(d.debtUsd)}</dd>
          </div>
        ) : null}
        {d.liquidationPriceUsd !== null ? (
          <div>
            <dt>Liquidated if its collateral falls to</dt>
            <dd className="k-num">{usd(d.liquidationPriceUsd)}</dd>
          </div>
        ) : null}
        {d.target !== null ? (
          <div>
            <dt>Its target</dt>
            <dd className="k-num">{d.target.toFixed(2)}</dd>
          </div>
        ) : null}
      </dl>
      {/* Its words whole, clamped by lines with Read all: never cut mid-word (13 Dec). */}
      {d.verdict ? (
        <figcaption className="k-draw__note">
          <Clamp text={`In its words: “${d.verdict}”`} />
        </figcaption>
      ) : null}
    </figure>
  );
}

function Ranking({ d }: { d: DrawnRanking }) {
  const max = Math.max(...d.rows.map((r) => r.pct), 0);
  return (
    <figure className="k-draw">
      <figcaption className="k-draw__cap">The rates it found, highest first</figcaption>
      <ol className="k-bars">
        {d.rows.map((r) => (
          <li key={r.label}>
            <span className="k-bars__l">{r.label}</span>
            <span className="k-bars__t" aria-hidden="true">
              <span className="k-bars__f" style={{ width: `${max > 0 ? Math.max(1.5, (Math.max(0, r.pct) / max) * 100) : 0}%` }} />
            </span>
            <span className="k-bars__v k-num">{r.pct.toFixed(2)}%</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function Grid({ d }: { d: DrawnGrid }) {
  return (
    <figure className="k-draw">
      <figcaption className="k-draw__cap">
        Its grid, {d.levels.length} levels{d.price !== null ? <>, the price now {price(d.price)}</> : null}
      </figcaption>
      <ol className="k-ladder">
        {d.levels.map((l, i) => (
          <li key={`${l.price}-${i}`} data-side={l.side ?? undefined}>
            <span className="k-ladder__p k-num">{price(l.price)}</span>
            <span className="k-ladder__s">{l.side ?? ""}</span>
            <span className="k-ladder__u k-num">{l.usd !== null ? usd(l.usd) : ""}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function Ranges({ d }: { d: DrawnRanges }) {
  return (
    <figure className="k-draw">
      <figcaption className="k-draw__cap">Each position against its range</figcaption>
      <ul className="k-ranges">
        {d.rows.map((r) => {
          const lo = Math.min(r.lower, r.now);
          const hi = Math.max(r.upper, r.now);
          const pad = (hi - lo) * 0.08 || 1;
          const at = (x: number) => ((x - (lo - pad)) / (hi + pad - (lo - pad))) * 100;
          const state = r.closed ? "Closed" : r.inRange ? "In range" : r.offPct !== null ? `Out of range, ${Math.round(r.offPct)}% away` : "Out of range";
          return (
            <li key={r.id} data-in={r.inRange ? "1" : "0"}>
              <div className="k-ranges__top">
                <span className="k-ranges__id">
                  #{r.id}
                  {r.label ? <span> {r.label}</span> : null}
                </span>
                <span className={`k-tag ${r.inRange ? "" : "k-tag--warn"}`}>{state}</span>
              </div>
              <div className="k-ranges__bar" aria-hidden="true">
                <span className="k-ranges__band" style={{ left: `${at(r.lower)}%`, width: `${Math.max(0.8, at(r.upper) - at(r.lower))}%` }} />
                <span className="k-ranges__now" style={{ left: `${at(r.now)}%` }} />
              </div>
              {r.note ? <Clamp text={r.note} lines={2} className="k-ranges__note" /> : null}
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

function Preview({ d }: { d: DrawnPreview }) {
  return (
    <figure className="k-draw">
      <figcaption className="k-draw__cap">What a paid job returns, in its own words</figcaption>
      <Clamp text={d.returns} lines={4} className="k-draw__text" />
      {d.examples.length ? (
        <ul className="k-draw__ex">
          {d.examples.map((e) => (
            <li key={e}>
              <Clamp text={e} lines={2} />
            </li>
          ))}
        </ul>
      ) : null}
      {d.note ? <Clamp text={d.note} className="k-draw__note" /> : null}
    </figure>
  );
}

function Pick({ d }: { d: DrawnPick }) {
  return (
    <figure className="k-draw k-draw--pick">
      <div className="k-draw__head">
        <span className="k-draw__big k-num">{d.pct.toLocaleString("en-US", { maximumFractionDigits: 2 })}%</span>
        <span className="k-draw__cap">
          {d.basis}
          {d.sizeUsd !== null ? ` on ${usd(d.sizeUsd)}` : ""}
        </span>
      </div>
      <p className="k-draw__text">
        Its pick: <strong>{d.venue}</strong>
      </p>
      {d.declined ? (
        <figcaption className="k-draw__note">
          <Clamp text={`In its words: “${d.declined}”`} />
        </figcaption>
      ) : null}
    </figure>
  );
}

export default function Drawn({ d }: { d: DrawnShape }) {
  if (d.kind === "health") return <Health d={d} />;
  if (d.kind === "pick") return <Pick d={d} />;
  if (d.kind === "ranking") return <Ranking d={d} />;
  if (d.kind === "grid") return <Grid d={d} />;
  if (d.kind === "ranges") return <Ranges d={d} />;
  return <Preview d={d} />;
}
