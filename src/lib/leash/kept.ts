/**
 * The passkey wallets a browser has made or opened for a leash, and the words
 * for an action on one that fails. A browser module: no server imports.
 *
 * Each wallet is kept with the wallet that owns it (the one connected when it
 * was made or opened) and its passkey credential: the credential id and public
 * key, no secret. The SDK means a credential to be kept like this and turned
 * back into a signer, so each signature asks for that wallet's own passkey.
 * Without it the browser offers every passkey for the site, all once named
 * "MANDATE" (15 Dec: the wrong one was picked and a withdrawal failed in the
 * SDK's words).
 */

import type { Address, Hex } from "viem";

/** The passkey wallet this browser last used, shown when the page opens. */
export const STORE = "mandate:leash-wallet";
/** Every passkey wallet made or opened here. */
export const LIST = "mandate:leash-wallets";

export type Cred = { kind: "webauthn"; id: string; publicKey: Hex; rpId?: string };
export type Kept = { address: Address; owner: string | null; credential?: Cred };

export const isAddr = (a: unknown): a is Address => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);
export const same = (a?: string | null, b?: string | null) => Boolean(a && b && a.toLowerCase() === b.toLowerCase());
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** A webauthn credential as the SDK's passkey signer carries it, or undefined for anything else (a headless key is never kept). */
export function credOf(c: unknown): Cred | undefined {
  const x = c as Partial<Cred> | null | undefined;
  if (!x || x.kind !== "webauthn" || typeof x.id !== "string" || !x.id || typeof x.publicKey !== "string" || !/^0x[0-9a-fA-F]+$/.test(x.publicKey)) return undefined;
  return { kind: "webauthn", id: x.id, publicKey: x.publicKey, ...(typeof x.rpId === "string" ? { rpId: x.rpId } : {}) };
}

/** The kept list and the current wallet, from storage; anything malformed is dropped, and a store that throws reads as empty. */
export function readKept(store: Pick<Storage, "getItem"> = localStorage): { list: Kept[]; current: Address | null } {
  try {
    const raw = JSON.parse(store.getItem(LIST) ?? "[]") as unknown;
    const list: Kept[] = Array.isArray(raw)
      ? raw
          .filter((k): k is Kept => isAddr((k as Kept)?.address))
          .map((k) => {
            const credential = credOf(k.credential);
            return { address: k.address, owner: isAddr(k.owner) ? k.owner : null, ...(credential ? { credential } : {}) };
          })
      : [];
    const current = store.getItem(STORE);
    // A wallet remembered before the list existed is kept, owner unknown.
    if (isAddr(current) && !list.some((k) => same(k.address, current))) list.push({ address: current, owner: null });
    return { list, current: isAddr(current) ? current : null };
  } catch {
    return { list: [], current: null };
  }
}

export function writeKept(list: Kept[], current: Address | null, store: Pick<Storage, "setItem" | "removeItem"> = localStorage) {
  try {
    store.setItem(LIST, JSON.stringify(list));
    if (current) store.setItem(STORE, current);
    else store.removeItem(STORE);
  } catch {
    /* private window: nothing remembered; the passkey still finds it */
  }
}

/**
 * What to say when an action on a passkey wallet fails, in plain words, by
 * what was being done (14 Dec: on a phone Unlock "did nothing" three times, and
 * the one error box ran off the screen in the SDK's words). Labels: create,
 * unlock, bnb, top, usdt, grant, withdraw, revoke:<id>.
 */
export function wordsFor(label: string, e: unknown): string {
  const m = (e as Error)?.message ?? String(e);
  const wrong = /WRONG_WALLET:(0x[0-9a-fA-F]{40})/.exec(m);
  if (wrong) return `That passkey opens ${short(wrong[1])}, not this wallet. Choose this wallet's passkey when asked.`;
  const unused = /Picked passkey resolves to wallet (0x[0-9a-fA-F]{40})/i.exec(m);
  if (unused) return `That passkey belongs to ${short(unused[1])}, a wallet that was made but never used, and it cannot be opened that way. Choose another passkey when asked${label === "unlock" ? ", or make a new wallet" : ""}.`;
  if (/PASSKEY_TIMEOUT/.test(m)) return "Your passkey did not answer. If this wallet's passkey is on another device, open this page there, or choose your phone in the passkey prompt.";
  const closed = /NotAllowedError|not allowed|cancel|abort/i.test(m);
  if (closed && label === "create") return "No passkey was made, so there is no wallet yet. Try again, and choose where to keep the passkey when asked.";
  if (closed && label === "unlock") return "No passkey was used, so no wallet was opened. If you made yours on another device, its passkey is there: open this page on that device, or choose your phone in the passkey prompt.";
  // The browser says the same NotAllowedError for a closed prompt and for a device with no passkey for this wallet (R2: a phone without one was told it "closed" it).
  if (closed && (label === "grant" || label === "withdraw" || label.startsWith("revoke"))) return "No passkey answered, so nothing was signed. If you closed the prompt, try again. If this device does not hold this wallet's passkey, open this page on the device where you made it, or choose that device in the passkey prompt.";
  // The relay's refusal names nothing; its usual cause is a wallet short of BNB for its fees.
  if (/An error occurred while executing calls/i.test(m)) return "The relay refused it, so nothing moved. The usual cause is too little BNB in the wallet for its fees.";
  if ((label === "bnb" || label === "top" || label === "usdt") && /reject|denied|4001/i.test(m)) return "You cancelled in your wallet. Nothing was sent.";
  return m.split("\n")[0].slice(0, 220);
}
