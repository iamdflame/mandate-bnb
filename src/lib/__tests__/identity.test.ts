import { describe, expect, it } from "vitest";
import { identityCookieValue, parseIdentityCookie, resolveIdentity, NOBODY } from "../identity/resolve";

const A = "0x54c06cC2623aAA2Dcc38B17fA07aD2e99b363C90";
const B = "0x003911a1dd39d21de18a4a54a8af8692cb62a301";
const C = "0xbFAA69233741924eD5b9d5DAA9B4Bf7B84567F0A";

describe("who is using the app (13 Dec)", () => {
  it("puts a connected wallet first, and it can sign", () => {
    expect(resolveIdentity({ connected: A, passkey: B, watched: C })).toEqual({ address: A, kind: "wallet", canSign: true });
  });

  it("names an unlocked passkey wallet as one, still able to sign", () => {
    expect(resolveIdentity({ connected: B, passkey: B.toUpperCase().replace("0X", "0x") })).toMatchObject({ kind: "passkey", canSign: true });
  });

  it("falls back to the locked passkey wallet, then a watched address, view only", () => {
    expect(resolveIdentity({ passkey: B, watched: C })).toEqual({ address: B, kind: "passkey", canSign: false });
    expect(resolveIdentity({ watched: C })).toEqual({ address: C, kind: "watch", canSign: false });
  });

  it("is nobody without an address, and ignores anything that is not one", () => {
    expect(resolveIdentity({})).toEqual(NOBODY);
    expect(resolveIdentity({ connected: "0x123", watched: "vitalik.eth" })).toEqual(NOBODY);
  });
});

describe("the hint cookie", () => {
  it("round-trips, and a server reading of it can never sign", () => {
    const v = identityCookieValue({ address: A, kind: "wallet", canSign: true });
    expect(v).toBe(`w:${A.toLowerCase()}`);
    expect(parseIdentityCookie(v)).toEqual({ address: A.toLowerCase(), kind: "wallet", canSign: false });
    expect(parseIdentityCookie(`v:${C.toLowerCase()}`).kind).toBe("watch");
  });

  it("reads nobody from nothing or from anything malformed", () => {
    expect(parseIdentityCookie(null)).toEqual(NOBODY);
    expect(parseIdentityCookie("x:0x00")).toEqual(NOBODY);
    expect(parseIdentityCookie(`w:${A}; other=1`)).toEqual(NOBODY);
    expect(identityCookieValue(NOBODY)).toBeNull();
  });
});
