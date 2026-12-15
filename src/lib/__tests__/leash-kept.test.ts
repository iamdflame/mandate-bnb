import { describe, expect, it } from "vitest";
import { credOf, LIST, readKept, STORE, wordsFor, writeKept } from "../leash/kept";

const A = "0xbcB763a2eA0D7a6E4d4D93aFc292945c55B6b9dB";
const B = "0xD85f3de25f9B88DFCC32e03Ac03cF475D0D41e3f";
const OWNER = "0x335c3AB0408B1b4012E9254B688Ae2D0bfA44d15";
const CRED = { kind: "webauthn", id: "m1-bMPuAqpW", publicKey: "0x1234abcd", rpId: "mandatemarkets.com" } as const;

const memory = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};

describe("the passkey wallets a browser keeps (15 Dec)", () => {
  it("keeps a webauthn credential and nothing that is not one", () => {
    expect(credOf(CRED)).toEqual(CRED);
    expect(credOf({ kind: "headless", privateKey: "0x01", publicKey: "0x02" })).toBeUndefined();
    expect(credOf({ kind: "webauthn", id: "", publicKey: "0x12" })).toBeUndefined();
    expect(credOf({ kind: "webauthn", id: "x", publicKey: "not hex" })).toBeUndefined();
    expect(credOf(null)).toBeUndefined();
  });

  it("reads back what it wrote, with each wallet's owner and credential", () => {
    const s = memory();
    writeKept([{ address: A, owner: OWNER, credential: CRED }, { address: B, owner: null }], A, s);
    expect(readKept(s)).toEqual({ list: [{ address: A, owner: OWNER, credential: CRED }, { address: B, owner: null }], current: A });
    writeKept([], null, s);
    expect(s.m.has(STORE)).toBe(false);
  });

  it("keeps a wallet remembered before the list existed, and drops what is malformed", () => {
    const s = memory({ [STORE]: A, [LIST]: JSON.stringify([{ address: "nope" }, { address: B, owner: 7, credential: { kind: "webauthn" } }]) });
    expect(readKept(s)).toEqual({ list: [{ address: B, owner: null }, { address: A, owner: null }], current: A });
    expect(readKept(memory({ [LIST]: "{broken" }))).toEqual({ list: [], current: null });
  });
});

describe("what a failed passkey action says", () => {
  it("names the wallet a wrong passkey opened, in plain words", () => {
    expect(wordsFor("withdraw", new Error(`WRONG_WALLET:${B}`))).toBe("That passkey opens 0xD85f…1e3f, not this wallet. Choose this wallet's passkey when asked.");
    const sdk = new Error(`Picked passkey resolves to wallet ${B.toLowerCase()}, but that wallet has no keys registered in KeyStore yet. Either: (a) you picked the wrong passkey`);
    expect(wordsFor("withdraw", sdk)).toBe("That passkey belongs to 0xd85f…1e3f, a wallet that was made but never used, and it cannot be opened that way. Choose another passkey when asked.");
    expect(wordsFor("unlock", sdk)).toMatch(/, or make a new wallet\.$/);
  });

  it("says a closed prompt or a cancel by what was being done, and that nothing moved", () => {
    const closed = Object.assign(new Error("The operation either timed out or was not allowed."), { name: "NotAllowedError" });
    expect(wordsFor("create", closed)).toMatch(/^No passkey was made, so there is no wallet yet/);
    expect(wordsFor("unlock", closed)).toMatch(/^No passkey was used, so no wallet was opened/);
    expect(wordsFor("revoke:yield-1:0xabc", closed)).toMatch(/^No passkey answered, so nothing was signed\. If you closed the prompt, try again\. If this device does not hold this wallet's passkey/);
    expect(wordsFor("top", new Error("User rejected the request. (4001)"))).toBe("You cancelled in your wallet. Nothing was sent.");
    expect(wordsFor("grant", new Error("PASSKEY_TIMEOUT"))).toMatch(/^Your passkey did not answer/);
  });

  it("says what the relay's bare refusal usually means", () => {
    expect(wordsFor("withdraw", new Error("An error occurred while executing calls."))).toBe("The relay refused it, so nothing moved. The usual cause is too little BNB in the wallet for its fees.");
  });

  it("keeps any other failure to its first line", () => {
    expect(wordsFor("grant", new Error("Not granted: the key registry charges 0.0012 BNB\nstack"))).toBe("Not granted: the key registry charges 0.0012 BNB");
  });
});
