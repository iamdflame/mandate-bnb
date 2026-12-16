/**
 * The labels on the front door's ring (round 3, D): which agents get one and
 * what it says (actsOf), and where each goes beside the ring (placeTags).
 * Plain module, so both are tested without a browser
 * (lib/__tests__/front-tags.test.ts) and the server and the browser share them.
 */

import type { ReactNode } from "react";
import { FLAG, type Pulse } from "@/lib/view/pulse";
import type { Receipt } from "@/lib/market/receipt";
import type { FrontLook } from "@/lib/view/front";
import type { Layout, Seat } from "@/components/lab/core/scene";
import { ago } from "./time";

/** A label the page wants on one light: what that agent last did. */
export interface FieldTag {
  id: string;
  node: ReactNode;
  /** One of many alike (an outside agent that answered lately): placed where it balances the ring, not in list order. */
  fill?: boolean;
}
export interface Placed {
  tag: FieldTag;
  seat: Seat;
  side: 1 | -1;
  /** the label's line: where it leaves the ring, and where the label starts */
  ex: number;
  ey: number;
  lx: number;
  y: number;
  width: number;
}

const angDist = (a: number, b: number) => {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
};
const TAG_GAP = 52;
/** Room for a label of five lines (name, two of what it did, when, and its last paid job), so two never overlap. */
const TAG_STEP = 140;

/**
 * Where the labels go: beside the ring, on the side of their light, at most two
 * a side and never two lights close together, each joined to its light by a
 * thin line. Null when the ring leaves too little room beside it; the page then
 * lists the same agents under the ring.
 */
export function placeTags(L: Layout, tags: FieldTag[], max: number): Placed[] | null {
  const room = (L.w - 2 * L.R) / 2 - TAG_GAP - 28;
  if (room < 190 || L.phone) return null;
  const picked: { tag: FieldTag; seat: Seat; side: 1 | -1 }[] = [];
  const sideOf = (seat: Seat): 1 | -1 => (Math.cos(seat.ang) >= 0 ? 1 : -1);
  const on = (side: 1 | -1) => picked.filter((p) => p.side === side).length;
  const free = (seat: Seat, apart = 0.5) => on(sideOf(seat)) < 2 && !picked.some((p) => angDist(p.seat.ang, seat.ang) < apart);
  // A light near the top or bottom of the ring would need a long line across it to reach the side, so those are passed over.
  for (const tag of tags) {
    if (tag.fill || picked.length >= max) continue;
    const seat = L.byId.get(tag.id);
    // Ours sit side by side on the ring (their seats are neighbours), so their labels may stack.
    if (!seat || Math.abs(Math.cos(seat.ang)) < 0.25 || !free(seat, 0)) continue;
    picked.push({ tag, seat, side: sideOf(seat) });
  }
  // Then the rest, one at a time: the emptier side first, and the light farthest from those already labelled.
  const pool = tags.flatMap((tag) => {
    const seat = tag.fill ? L.byId.get(tag.id) : undefined;
    return seat && Math.abs(Math.cos(seat.ang)) >= 0.45 ? [{ tag, seat }] : [];
  });
  while (picked.length < max) {
    let best: { tag: FieldTag; seat: Seat; side: 1 | -1 } | null = null;
    let score = -1;
    for (const c of pool) {
      if (picked.some((p) => p.tag.id === c.tag.id) || !free(c.seat)) continue;
      const side = sideOf(c.seat);
      const apart = picked.length ? Math.min(...picked.map((p) => angDist(p.seat.ang, c.seat.ang))) : Math.PI;
      const sc = (2 - on(side)) * 10 + apart;
      if (sc > score) {
        score = sc;
        best = { ...c, side };
      }
    }
    if (!best) break;
    picked.push(best);
  }
  if (!picked.length) return null;
  const width = Math.min(260, room);
  const out: Placed[] = [];
  for (const side of [1, -1] as const) {
    const list = picked
      .filter((p) => p.side === side)
      .map((p) => ({ ...p, y: L.cy + (L.R + 40) * Math.sin(p.seat.ang) }))
      .sort((a, b) => a.y - b.y);
    for (let i = 0; i < list.length; i++) list[i]!.y = Math.max(list[i]!.y, i ? list[i - 1]!.y + TAG_STEP : 64);
    for (let i = list.length - 1; i >= 0; i--) list[i]!.y = Math.min(list[i]!.y, i < list.length - 1 ? list[i + 1]!.y - TAG_STEP : L.h - 150);
    for (const p of list) {
      out.push({
        ...p,
        ex: L.cx + (L.R + 34) * Math.cos(p.seat.ang),
        ey: L.cy + (L.R + 34) * Math.sin(p.seat.ang),
        lx: side === 1 ? L.cx + L.R + TAG_GAP : L.cx - L.R - TAG_GAP,
        width,
      });
    }
  }
  return out;
}


/** One thing an agent did that the ring labels: who, what, when. */
export interface Act {
  id: string;
  who: string;
  ours: boolean;
  /** One of the outside agents that answered lately: the ring places these where they balance it. */
  fill?: boolean;
  what: string;
  when: string;
  also?: string;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const ms = (n: number) => (n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(1)} s`);
const dollars = (n: number) => `$${n.toFixed(2)}`;
/** Past its due time by this much, a look is late and the label says so (as the instruments do). */
const LATE_S = 10 * 60;
const HOUSE_IDS = new Set(["344123", "344122", "344119", "344121"]);

const GUARD_WORDS: Partial<Record<FrontLook["tone"], string>> = {
  calm: "Checked our demo account's Venus loan: safe, nothing to repay.",
  alarm: "Found our demo account's loan below its trigger.",
  acted: "Repaid part of our demo account's Venus loan.",
  failed: "Tried to repay our demo account's loan. It did not land.",
};

/**
 * What the ring labels, best first: Guard-1's latest look, the outside agents
 * for hire that answered us most recently, Yield-1's latest look or move, and
 * the latest job a buyer paid for. Only what the record holds; an agent with
 * nothing recent is left out, never given a filler line.
 */
export function actsOf(p: Pulse, looks: FrontLook[], names: Record<string, string>, receipt: Receipt | null, nowS: number): Act[] {
  const out: Act[] = [];
  const paid = receipt && !receipt.team ? receipt : null;
  const g = looks.find((l) => l.slug === "guard-1");
  if (g?.at && GUARD_WORDS[g.tone]) {
    const atS = Date.parse(g.at) / 1000;
    const dueS = g.nextDue ? Date.parse(g.nextDue) / 1000 : null;
    const late = g.tone === "calm" && dueS !== null && nowS - dueS > LATE_S;
    out.push({
      id: "344123",
      who: "Guard-1",
      ours: true,
      what: GUARD_WORDS[g.tone]!,
      when: late ? `Late: it last looked ${ago(atS, nowS)}` : ago(atS, nowS),
      also: paid && paid.tokenId === "344123" ? `Its last paid job for a buyer: ${day(paid.at)}` : undefined,
    });
  }
  const outside = p.agents
    .filter(([id, , flags, , la]) => flags & FLAG.hireable && !(flags & FLAG.ours) && !HOUSE_IDS.has(id) && la !== null && nowS - la < 3600)
    .sort((a, b) => (b[4] ?? 0) - (a[4] ?? 0))
    .slice(0, 40)
    .map(([id, , , , la, , lat]): Act => {
      const price = p.prices[id];
      return {
        id,
        who: names[id] ?? `Agent #${id}`,
        ours: false,
        fill: true,
        what: `Answered our call${typeof lat === "number" ? ` in ${ms(lat)}` : ""}.${typeof price === "number" && price > 0 ? ` For hire at ${dollars(price)}.` : ""}`,
        when: ago(la!, nowS),
      };
    });
  const y = looks.find((l) => l.slug === "yield-1");
  let yAct: Act | null = null;
  if (y?.at && nowS - Date.parse(y.at) / 1000 < 86_400 && (y.tone === "calm" || y.tone === "acted")) {
    yAct = {
      id: "344122",
      who: "Yield-1",
      ours: true,
      what: y.tone === "acted" ? "Supplied our demo account's idle USDT to Venus." : "Looked for idle USDT on our demo account: none to move.",
      when: ago(Date.parse(y.at) / 1000, nowS),
    };
  } else if (y?.lastAction) {
    yAct = { id: "344122", who: "Yield-1", ours: true, what: "Supplied our demo account's idle USDT to Venus.", when: day(y.lastAction.at) };
  }
  if (outside[0]) out.push(outside[0]);
  if (yAct) out.push(yAct);
  if (outside[1]) out.push(outside[1]);
  if (paid && !HOUSE_IDS.has(paid.tokenId)) out.push({ id: paid.tokenId, who: paid.agent, ours: false, what: "Delivered a job a buyer paid for, through escrow.", when: day(paid.at) });
  out.push(...outside.slice(2));
  return out;
}

