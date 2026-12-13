/**
 * One hire's title, as its receipt states it (/hires/{jobId}).
 *
 * Receipts were titled "Hire #57275" (13 Dec): a number that says nothing
 * about what was bought. This says who did what, about which wallet, for how
 * much, from the job's own record: "Range-1 checked the PancakeSwap positions
 * of 0xbFAA…7F0A, for $0.01". It names what the job asked for, not what the
 * answer concluded, so it is true whatever the answer said; and a job that was
 * not delivered says the agent was hired to do it, never that it did.
 *
 * Pure, so the page, its metadata and the tests read the same words.
 */

import type { Category } from "@/lib/config";
import { subjectOfTask } from "@/lib/escrow/seller";
import { shortHex } from "./format";
import { usdText } from "./agent";

const ADDRESS = /0x[0-9a-fA-F]{40}/;

/**
 * What a job's description asks, in words. BNB's signed form is JSON whose
 * other fields carry addresses too (its currency is the $U contract, which
 * read as the job's wallet on 13 Dec), so only its `task` is read; any other
 * description is the task itself.
 */
export function taskText(description: string): string {
  try {
    const d = JSON.parse(description) as unknown;
    if (d && typeof d === "object") return typeof (d as { task?: unknown }).task === "string" ? (d as { task: string }).task : "";
  } catch {
    /* plain text: the description is the task */
  }
  return description;
}

/**
 * The wallet or position a job was about: our record's subject, else a buyer's
 * input that says it is a wallet, else what its task names. Null when none
 * says, rather than the first address that happens to be in the text.
 */
export function jobSubject(o: { subject: string | null; inputs: Record<string, string> | null; description: string; slug: string }): string | null {
  if (o.subject) return o.subject;
  for (const k of ["wallet", "address", "account", "owner"]) {
    const v = o.inputs?.[k]?.match(ADDRESS)?.[0];
    if (v) return v;
  }
  if (typeof o.inputs?.task === "string") {
    const t = subjectOfTask(o.inputs.task, o.slug);
    if (t) return t;
  }
  return subjectOfTask(taskText(o.description), o.slug);
}

export interface HireTitleIn {
  /** The agent's name, or null when we could not name it. */
  name: string | null;
  /** The wallet the escrow pays, named when the agent cannot be. */
  provider: string;
  /** The job family it was hired as, when known. */
  job: Category | null;
  /** What the job was about: a wallet address or a position number, when it names one. */
  subject: string | null;
  /** The budget in dollars ($U is a dollar token), or null when it could not be read. */
  usd: number | null;
  /** Submitted on chain (SUBMITTED or COMPLETED). */
  delivered: boolean;
}

/** What a job of this family does, done and to do. */
function task(job: Category | null, subject: string | null): { did: string; todo: string } {
  const wallet = subject && /^0x[0-9a-fA-F]{40}$/.test(subject) ? shortHex(subject) : null;
  const position = subject && /^\d{1,12}$/.test(subject) ? subject : null;
  const same = (s: string) => ({ did: s, todo: s });
  switch (job) {
    case "rebalancing":
      if (position) return { did: `checked PancakeSwap position #${position}`, todo: `check PancakeSwap position #${position}` };
      return wallet ? { did: `checked the PancakeSwap positions of ${wallet}`, todo: `check the PancakeSwap positions of ${wallet}` } : { did: "checked a wallet's PancakeSwap positions", todo: "check a wallet's PancakeSwap positions" };
    case "health-factor":
      return same(wallet ? `read the health of Venus account ${wallet}` : "read a Venus account's health");
    case "yield-optimisation":
      return wallet ? { did: `compared yields for ${wallet}`, todo: `compare yields for ${wallet}` } : { did: "compared yields on BNB Chain", todo: "compare yields on BNB Chain" };
    case "grid-trading":
      return wallet ? { did: `planned a trading grid for ${wallet}`, todo: `plan a trading grid for ${wallet}` } : { did: "planned a trading grid", todo: "plan a trading grid" };
    default:
      return { did: "delivered an escrowed job", todo: "do an escrowed job" };
  }
}

/** The title in two parts, so a page can link the agent's name: who, then what it did and for how much. */
export function hireTitleParts(o: HireTitleIn): { who: string; named: boolean; rest: string } {
  const named = Boolean(o.name?.trim());
  const who = named ? o.name!.trim() : `An agent we could not name (${shortHex(o.provider)})`;
  const t = task(o.job, o.subject);
  const price = o.usd !== null && Number.isFinite(o.usd) && o.usd > 0 ? `, for ${usdText(o.usd)}` : "";
  return { who, named, rest: ` ${o.delivered ? t.did : `was hired to ${t.todo}`}${price}` };
}

/** "Range-1 checked the PancakeSwap positions of 0xbFAA…7F0A, for $0.01"; "An agent we could not name (0x004c…dBFD) was hired to do an escrowed job, for $0.10". */
export function hireTitle(o: HireTitleIn): string {
  const p = hireTitleParts(o);
  return `${p.who}${p.rest}`;
}
