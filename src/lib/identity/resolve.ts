/**
 * Who is using the app: one answer, from what this browser knows.
 *
 * Viewing needs no signature: every figure the app shows is read from the
 * public chain or our public records, so an address is enough to show a
 * person their agents, funds and permissions. Acting still needs the wallet
 * itself to sign, and `canSign` says whether that is possible right now.
 *
 * Precedence, first that applies:
 *   1. a connected wallet (an unlocked passkey wallet installs itself as the
 *      provider, so it counts here)          can sign
 *   2. the passkey wallet this browser remembers, still locked   view only
 *   3. the wallet this browser last connected, while it reconnects  view only
 *   4. an address pasted to watch                                view only
 *   5. nobody yet
 *
 * The server learns the same answer from a hint cookie (`mandate_id`) the
 * browser writes, so a returning person's app is painted with their address
 * and skeletons instead of a logged-out gate. The cookie is a hint, never a
 * credential: anyone may view any address, and nothing is written for one.
 *
 * Pure, so the browser, the server and the tests read the same rules.
 */

export type IdentityKind = "wallet" | "passkey" | "watch" | "none";

export interface Identity {
  address: `0x${string}` | null;
  kind: IdentityKind;
  /** The wallet can sign here and now: write controls are live. */
  canSign: boolean;
}

export interface IdentityInput {
  /** The account the connected provider reports, if any. */
  connected?: string | null;
  /** The passkey wallet this browser remembers, locked or not. */
  passkey?: string | null;
  /** An address the person pasted to watch. */
  watched?: string | null;
  /** The wallet this browser last connected and has not disconnected: theirs, view only until it answers again. */
  remembered?: string | null;
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
export const isAddress = (a: string | null | undefined): a is `0x${string}` => Boolean(a && ADDRESS.test(a));

export const NOBODY: Identity = { address: null, kind: "none", canSign: false };

export function resolveIdentity(input: IdentityInput): Identity {
  if (isAddress(input.connected)) {
    const passkey = isAddress(input.passkey) && input.passkey.toLowerCase() === input.connected.toLowerCase();
    return { address: input.connected, kind: passkey ? "passkey" : "wallet", canSign: true };
  }
  if (isAddress(input.passkey)) return { address: input.passkey, kind: "passkey", canSign: false };
  // A slow or locked wallet never sends its owner back to the welcome (13 Dec): their desk stays, view only.
  if (isAddress(input.remembered)) return { address: input.remembered, kind: "wallet", canSign: false };
  if (isAddress(input.watched)) return { address: input.watched, kind: "watch", canSign: false };
  return NOBODY;
}

/* ------------------------------------------------------------ the hint cookie */

export const IDENTITY_COOKIE = "mandate_id";
const PREFIX: Record<Exclude<IdentityKind, "none">, string> = { wallet: "w", passkey: "p", watch: "v" };
const KIND: Record<string, Exclude<IdentityKind, "none">> = { w: "wallet", p: "passkey", v: "watch" };

/** "w:0x…", "p:0x…" or "v:0x…"; null for nobody. */
export function identityCookieValue(id: Identity): string | null {
  if (!id.address || id.kind === "none") return null;
  return `${PREFIX[id.kind]}:${id.address.toLowerCase()}`;
}

/**
 * The server's reading of the hint. It can never sign: whatever the cookie
 * says, a server-rendered page treats the person as view-only until their
 * wallet answers in the browser.
 */
export function parseIdentityCookie(raw: string | null | undefined): Identity {
  if (!raw) return NOBODY;
  const m = /^([wpv]):(0x[0-9a-fA-F]{40})$/.exec(raw.trim());
  if (!m) return NOBODY;
  return { address: m[2] as `0x${string}`, kind: KIND[m[1]!]!, canSign: false };
}

/** A short address for chips and titles: 0x1234…abcd. */
export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
