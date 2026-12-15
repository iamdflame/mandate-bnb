"use client";

import { HF_BANDS } from "@/lib/diagnose/bands";
import { numberText } from "@/lib/view/desk";
import { rangeInPrices, showPrice, type RangeInPrices } from "@/lib/diagnose/range";
import type { Read, WalletCheck } from "./AppData";
import { Val } from "./HideValues";
import { Since, Unread } from "./parts";
import { heldUsd, type EscrowItem } from "@/lib/view/escrow";

type Position = WalletCheck["positions"][number];

/** Where a health factor stands: danger under 1.05, thin under 1.5 (lib/diagnose/bands), healthy above. */
export function hfBand(hf: number): "danger" | "thin" | "ok" {
  return hf < HF_BANDS.danger ? "danger" : hf < HF_BANDS.thin ? "thin" : "ok";
}

/** A health factor on a line from 1 (liquidated) to 3 and beyond, with the two bands marked. */
export function HfGauge({ hf }: { hf: number }) {
  const at = (v: number) => `${(Math.min(Math.max(v, 1), 3) - 1) * 50}%`;
  return (
    <span className="ap-hf" data-band={hfBand(hf)} aria-hidden="true">
      <span className="ap-hf__track" />
      <span className="ap-hf__mark" style={{ left: at(HF_BANDS.danger) }} />
      <span className="ap-hf__mark ap-hf__mark--thin" style={{ left: at(HF_BANDS.thin) }} />
      <span className="ap-hf__dot" style={{ left: at(hf) }} />
    </span>
  );
}

/** A price axis: the span every position of one pair is drawn on, so different ranges draw as different bars. */
export interface PriceAxis {
  min: number;
  max: number;
}

/** One axis per pair, from every range and price on it, with a little room at each end. */
export function axesOf(ranges: (RangeInPrices | null)[]): Map<string, PriceAxis> {
  const out = new Map<string, PriceAxis>();
  for (const r of ranges) {
    if (!r) continue;
    const key = `${r.base}/${r.quote}`;
    const a = out.get(key) ?? { min: Infinity, max: -Infinity };
    out.set(key, { min: Math.min(a.min, r.low, r.now), max: Math.max(a.max, r.high, r.now) });
  }
  for (const [k, a] of out) {
    const pad = Math.max((a.max - a.min) * 0.08, a.max * 0.01);
    out.set(k, { min: Math.max(0, a.min - pad), max: a.max + pad });
  }
  return out;
}

/**
 * A position's range as a bar on its pair's price axis, the price marked on
 * it: inside the band is in range. Without prices (a token that would not
 * give its decimals) it falls back to the range and tick alone.
 */
export function RangeBar({ p, r, axis, labels = false }: { p: Position; r?: RangeInPrices | null; axis?: PriceAxis | null; labels?: boolean }) {
  if (r && axis && axis.max > axis.min) {
    const at = (v: number) => `${Math.min(100, Math.max(0, ((v - axis.min) / (axis.max - axis.min)) * 100))}%`;
    return (
      <span className={`ap-range${labels ? " ap-range--labelled" : ""}`} data-in={p.inRange === null ? "unknown" : p.inRange ? "1" : "0"} aria-hidden="true">
        <span className="ap-range__band" style={{ left: at(r.low), right: `calc(100% - ${at(r.high)})` }} />
        <span className="ap-range__tick" style={{ left: at(r.now) }} />
        {labels ? (
          <>
            {/* The price over its marker, the range's ends under the band: the bar reads without its sentence. */}
            <span className="ap-range__lab ap-range__lab--now k-num" style={{ left: at(r.now) }}>
              {showPrice(r.now)}
            </span>
            <span className="ap-range__lab ap-range__lab--lo k-num" style={{ left: at(r.low) }}>
              {showPrice(r.low)}
            </span>
            <span className="ap-range__lab ap-range__lab--hi k-num" style={{ left: at(r.high) }}>
              {showPrice(r.high)}
            </span>
          </>
        ) : null}
      </span>
    );
  }
  const w = Math.max(1, p.tickUpper - p.tickLower);
  const lo = p.tickLower - w * 0.6;
  const span = w * 2.2;
  const pos = (t: number) => `${Math.min(100, Math.max(0, ((t - lo) / span) * 100))}%`;
  return (
    <span className="ap-range" data-in={p.inRange === null ? "unknown" : p.inRange ? "1" : "0"} aria-hidden="true">
      <span className="ap-range__band" style={{ left: pos(p.tickLower), right: `calc(100% - ${pos(p.tickUpper)})` }} />
      {p.tick !== null ? <span className="ap-range__tick" style={{ left: pos(p.tick) }} /> : null}
    </span>
  );
}

/** Where the price sits against a range, in prices: "453.2 USDT, 41.7% below 776.6 to 793.1". */
export function rangeWords(r: RangeInPrices): string {
  const span = `${showPrice(r.low)} to ${showPrice(r.high)} ${r.quote}`;
  if (!r.side) return `${r.base} at ${showPrice(r.now)}, inside ${span}`;
  return `${r.base} at ${showPrice(r.now)}, ${Math.max(0.1, r.outBy * 100).toFixed(1)}% ${r.side} ${span}`;
}

const pair = (p: Position) => `${p.symbol0 ?? "?"} / ${p.symbol1 ?? "?"}`;

/** A sum of money held: dollars and cents, "under $0.01" below a cent (a price keeps its fractions: lib/view/desk dollarText). */
export function moneyText(v: number): string {
  if (!Number.isFinite(v)) return "";
  if (v > 0 && v < 0.01) return "under $0.01";
  return `$${v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * The person's money, read from the chain: a Venus loan only when there is
 * one, PancakeSwap positions in or out of range, and idle cash. Every figure
 * carries where it was read and when; a part that was not read says so.
 */
export default function Funds({ check, now, onRetry, full = false, escrow, watching = false }: { check: Read<WalletCheck>; now: number | null; onRetry: () => void; full?: boolean; escrow?: Read<EscrowItem[]>; watching?: boolean }) {
  if (check.state === "loading") {
    return (
      <div className="ap-funds" role="status" aria-busy="true" aria-label={watching ? "Reading this wallet from the chain" : "Reading your wallet from the chain"}>
        <span className="ap-skel" style={{ height: 64 }} />
        <span className="ap-skel" style={{ height: 64 }} />
        <span className="ap-skel" style={{ height: 64 }} />
      </div>
    );
  }
  if (check.state === "unread") return <Unread what={watching ? "Its funds" : "Your funds"} why={check.why} onRetry={onRetry} />;

  const c = check.data;
  const v = c.venus;
  const loan = v && (v.borrowUsd ?? 0) > 0;
  const open = c.positions.filter((p) => !p.closed);
  // Every position of a pair on one price axis: a range far from the price looks far from it.
  const ranges = new Map(open.map((p) => [p.tokenId, rangeInPrices(p)]));
  const axes = axesOf([...ranges.values()]);
  const axisFor = (r: RangeInPrices | null | undefined) => (r ? (axes.get(`${r.base}/${r.quote}`) ?? null) : null);
  const inRange = open.filter((p) => p.inRange === true).length;
  const idle = c.idle;
  // Venus answered that the account is in its markets, but not with what is in them: not read, never "no loan".
  const unreadVenus = c.unread.some((u) => /venus/i.test(u)) || Boolean(v?.active && v.borrowUsd === undefined);
  const unreadPositions = c.unread.some((u) => /position|pancake/i.test(u));
  const unreadIdle = c.unread.some((u) => /idle|balance|price/i.test(u));
  const holdings = idle ? [...idle.holdings].filter((h) => h.usd > 0).sort((a, b) => b.usd - a.usd) : [];
  // Supplied without entering the market as collateral (how Yield-1 supplies): earning, nothing borrowed against it.
  const supplied = v?.suppliedUsd ?? 0;
  const supplies = (v?.supplies ?? []).filter((x) => x.suppliedUsd > 0);
  const wallets = c.wallets ?? [];

  return (
    <div className="ap-funds">
      {loan && typeof v.healthFactor === "number" ? (
        <div className="ap-fund" data-kind="loan">
          <p className="ap-fund__label">Venus loan</p>
          <p className="ap-fund__fig">
            <span className="k-num" data-band={hfBand(v.healthFactor)}>
              {v.healthFactor.toFixed(2)}
            </span>
            <span className="ap-fund__unit">health factor</span>
          </p>
          <HfGauge hf={v.healthFactor} />
          <p className="ap-fund__note">
            <Val>{moneyText(v.borrowUsd ?? 0)}</Val> borrowed against <Val>{moneyText(v.collateralUsd ?? 0)}</Val>. Under 1.00 it can be liquidated.
            {supplied > 0 ? (
              <>
                {" "}
                <Val>{moneyText(supplied)}</Val> more is supplied and not borrowed against.
              </>
            ) : null}
          </p>
        </div>
      ) : supplied > 0 ? (
        <div className="ap-fund" data-kind="supply">
          <p className="ap-fund__label">Supplied to Venus</p>
          <p className="ap-fund__fig">
            <Val className="k-num">{moneyText(supplied)}</Val>
            <span className="ap-fund__unit">earning interest, no loan against it</span>
          </p>
          {supplies.length ? (
            <ul className="ap-fund__chips" role="list">
              {supplies.map((x) => (
                <li key={x.vToken}>
                  <span>{x.symbol}</span> <Val>{moneyText(x.suppliedUsd)}</Val>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : unreadVenus ? (
        <div className="ap-fund" data-kind="loan">
          <p className="ap-fund__label">Venus loan</p>
          <p className="ap-fund__note">Not read this time.</p>
        </div>
      ) : full ? (
        <div className="ap-fund" data-kind="loan">
          <p className="ap-fund__label">Venus loan</p>
          <p className="ap-fund__note">No loan on Venus.</p>
        </div>
      ) : null}

      <div className="ap-fund" data-kind="positions">
        <p className="ap-fund__label">PancakeSwap positions</p>
        {unreadPositions && !open.length ? (
          <p className="ap-fund__note">Not read this time.</p>
        ) : open.length ? (
          <>
            <p className="ap-fund__fig">
              <span className="k-num">{inRange}</span>
              <span className="ap-fund__unit">of {open.length} in range</span>
            </p>
            <ul className="ap-fund__list" role="list">
              {open.slice(0, full ? open.length : 3).map((p) => {
                const r = ranges.get(p.tokenId) ?? null;
                return (
                  <li key={p.tokenId} title={r ? rangeWords(r) : undefined}>
                    <span className="ap-fund__pair">{pair(p)}</span>
                    <RangeBar p={p} r={r} axis={axisFor(r)} labels={full} />
                    <span className="ap-fund__state" data-in={p.inRange === null ? "unknown" : p.inRange ? "1" : "0"}>
                      {p.inRange === null ? "Not read" : p.inRange ? "In range" : "Out of range"}
                    </span>
                    {full && r ? <span className="ap-fund__where k-num">{rangeWords(r)}</span> : null}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="ap-fund__note">No open positions.</p>
        )}
      </div>

      <div className="ap-fund" data-kind="idle">
        <p className="ap-fund__label">Idle cash</p>
        {idle ? (
          <>
            <p className="ap-fund__fig">
              <Val className="k-num">{moneyText(idle.totalUsd)}</Val>
              <span className="ap-fund__unit">in the wallet, earning nothing</span>
            </p>
            {holdings.length ? (
              <ul className="ap-fund__chips" role="list">
                {holdings.slice(0, full ? holdings.length : 3).map((h) => (
                  <li key={h.symbol}>
                    <span>{h.symbol}</span> <Val>{numberText(h.amount)}</Val>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <p className="ap-fund__note">{unreadIdle ? "Not read this time." : "None found."}</p>
        )}
      </div>

      {escrow ? <EscrowTile escrow={escrow} /> : null}

      <p className="ap-src ap-funds__src">
        Read from BNB Smart Chain{wallets.length > 1 ? ` across ${wallets.map((w) => (w.who.length ? `the ${w.label.toLowerCase()} ${w.who.join(" and ")} works on` : w.label.toLowerCase())).join(" and ")}` : ""}
        {c.blockNumber ? `, block ${Number(c.blockNumber).toLocaleString("en-GB")}` : ""}, <Since iso={check.at} now={now} />
        {c.unread.length ? `. Not read: ${c.unread.join(", ")}.` : "."}
      </p>
    </div>
  );
}

/**
 * Money of the person's that sits in the escrow, apart from the account
 * value: it is theirs until a job pays out, and comes back to them if the
 * agent does not deliver. Each job, with where it is, is listed under Funds.
 */
function EscrowTile({ escrow }: { escrow: Read<EscrowItem[]> }) {
  if (escrow.state === "loading") return null;
  if (escrow.state === "unread") {
    return (
      <div className="ap-fund" data-kind="escrow">
        <p className="ap-fund__label">In escrow</p>
        <p className="ap-fund__note">Not read this time.</p>
      </div>
    );
  }
  const held = escrow.data.filter((e) => e.held);
  const unread = escrow.data.some((e) => e.state === "unread");
  if (!held.length && !unread) return null;
  const total = heldUsd(escrow.data);
  return (
    <div className="ap-fund" data-kind="escrow">
      <p className="ap-fund__label">In escrow</p>
      {total !== null ? (
        <p className="ap-fund__fig">
          <Val className="k-num">{moneyText(total)}</Val>
          <span className="ap-fund__unit">
            for {held.length} {held.length === 1 ? "job" : "jobs"}, not in the account value
          </span>
        </p>
      ) : (
        <p className="ap-fund__note">{unread ? "One job's escrow was not read this time, so no total is shown." : `${held.length} ${held.length === 1 ? "job holds" : "jobs hold"} money in a token not priced here.`}</p>
      )}
      <ul className="ap-fund__chips" role="list">
        {held.slice(0, 3).map((e) => (
          <li key={e.jobId}>
            <span>{e.agentName}</span> {e.word}
          </li>
        ))}
      </ul>
      <a className="ap-tx" href="/app/funds#escrow">
        Where each one is
      </a>
    </div>
  );
}
