/**
 * What a payment says when it stops, and where the money is: one place for
 * both rails, so every message is true for the state it describes.
 *
 * Before 14 Dec each flow worded its own: a wallet refusal read five ways,
 * and the escrow flow appended "Nothing has left your wallet." to every
 * error, including one after a batch whose result it never read. Pure, for
 * tests.
 */

/** The wallet said no: the person's choice, not an error. */
export function isRefusal(e: unknown): boolean {
  const raw = e instanceof Error ? e.message : String(e);
  const code = (e as { code?: number } | null)?.code;
  return code === 4001 || /user rejected|user denied|rejected the request|denied transaction|request rejected|4001/i.test(raw);
}

export const CANCELLED = "You cancelled.";
export const NOTHING_SENT = "Nothing was sent.";

/** A message from anywhere, as a sentence: no stack, no contract dump, at most 200 characters. */
export function plain(e: unknown): string {
  const raw = (e instanceof Error ? e.message : String(e)).split("\n")[0]!.trim();
  if (/insufficient funds/i.test(raw)) return "Not enough BNB to cover the gas.";
  if (/timed? ?out|timeout/i.test(raw)) return "It took too long to answer.";
  if (/failed to fetch|network ?error|load failed/i.test(raw)) return "The connection dropped.";
  const s = raw.replace(/\s*\(?(request arguments|details|version|contract call):[\s\S]*$/i, "").slice(0, 200);
  return /[.!?]$/.test(s) ? s : `${s}.`;
}

export interface Stopped {
  /** What happened, said first. */
  why: string;
  /** Where the money is now. */
  money: string;
  /** The person chose it: said without red. */
  cancelled: boolean;
}

/**
 * A paid call that stopped. `stage` is where: before the wallet was asked,
 * at the Permit2 approval (`sent` once its transaction exists), at the
 * signature, or after the signed payment went to the seller.
 */
export function callStopped(e: unknown, stage: "quote" | "approve" | "sign" | "settle", sent = false): Stopped {
  if (isRefusal(e) && (stage === "approve" || stage === "sign")) return { why: CANCELLED, money: NOTHING_SENT, cancelled: true };
  const why = plain(e);
  if (stage === "quote" || stage === "sign") return { why, money: NOTHING_SENT, cancelled: false };
  if (stage === "approve") return { why, money: sent ? "The approval did not go through; only its gas was spent." : NOTHING_SENT, cancelled: false };
  // After the signature: the seller either refused the payment (nothing charged) or we cannot tell.
  return { why, money: refusedPayment(e) ? "The seller refused the payment, so nothing was charged." : "Your signed payment reached the seller and we could not tell whether it settled. If it did, it is in Your activity with its transaction.", cancelled: false };
}

/** The seller turned the signed payment down (x402 402, a balance or signature refusal): no money moved. */
function refusedPayment(e: unknown): boolean {
  const raw = e instanceof Error ? e.message : String(e);
  return /refused|was not charged|nothing was charged|does not hold enough|did not recover|already been spent|expired/i.test(raw);
}

/**
 * An escrowed job that stopped before it was funded. `done` counts the
 * steps already on chain, `jobId` names a job opened, and `batchSent` is a
 * batch the wallet sent whose result could not be read.
 */
export function escrowStopped(e: unknown, p: { done: number; jobId: string | null; batchSent: boolean }): Stopped {
  if (p.batchSent) {
    return { why: plain(e), money: "Your wallet sent the job and its result could not be read yet. Look in your wallet's activity before hiring again, so you do not fund a second job.", cancelled: false };
  }
  const refused = isRefusal(e);
  const why = refused ? CANCELLED : plain(e);
  if (p.done === 0) return { why, money: NOTHING_SENT, cancelled: refused };
  return {
    why,
    money: `${p.jobId ? `Job #${p.jobId} is open but not funded. ` : ""}Your $U has not left your wallet; only the gas for ${p.done === 1 ? "one step" : `${p.done} steps`} was spent. Trying again carries on from here.`,
    cancelled: refused,
  };
}

/** Seconds as a person says them: "4.2 s", "38 s", "2 min". */
export function secondsText(ms: number): string {
  const s = ms / 1000;
  if (s < 10) return `${s.toFixed(1)} s`;
  if (s < 90) return `${Math.round(s)} s`;
  return `${Math.round(s / 60)} min`;
}

/** How long ago, as a person says it: "just now", "4 min ago", "2 h ago", "3 days ago". */
export function agoText(ms: number): string {
  const m = Math.floor(ms / 60_000);
  if (!Number.isFinite(ms) || m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

/** "usually about 3 s" from an agent's record, or null with none. */
export function usualText(ms: number | null): string | null {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return null;
  return `usually about ${secondsText(ms)}`;
}
