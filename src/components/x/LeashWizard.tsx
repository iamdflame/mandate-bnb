"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createWalletClient, custom, encodeFunctionData, formatEther, formatUnits, parseAbi, parseEther, parseUnits, type Address, type Hex } from "viem";
import { AlertTriangle, Check, Copy, Fingerprint, Loader2, ShieldOff } from "lucide-react";
import Agent from "@/components/characters/Agent";
import { anchors } from "@/components/characters/engine";
import { marketChain, marketClient } from "@/lib/chain/market";
import { useWallet } from "@/lib/chain/wallet";
import { bnbNeed, bnbUp, limitProblem } from "@/lib/view/leash";
import { WITHDRAW_KEEPS_BNB } from "@/lib/leash/relay-fee";
import { whenUtc } from "@/lib/view/format";
import { credOf, readKept, same, short, wordsFor, writeKept, type Cred, type Kept } from "@/lib/leash/kept";
import OpenInWallet from "./OpenInWallet";
import NeedHelp from "./NeedHelp";
import { activeProvider } from "@/lib/chain/provider";

// The same addresses the server's leash policy names; a test holds them equal.
export const USDT: Address = "0x55d398326f99059fF775485246999027B3197955";
export const VUSDT: Address = "0xfD5840Cd36d94D7229439859C0112a4185BC0255";
const ERC20 = parseAbi(["function approve(address,uint256) returns (bool)", "function transfer(address,uint256) returns (bool)", "function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)"]);
const VTOKEN = parseAbi(["function balanceOf(address) view returns (uint256)", "function redeem(uint256) returns (uint256)", "function borrowBalanceStored(address) view returns (uint256)"]);
/*
  The Altana KeyStore on BNB Chain and the controller that charges its fee,
  as the SDK's BNB network names them; read here so the wizard knows the fee
  and whether this wallet's passkey is recorded yet, before the SDK loads.
*/
const KEYSTORE: Address = "0x6572427ED530BadcF7375Cf9A4709D8d2b0E7E0a";
const KEYSTORE_CONTROLLER: Address = "0x0834Ee2C9BdC3E3efF0a2dC34393D4B0e546A555";
/** A balance or fee as read, to two significant figures: 0.00084, 0.0011. */
const bnbAbout = (wei: bigint) => Number(Number(formatEther(wei)).toPrecision(2)).toString();
const KEYS = parseAbi(["function getKeys(address) view returns (bytes32[])", "function getRegistrationFeeInWei() view returns (uint256)"]);
/** How long a passkey prompt may stay unanswered before the page says so. */
const PASSKEY_WAIT_MS = 90_000;

type Slug = "yield-1" | "guard-1";
/** Our two agents that can go on a buyer's wallet, as drawn: their job family and their token id. */
const HOUSE: Record<Slug, { job: "yield-optimisation" | "health-factor"; seed: string }> = {
  "yield-1": { job: "yield-optimisation", seed: "344122" },
  "guard-1": { job: "health-factor", seed: "344123" },
};
const AGENTS: Record<Slug, { name: string; line: string }> = {
  "yield-1": { name: "Yield-1", line: "Puts idle USDT in this wallet to work on Venus when Venus pays a rate. What it supplies stays credited to this wallet." },
  "guard-1": { name: "Guard-1", line: "Repays this wallet's own Venus USDT debt when its health factor falls near liquidation." },
};

interface Terms {
  sessionSigner: { address: Address; publicKey: Hex };
  permissions: { calls: { to: Address; signature: string }[]; spend: { limit: string; period: string; token?: Address }[] };
  expiry: number;
  may: string[];
}
interface Run {
  at: string;
  outcome: string;
  reason: string;
  txs: { step: string; tx: string }[];
}
interface Leash {
  id: string;
  slug: Slug;
  dailyUsdt: string;
  expiry: number;
  revokedAt: string | null;
  publicKey: Hex;
  runs: Run[];
  grantedAt?: string;
  grantTx?: string | null;
  revokeTx?: string | null;
  /** The USDT the wallet had approved when the grant was recorded, from the chain; null on older records. */
  budgetUsdt?: string | null;
}

type Sdk = {
  createClient: (o: { chains: unknown[] }) => SdkClient;
  BNB: unknown;
};
type SdkClient = {
  createPasskeyWallet(o: { name: string }): Promise<{ address: Address; signer: unknown }>;
  recoverFromPasskey(o?: Record<string, unknown>): Promise<{ address: Address; signer: unknown }>;
  execute(o: Record<string, unknown>): Promise<{ transactionHash?: Hex; status: string }>;
  grantSession(o: Record<string, unknown>): Promise<{ publicKey: Hex; transactionHash?: Hex }>;
  revokeSession(o: Record<string, unknown>): Promise<{ transactionHash?: Hex; status: string }>;
};

let clientPromise: Promise<SdkClient> | null = null;
/** The SDK is loaded only when someone starts a leash, so no other page carries its weight. */
const sdkClient = () =>
  (clientPromise ??= import("@altananetwork/sdk").then((m) => {
    const sdk = m as unknown as Sdk;
    return sdk.createClient({ chains: [sdk.BNB] });
  }));

const tx = (h?: string | null) =>
  h ? (
    <a className="k-link k-mono ac-tx" href={`https://bscscan.com/tx/${h}`} target="_blank" rel="noreferrer">
      {h.slice(0, 8)}…
    </a>
  ) : null;

/**
 * A leash on your own wallet, in the order it happens: a passkey wallet the
 * agent can act on and you alone own, the funds you choose to put in it, the
 * limits, and the one signature that grants them. Then what the agent does,
 * and the button that ends it.
 */
export default function LeashWizard({
  initial = "yield-1",
  policy,
}: {
  initial?: Slug;
  /** The words of each agent's call list and its daily relay allowance, from the server's leash policy, for the label. */
  policy?: Record<Slug, { touch: string[]; relay: string }>;
}) {
  const { address: owner, available, connect, connectError, ready, switchChain } = useWallet();
  const [slug, setSlug] = useState<Slug>(initial);
  const [copied, setCopied] = useState(false);
  const [pk, setPk] = useState<{ address: Address; signer: unknown } | null>(null);
  const [known, setKnown] = useState<Address | null>(null);
  const [bal, setBal] = useState<{ bnb: bigint; usdt: bigint; vusdt: bigint; allowance: bigint; passkeyRecorded: boolean } | null>(null);
  /** The KeyStore's fee for recording one key; null until read, and then the need asks for more, never less. */
  const [fee, setFee] = useState<bigint | null>(null);
  const [budget, setBudget] = useState("1");
  const [daily, setDaily] = useState("0.5");
  const [days, setDays] = useState("7");
  const [busy, setBusy] = useState<string | null>(null);
  /** The last action that failed, and what to say about it, shown beside that action (14 Dec: one box at the foot of the page, off a phone's screen). */
  const [failed, setFailed] = useState<{ at: string; words: string } | null>(null);
  /** The send whose transaction is on its way: its hash is shown while the chain confirms it. */
  const [onChain, setOnChain] = useState<string | null>(null);
  /** A step that sets this wallet aside, waiting for a second press: making a new one, or forgetting it here. */
  const [confirm, setConfirm] = useState<"new" | "forget" | null>(null);
  const [feeRead, setFeeRead] = useState(false);
  const [kept, setKept] = useState<Kept[]>([]);
  const [leashes, setLeashes] = useState<Leash[]>([]);
  const [done, setDone] = useState<Record<string, string | null>>({});
  /*
    Whether this browser can make a passkey at all. Several wallet apps' own
    browsers cannot, and there the button would wait on a prompt that never
    comes. "platform" is whether this device has its own fingerprint or face
    unlock; without one a passkey can still live on a phone or a security key.
  */
  const [passkeys, setPasskeys] = useState<"unknown" | "none" | "roaming" | "platform">("unknown");
  useEffect(() => {
    const P = (window as unknown as { PublicKeyCredential?: { isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean> } }).PublicKeyCredential;
    if (!P || !navigator.credentials) return setPasskeys("none");
    (P.isUserVerifyingPlatformAuthenticatorAvailable?.() ?? Promise.resolve(false)).then(
      (yes) => setPasskeys(yes ? "platform" : "roaming"),
      () => setPasskeys("roaming"),
    );
  }, []);

  useEffect(() => {
    const k = readKept();
    setKept(k.list);
    setKnown(k.current);
  }, []);
  /*
    A passkey wallet made here belongs to the wallet that was connected when it
    was made or funded. Once that wallet disconnects, or another connects, it
    is not shown (14 Dec: all nine reviewers still saw it after Disconnect, with
    a withdraw "to my connected wallet" and none connected). One made with no
    wallet connected belongs to whoever holds its passkey, and stays.
  */
  const mine = (k: Kept) => !k.owner || same(k.owner, owner);
  const knownEntry = known ? (kept.find((k) => same(k.address, known)) ?? { address: known, owner: null }) : null;
  const hiddenFor = knownEntry && !mine(knownEntry) ? knownEntry.owner : null;
  const wallet = pk?.address ?? (knownEntry && !hiddenFor ? knownEntry.address : null);
  const others = kept.filter((k) => mine(k) && !same(k.address, wallet));
  useEffect(() => {
    if (pk && hiddenFor) setPk(null);
  }, [pk, hiddenFor]);

  /*
    What was read belongs to the wallet it was read for: when the wallet changes
    or is hidden, it goes, and a read that lands after the change is dropped
    (15 Dec: after Disconnect the old wallet's balance, leash and withdraw stayed).
  */
  const shown = useRef<Address | null>(null);
  shown.current = wallet;
  const walletKey = wallet?.toLowerCase() ?? null;
  useEffect(() => {
    setBal(null);
    setLeashes([]);
    setFeeRead(false);
    setDone({});
  }, [walletKey]);
  const read = useCallback(async () => {
    if (!wallet) return;
    const [bnb, usdt, vusdt, allowance, recorded, f, l] = await Promise.all([
      marketClient.getBalance({ address: wallet }),
      marketClient.readContract({ address: USDT, abi: ERC20, functionName: "balanceOf", args: [wallet] }) as Promise<bigint>,
      marketClient.readContract({ address: VUSDT, abi: VTOKEN, functionName: "balanceOf", args: [wallet] }) as Promise<bigint>,
      marketClient.readContract({ address: USDT, abi: ERC20, functionName: "allowance", args: [wallet, VUSDT] }) as Promise<bigint>,
      // A failed read is not "recorded": the need then counts both keys.
      (marketClient.readContract({ address: KEYSTORE, abi: KEYS, functionName: "getKeys", args: [wallet] }) as Promise<readonly Hex[]>).then((k) => k.length > 0).catch(() => false),
      (marketClient.readContract({ address: KEYSTORE_CONTROLLER, abi: KEYS, functionName: "getRegistrationFeeInWei" }) as Promise<bigint>).catch(() => null),
      fetch(`/api/leash?address=${wallet}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null),
    ]);
    if (!same(shown.current, wallet)) return;
    setBal({ bnb, usdt, vusdt, allowance, passkeyRecorded: recorded });
    if (f !== null) setFee(f);
    setFeeRead(true);
    setLeashes((l?.data?.leashes ?? []) as Leash[]);
  }, [wallet]);
  useEffect(() => {
    void read();
    const t = setInterval(() => void read(), 12_000);
    return () => clearInterval(t);
  }, [read]);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setFailed(null);
    setOnChain(null);
    try {
      await fn();
      await read();
    } catch (e) {
      setFailed({ at: label, words: wordsFor(label, e) });
    } finally {
      setBusy(null);
      setOnChain(null);
    }
  };
  /** The failure of one of these actions, said where it happened. */
  const errAt = (...at: string[]) =>
    failed && at.some((a) => failed.at === a) ? (
      <p className="k-note k-note--err ac-fail" role="alert">
        <AlertTriangle size={16} aria-hidden="true" />
        <span>{failed.words}</span>
      </p>
    ) : null;

  // The wallet's address, for funding it from anywhere: no extension needed.
  const copyAddress = async () => {
    if (!wallet) return;
    try {
      await navigator.clipboard.writeText(wallet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* Clipboard refused: the address is selectable text beside the button. */
    }
  };

  /*
    Every passkey wallet made or opened here is kept, with the wallet that owns
    it: making a new one never sets a funded one aside unseen (14 Dec: a
    reviewer's funded wallet left the page after "Make a new one instead").
  */
  // Opening it with its passkey proves it is yours: it then belongs to the wallet connected now, or to no wallet, and is not hidden again.
  const keepWallet = (a: Address, opened = false, signer?: unknown) => {
    const prev = kept.find((k) => same(k.address, a));
    const credential = credOf((signer as { credential?: unknown } | undefined)?.credential) ?? prev?.credential;
    const entry: Kept = { address: a, owner: opened ? (owner ?? null) : (prev?.owner ?? owner ?? null), ...(credential ? { credential } : {}) };
    const list = [...kept.filter((k) => !same(k.address, a)), entry];
    setKept(list);
    setKnown(a);
    writeKept(list, a);
  };
  const switchTo = (a: Address) => {
    setPk(null);
    setConfirm(null);
    setKnown(a);
    writeKept(kept, a);
  };
  const forget = (a: Address) => {
    const list = kept.filter((k) => !same(k.address, a));
    const next = list.filter(mine).at(-1)?.address ?? null;
    if (pk && same(pk.address, a)) setPk(null);
    setConfirm(null);
    setKept(list);
    setKnown(next);
    writeKept(list, next);
  };
  /** A passkey prompt that is never answered is said out loud, not waited on for ever. */
  const answered = <T,>(p: Promise<T>) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([p, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("PASSKEY_TIMEOUT")), PASSKEY_WAIT_MS)))]).finally(() => clearTimeout(timer));
  };
  /** Opens a passkey wallet; when one is expected, it must be that one. */
  const recover = async (expect: Address | null) => {
    const w = await answered((await sdkClient()).recoverFromPasskey());
    if (expect && !same(w.address, expect)) throw new Error(`WRONG_WALLET:${w.address}`);
    setPk(w);
    setConfirm(null);
    keepWallet(w.address, true, w.signer);
    return w;
  };
  const create = () =>
    run("create", async () => {
      // Named with when it was made, so a browser that keeps several tells them apart in its passkey list.
      const w = await answered((await sdkClient()).createPasskeyWallet({ name: `Mandate wallet, ${whenUtc(new Date().toISOString())}` }));
      setPk(w);
      setConfirm(null);
      keepWallet(w.address, false, w.signer);
    });
  const unlock = () =>
    run("unlock", async () => {
      await recover(null);
    });
  /** This wallet, ready to sign: as it is when already open, from its kept credential (each signature then asks for its own passkey), else opened with its passkey now. */
  const walletCred = wallet ? kept.find((k) => same(k.address, wallet))?.credential : undefined;
  const unlocked = async (): Promise<{ address: Address; signer: unknown }> => {
    if (pk) return pk;
    if (!wallet) throw new Error("Make or open a passkey wallet first.");
    if (walletCred) {
      const m = (await import("@altananetwork/sdk")) as unknown as { signerFromPasskey: (c: Cred) => unknown };
      return { address: wallet, signer: m.signerFromPasskey(walletCred) };
    }
    return recover(wallet);
  };
  // Whether a press needs a prompt to open the wallet before the one that signs.
  const opens = Boolean(pk || walletCred);

  const eoa = () => createWalletClient({ account: owner as Address, chain: marketChain, transport: custom(activeProvider() as never) });
  /*
    Every transaction this page asks for goes on the person's record (the desk's
    activity): a grant and a revoke already do; a send that funds the wallet and
    a withdrawal from it are kept here, as the chain shows them. A record that
    fails to keep does not undo the transaction, so it never stops the step.
  */
  const keepMove = (tx: string, to: Address, kind: "fund" | "withdraw", native?: { to: Address; wei: bigint }) =>
    fetch("/api/leash/moves", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tx, wallet: to, kind, ...(native ? { native: { to: native.to, wei: native.wei.toString() } } : {}) }) }).then(
      () => undefined,
      () => undefined,
    );
  // A send shows its transaction the moment the wallet hands it back, and says it is confirming, not just "Sending…" (14 Dec: 35 to 40 s with no hint).
  const fundBnb = (wei: bigint, at: "bnb" | "top" = "bnb") =>
    run(at, async () => {
      const h = await eoa().sendTransaction({ to: wallet!, value: wei } as never);
      setDone((d) => ({ ...d, [at]: h }));
      setOnChain(at);
      await marketClient.waitForTransactionReceipt({ hash: h });
      keepWallet(wallet!);
      await keepMove(h, wallet!, "fund");
    });
  const fundUsdt = () =>
    run("usdt", async () => {
      const h = await eoa().writeContract({ address: USDT, abi: ERC20, functionName: "transfer", args: [wallet!, parseUnits(budget, 18)] } as never);
      setDone((d) => ({ ...d, usdt: h }));
      setOnChain("usdt");
      await marketClient.waitForTransactionReceipt({ hash: h });
      keepWallet(wallet!);
      await keepMove(h, wallet!, "fund");
    });

  // One press: a locked wallet is opened with its passkey first, then the grant is signed.
  const grant = () =>
    run("grant", async () => {
      const pk = (await unlocked()) as { address: Address; signer: unknown };
      const client = await sdkClient();
      const t = (await fetch(`/api/leash/terms?wallet=${pk.address}&slug=${slug}&daily=${daily}&days=${days}`).then((r) => r.json())) as { data?: Terms; error?: string };
      if (!t.data) throw new Error(t.error ?? "The terms could not be read.");
      // The owner approves Venus for exactly the budget; the session itself can approve nothing. Already approved (a grant tried before), it is not paid for twice.
      if (approveNeeded) {
        const approved = await client.execute({ wallet: pk, signer: pk.signer, calls: [{ to: USDT, data: encodeFunctionData({ abi: ERC20, functionName: "approve", args: [VUSDT, parseUnits(budget, 18)] }) }] });
        setDone((d) => ({ ...d, approve: approved.transactionHash ?? null }));
      }
      // The session names our agent's key; its private half never reaches this browser.
      const sessionSigner = { type: "privateKey", ...t.data.sessionSigner, signDigest: async () => { throw new Error("held by the agent, not here"); } };
      const permissions = { calls: t.data.permissions.calls, spend: t.data.permissions.spend.map((s) => ({ ...s, limit: BigInt(s.limit) })) };
      /*
        The relay's refusal names nothing ("An error occurred while executing
        calls."). Its usual cause is a wallet that cannot pay the registry's
        fee for the agent's key, so that is checked, and said, before it is
        passed on as it came.
      */
      const g = await client.grantSession({ wallet: pk, signer: pk.signer, permissions, expiry: t.data.expiry, sessionSigner, register: true }).catch(async (e: unknown) => {
        const [left, f] = await Promise.all([marketClient.getBalance({ address: pk.address }), marketClient.readContract({ address: KEYSTORE_CONTROLLER, abi: KEYS, functionName: "getRegistrationFeeInWei" }) as Promise<bigint>]).catch(() => [null, null] as const);
        if (left !== null && f !== null) {
          const n = bnbNeed({ fee: f, passkeyRecorded: true, approveNeeded: false, agentDay });
          if (left < n.grant) throw new Error(`Not granted: the key registry charges ${bnbAbout(f)} BNB to record the agent's key and this wallet holds ${bnbAbout(left)}. Add ${bnbUp(n.ask - left)} BNB and grant again.`);
        }
        throw e;
      });
      setDone((d) => ({ ...d, grant: g.transactionHash ?? null }));
      const rec = await fetch("/api/leash", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: pk.address, slug, daily: Number(daily), owner, grantTx: g.transactionHash ?? null }) }).then((r) => r.json());
      if (rec.error) throw new Error(rec.error);
    });

  // One press to stop it (14 Dec: Unlock, then Revoke, after every reload): a locked wallet is opened first.
  const revoke = (l: Leash) =>
    run(`revoke:${l.id}`, async () => {
      const pk = await unlocked();
      const r = await (await sdkClient()).revokeSession({ wallet: pk, signer: pk.signer, session: l.publicKey });
      await fetch("/api/leash/revoke", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: pk.address, slug: l.slug, tx: r.transactionHash }) });
      setDone((d) => ({ ...d, [`revoke:${l.id}`]: r.transactionHash ?? null }));
    });

  const withdraw = () =>
    run("withdraw", async () => {
      if (!owner) throw new Error("Connect the wallet to send it to first.");
      const pk = await unlocked();
      const client = await sdkClient();
      /*
        A wallet's first transaction records its passkey in the key registry,
        for a fee paid from its BNB. A withdrawal from a wallet never used keeps
        that fee back, or the relay refuses the whole thing (15 Dec: "An error
        occurred while executing calls." with 0.0031 BNB and the fee unpaid).
      */
      const [recorded, regFee] = await Promise.all([
        (marketClient.readContract({ address: KEYSTORE, abi: KEYS, functionName: "getKeys", args: [pk.address] }) as Promise<readonly Hex[]>).then((k) => k.length > 0).catch(() => false),
        (marketClient.readContract({ address: KEYSTORE_CONTROLLER, abi: KEYS, functionName: "getRegistrationFeeInWei" }) as Promise<bigint>).catch(() => null),
      ]);
      if (!recorded && regFee === null) throw new Error("The key registry's fee could not be read, so nothing was sent. Try again in a moment.");
      const keep = WITHDRAW_KEEPS_BNB + (recorded ? 0n : regFee!);
      const before = await marketClient.getBalance({ address: pk.address });
      if (before < keep)
        throw new Error(
          recorded
            ? `The relay is paid from this wallet's BNB: it needs about ${bnbAbout(keep)} BNB and the wallet holds ${bnbAbout(before)}. Add ${bnbUp(keep - before)} BNB, then withdraw.`
            : `This wallet's first transaction records your passkey in the key registry, which charges ${bnbAbout(regFee ?? 0n)} BNB, and the wallet holds ${bnbAbout(before)}. Add ${bnbUp(keep - before)} BNB, then withdraw.`,
        );
      const v = (await marketClient.readContract({ address: VUSDT, abi: VTOKEN, functionName: "balanceOf", args: [pk.address] })) as bigint;
      if (v > 0n) await client.execute({ wallet: pk, signer: pk.signer, calls: [{ to: VUSDT, data: encodeFunctionData({ abi: VTOKEN, functionName: "redeem", args: [v] }) }] });
      const u = (await marketClient.readContract({ address: USDT, abi: ERC20, functionName: "balanceOf", args: [pk.address] })) as bigint;
      const bnb = await marketClient.getBalance({ address: pk.address });
      // After a redeem the passkey is recorded, so only the relay's share stays.
      const stays = v > 0n ? WITHDRAW_KEEPS_BNB : keep;
      const back = bnb > stays ? bnb - stays : 0n;
      const calls = [
        ...(u > 0n ? [{ to: USDT, data: encodeFunctionData({ abi: ERC20, functionName: "transfer", args: [owner, u] }) }] : []),
        ...(back > 0n ? [{ to: owner, value: back }] : []),
      ];
      if (calls.length) {
        const r = await client.execute({ wallet: pk, signer: pk.signer, calls });
        setDone((d) => ({ ...d, withdraw: r.transactionHash ?? null }));
        if (r.transactionHash) await keepMove(r.transactionHash, pk.address, "withdraw", back > 0n ? { to: owner, wei: back } : undefined);
      }
    });

  const live = leashes.filter((l) => !l.revokedAt && l.expiry * 1000 > Date.now());
  const held = live.find((l) => l.slug === slug) ?? null;
  /*
    What stops the grant, in two kinds: a limit typed wrong, said beside its
    field at body size (13 Dec: one grey 13 px line for all three), and what
    the wallet still needs, said beside the grant. The grant waits on both,
    exactly as it did on the one sentence before.
  */
  const limit = useMemo(() => limitProblem(budget, daily, days), [budget, daily, days]);

  /*
    The BNB the grant needs, from the chain: the registry's fee for each key
    still to record (the passkey on a new wallet's first action, then the
    agent's key), the relay for each transaction, and a day of the agent's own
    relay fees. A flat 0.002 was short by one fee (14 Dec).
  */
  const agentDay = parseEther(policy?.[slug]?.relay ?? "0.0005");
  const approveNeeded = !bal || limit !== null || bal.allowance < parseUnits(budget, 18);
  // The whole term's relay up front: funded for one day, a 7-day leash asked for more the moment it was granted (R2).
  const termDays = limit === null ? Number(days) : 1;
  const need = bnbNeed({ fee, passkeyRecorded: bal?.passkeyRecorded ?? false, approveNeeded, agentDay, days: termDays });
  const toSend = bal && bal.bnb < need.ask ? need.ask - bal.bnb : need.ask;
  const ready2 = (() => {
    if (limit) return limit.words;
    // No figure until the wallet and the fee are read: a provisional one moved as the reads landed (14 Dec).
    if (!bal || !feeRead) return "Reading what the wallet holds…";
    if (bal.bnb < need.grant) {
      const keys = need.keys === 2 ? "twice, for your passkey and for the agent's key" : "for the agent's key";
      return `Add about ${bnbUp(toSend)} BNB first: the key registry charges ${fee !== null ? `${bnbAbout(fee)} BNB` : "a fee"} ${keys}, and the relay is paid from it too.`;
    }
    // A first grant waits for the USDT it is to put to work; new limits on a leash in force do not (what it supplied is already at work).
    if (!held && bal.usdt < parseUnits(budget, 18)) return `Add ${budget} USDT to the wallet first.`;
    return null;
  })();

  /*
    The BNB to send is shown once the wallet and the registry's fee are read,
    never as a figure that moves while the page reads (14 Dec: 0.0037, 0.0031,
    0.0019, 0.0012), and not at all once the wallet holds enough.
  */
  const measured = bal !== null && feeRead;
  const bnbCovered = measured && bal!.bnb >= need.grant;
  const funded = bal !== null && (bal.bnb > WITHDRAW_KEEPS_BNB || bal.usdt > 0n || bal.vusdt > 0n);
  const holdingWords = bal ? [bal.bnb > 0n ? `${Number(formatEther(bal.bnb)).toFixed(4)} BNB` : null, bal.usdt > 0n ? `${Number(formatUnits(bal.usdt, 18)).toFixed(2)} USDT` : null, bal.vusdt > 0n ? "a Venus supply" : null].filter(Boolean).join(", ") : "";

  const latest = leashes.find((l) => l.slug === slug) ?? null;
  // After a grant: how many days of its relay the wallet's BNB pays, and a week's worth when it runs short.
  const relayDays = held && bal && agentDay > 0n ? Number(bal.bnb) / Number(agentDay) : null;
  const topUp = held && bal && agentDay * 7n > bal.bnb ? agentDay * 7n - bal.bnb : 0n;
  const stage: "held" | "cut" | "open" = held ? "held" : latest && (latest.revokedAt || done[`revoke:${latest.id}`] !== undefined) ? "cut" : "open";
  const touch = policy?.[slug]?.touch ?? [AGENTS[slug].line];
  const relay = policy?.[slug]?.relay ?? null;
  const step1 = Boolean(wallet);
  const step2 = Boolean(wallet && bal && bal.bnb >= need.grant);
  const step3 = live.some((l) => l.slug === slug);
  const current = !step1 ? 1 : !step2 ? 2 : !step3 ? 3 : 0;
  const stepState = (n: number, ok: boolean) => (ok ? "done" : current === n ? "now" : "next");

  /* The picture of the leash: your passkey wallet, the agent, and the line between them, drawn from this wallet's real state. */
  const who = HOUSE[slug];
  const SIZE = 176;
  const ring = anchors({ job: who.job, seed: who.seed, state: "leashed", house: true, size: SIZE }).ring as [number, number];
  const ax = 330;
  const ay = 70;
  const collar = { x: ax + ((ring[0] - 8) / 104) * SIZE, y: ay + ((ring[1] - 10) / 104) * SIZE };
  const from = { x: 180, y: 150 };
  const line = `M ${from.x} ${from.y} C ${from.x + 70} ${from.y + 60}, ${collar.x - 90} ${collar.y + 70}, ${collar.x} ${collar.y}`;

  const scene = (
    <div className="ac-stage" data-state={stage} data-job={who.job}>
      <div className="ac-stage__box">
        <div className="ac-stage__floor" aria-hidden="true" />
        <div className="ac-stage__wallet">
          <span className="ac-stage__fp" aria-hidden="true">
            <Fingerprint size={22} />
          </span>
          <span className="ac-stage__wt">Your passkey wallet</span>
          <span className="ac-stage__wa k-mono">{wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : "not made yet"}</span>
          {bal ? (
            <span className="ac-stage__wb k-num">
              {Number(formatEther(bal.bnb)).toFixed(4)} BNB and {Number(formatUnits(bal.usdt, 18)).toFixed(2)} USDT
            </span>
          ) : null}
        </div>
        <svg className="ac-stage__leash" viewBox="0 0 560 300" aria-hidden="true" focusable="false">
          <path className="ac-stage__case" d={line} pathLength={1} />
          <path className="ac-stage__line" d={line} pathLength={1} key={stage} />
          <circle cx={collar.x} cy={collar.y} r="4.5" />
        </svg>
        <div className="ac-stage__agent" style={{ left: `${(ax / 560) * 100}%`, top: `${(ay / 300) * 100}%`, width: `${(SIZE / 560) * 100}%` }}>
          <Agent job={who.job} seed={who.seed} house size={SIZE} state={stage === "held" ? "leashed" : "ready"} omit={["leash"]} slot={`stage${slug}`} label={`${AGENTS[slug].name}, ${stage === "held" ? "on a leash on this wallet" : "not on a leash on this wallet"}`} />
        </div>
      </div>
      <p className="ac-stage__cap" role="status">
        <span className={`k-dot ${stage === "held" ? "k-dot--live" : stage === "cut" ? "k-dot--err" : ""}`} aria-hidden="true" />
        {stage === "held" && held
          ? `${AGENTS[slug].name} is on a leash on this wallet until ${whenUtc(new Date(held.expiry * 1000).toISOString())}`
          : stage === "cut"
            ? `${AGENTS[slug].name}'s leash on this wallet has ended`
            : `${AGENTS[slug].name} is not on a leash yet`}
      </p>
    </div>
  );

  /*
    The leash label: everything the agent may and may not do. Before a grant it
    reads the form, as what you will sign. Once granted it reads the record and
    the chain, as what you signed (14 Dec: a live 5 USDT leash was labelled with
    the form's default "1 USDT you approve").
  */
  const approvalLeft = held && bal ? Number(formatUnits(bal.allowance, 18)) : null;
  const label = (
    <dl className="ac-label" aria-label={held ? `What ${AGENTS[slug].name} may do on your wallet, as you granted it` : `What ${AGENTS[slug].name} may do on your wallet if you grant it`}>
      <div className="ac-label__row">
        <dt>Can touch</dt>
        <dd>
          {touch.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </dd>
      </div>
      <div className="ac-label__row">
        <dt>Cap</dt>
        <dd>
          {held ? (
            <span className="k-num">
              At most <strong>{Number(held.dailyUsdt)} USDT a day</strong>
              {held.budgetUsdt ? (
                <>
                  , never more than the <strong>{Number(held.budgetUsdt)} USDT</strong> you approved
                </>
              ) : (
                ", never more than the USDT you approved"
              )}
            </span>
          ) : (
            <span className="k-num">
              At most <strong>{daily || "?"} USDT a day</strong>, never more than the <strong>{budget || "?"} USDT</strong> you approve
            </span>
          )}
          {approvalLeft !== null ? <span className="k-small k-num">{Number(approvalLeft.toFixed(2))} USDT of the approval is left, read from the chain</span> : null}
          {relay ? <span className="k-small">plus {relay} BNB a day for its relay</span> : null}
        </dd>
      </div>
      <div className="ac-label__row">
        <dt>Ends</dt>
        <dd>
          <span className="k-num">
            {held ? (
              <>
                On <strong>{whenUtc(new Date(held.expiry * 1000).toISOString())}</strong>, or the moment you revoke it
              </>
            ) : (
              <>
                In <strong>{days || "?"} days</strong>, or the moment you revoke it
              </>
            )}
          </span>
        </dd>
      </div>
      <div className="ac-label__row ac-label__row--no">
        <dt>Cannot</dt>
        <dd>Transfer, withdraw to anyone, or approve anything. Everything it moves stays in this wallet.</dd>
      </div>
      <div className="ac-label__row ac-label__row--revoke">
        <dt>Take it back</dt>
        <dd>One tap, on chain, any time. The key is registered in the public KeyStore.</dd>
      </div>
    </dl>
  );

  const picker = (
    <div className="ac-pick" role="radiogroup" aria-label="Which agent">
      {(Object.keys(AGENTS) as Slug[]).map((s) => (
        <button key={s} type="button" role="radio" aria-checked={slug === s} className="ac-pick__a" data-job={HOUSE[s].job} onClick={() => setSlug(s)}>
          <span className="ac-pick__art" aria-hidden="true">
            <Agent job={HOUSE[s].job} seed={HOUSE[s].seed} house size={56} state="ready" slot={`pick${s}`} />
          </span>
          <span className="ac-pick__copy">
            <strong>{AGENTS[s].name}</strong>
            <span>{AGENTS[s].line}</span>
          </span>
          <span className="ac-pick__tick" aria-hidden="true">
            <Check size={14} strokeWidth={3} />
          </span>
        </button>
      ))}
    </div>
  );

  /*
    No wallet extension in this browser is not a dead end (13 Dec: the steps
    were replaced by "open this page in your wallet app"). The passkey wallet,
    the grant and a revoke need only the passkey; only sending from a wallet
    here, and withdrawing to one, need an extension, and those say so where
    they are, with what to do instead.
  */
  const fundFromHere = available && Boolean(owner) && ready;
  // Why the withdraw button cannot be pressed yet, beside it. A locked wallet is no reason: pressing it asks for the passkey.
  const withdrawWhy = !available ? "It sends to a wallet connected here, and this browser has none: open this page in your wallet app." : !owner ? "It sends to your connected wallet, and none is connected." : null;


  const name = AGENTS[slug].name;
  /** What a press will ask of the passkey, said on the button while it waits: "Two passkey prompts: unlock, then revoke…". */
  const promptWords = (steps: (string | false)[]) => {
    const s = steps.filter((x): x is string => Boolean(x));
    return s.length <= 1 ? "Waiting for your passkey…" : `${s.length === 2 ? "Two" : "Three"} passkey prompts: ${s.join(", then ")}…`;
  };
  /** A send from the wallet in this browser: first the wallet's own prompt, then the chain (14 Dec: 35 to 40 s of "Sending…"). */
  const sendWords = (at: string, idle: string) => (busy === at ? (onChain === at ? "Confirming on chain…" : "Confirm in your wallet…") : idle);
  // Setting this wallet aside while it holds money or carries a leash takes a second press, saying what it holds (14 Dec).
  const atStake = funded || live.length > 0;
  const stakeWords = [funded ? `It holds ${holdingWords}.` : null, live.length ? `${live.map((l) => AGENTS[l.slug].name).join(" and ")} ${live.length > 1 ? "are" : "is"} on a leash on it.` : null].filter(Boolean).join(" ");

  const othersList = others.length ? (
    <div className="ac-others">
      <p className="k-small">{wallet ? "Also made in this browser" : "Made in this browser"}</p>
      <ul>
        {others.map((k) => (
          <li key={k.address}>
            <span className="k-mono">{short(k.address)}</span>
            <button type="button" className="k-btn k-btn--ghost k-btn--sm" onClick={() => switchTo(k.address)} disabled={busy !== null}>
              Use this one
            </button>
          </li>
        ))}
      </ul>
    </div>
  ) : null;

  /* Sending to the passkey wallet: from a wallet in this browser, or from anywhere to its address. */
  const fundRow = wallet ? (
    <>
      <p className="ac-step__bal k-num">
        {bal ? `Holds ${Number(formatEther(bal.bnb)).toFixed(5)} BNB, ${Number(formatUnits(bal.usdt, 18)).toFixed(2)} USDT${bal.vusdt > 0n ? " and a Venus supply" : ""}` : "Reading what it holds…"}
      </p>
      {!available ? (
        // Sending from here needs a wallet in the browser; sending to it does not.
        <div className="ac-step__ext">
          <p className="ac-step__need">Sending from this page needs a wallet in this browser, and it has none. Send to the address below from any wallet or exchange, on BNB Smart Chain only, or open this page in your wallet app.</p>
          <OpenInWallet label="Open this page in your wallet app" />
        </div>
      ) : !owner ? (
        <button type="button" className={`k-btn${current === 2 ? " k-btn--primary" : ""}`} onClick={() => void connect().catch(() => undefined)}>
          Connect the wallet to fund it from
        </button>
      ) : !ready ? (
        <button type="button" className={`k-btn${current === 2 ? " k-btn--primary" : ""}`} onClick={() => void switchChain().catch(() => undefined)}>
          Switch to BNB Smart Chain
        </button>
      ) : (
        <div className="ac-step__row">
          {!measured ? (
            <span className="k-small ac-reading">
              <Loader2 size={14} className="ac-spin" aria-hidden="true" /> Reading the wallet and the registry&apos;s fee…
            </span>
          ) : bnbCovered && busy !== "bnb" ? (
            <span className="ac-step__ok">
              <Check size={14} aria-hidden="true" /> Enough BNB for the grant
            </span>
          ) : (
            <button type="button" className={`k-btn${current === 2 ? " k-btn--primary" : ""}${busy === "bnb" ? " ac-btn--wait" : ""}`} onClick={() => void fundBnb(parseEther(bnbUp(toSend)))} disabled={busy !== null}>
              {sendWords("bnb", `Send ${bnbUp(toSend)} BNB`)}
            </button>
          )}
          <label className="ac-in">
            <input value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="decimal" aria-label="USDT to send" />
            <span>USDT</span>
          </label>
          <button type="button" className={`k-btn${busy === "usdt" ? " ac-btn--wait" : ""}`} onClick={fundUsdt} disabled={busy !== null || !(Number(budget) > 0)}>
            {sendWords("usdt", `Send ${budget} USDT`)}
          </button>
          {tx(done.bnb)} {tx(done.usdt)}
        </div>
      )}
      {connectError && available && !owner ? <p className="ac-step__need">{connectError}</p> : null}
      {errAt("bnb", "usdt")}
      <div className="ac-step__addr">
        <p className="k-small">
          {fundFromHere ? "Or send" : "Send"} to <span className="k-mono ac-break">{wallet}</span> from anywhere, on BNB Smart Chain only.
        </p>
        <button type="button" className="k-btn k-btn--ghost k-btn--sm" onClick={() => void copyAddress()} aria-label={`Copy the address ${wallet}`}>
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? "Copied" : "Copy address"}
        </button>
      </div>
    </>
  ) : null;

  const limitsForm = (
    <>
      <div className="ac-limits">
        {(
          [
            { k: "budget", head: "Budget", unit: "USDT", name: "Budget, in USDT", value: budget, set: setBudget, mode: "decimal" },
            { k: "daily", head: "At most", unit: "USDT a day", name: "At most, in USDT a day", value: daily, set: setDaily, mode: "decimal" },
            { k: "days", head: "For", unit: "days", name: "For how many days", value: days, set: setDays, mode: "numeric" },
          ] as const
        ).map((f) => (
          <label key={f.k} className="ac-in ac-in--l" data-bad={limit?.field === f.k ? "1" : undefined}>
            <span className="ac-in__k">{f.head}</span>
            {/* Its own name: inside the label, the name would carry the typed value too ("Budget 5 USDT"). */}
            <input value={f.value} onChange={(e) => f.set(e.target.value)} inputMode={f.mode} aria-label={f.name} aria-invalid={limit?.field === f.k ? true : undefined} aria-describedby={limit?.field === f.k ? "ac-limit-err" : undefined} />
            <span>{f.unit}</span>
          </label>
        ))}
      </div>
      {/* What is signed, in words, right under the limits: on a phone the drawn label is a screen away (R1b rank 41). */}
      {!limit ? (
        <p className="ac-echo" aria-live="polite">
          You sign: {AGENTS[slug].name} may use at most <span className="k-num">{daily.trim()}</span> USDT a day and <span className="k-num">{budget.trim()}</span> USDT in all, for <span className="k-num">{days.trim()}</span> {days.trim() === "1" ? "day" : "days"}. Then the leash ends by itself.
        </p>
      ) : null}
      {/* A limit typed wrong is said beside the fields, at body size in the warning colour; what the wallet still needs, beside the grant. */}
      {limit ? (
        <p className="ac-limit-err" id="ac-limit-err" role="alert">
          <AlertTriangle size={17} aria-hidden="true" />
          <span>{limit.words}</span>
        </p>
      ) : ready2 && wallet ? (
        <p className="ac-step__need">{ready2}</p>
      ) : null}
    </>
  );

  /* The grant is one press: a locked wallet is opened with its passkey, then the grant is signed (14 Dec: Unlock, then Grant). */
  const grantControl = (again: boolean) =>
    wallet && !pk && passkeys === "none" ? (
      <p className="k-note k-note--warn">
        <span>
          Granting unlocks the wallet with its passkey, and this browser cannot use one. Open <span className="k-mono">mandatemarkets.com/leash</span> in Chrome, Safari or Edge.
        </span>
      </p>
    ) : (
      <>
        <button type="button" className={`k-btn${current === 3 && !again ? " k-btn--primary" : ""} k-btn--lg ac-grant${busy === "grant" ? " ac-btn--wait" : ""}`} onClick={grant} disabled={!wallet || busy !== null || ready2 !== null}>
          <Fingerprint size={18} aria-hidden="true" /> {busy === "grant" ? promptWords([!opens && "unlock", approveNeeded && "approve", "grant"]) : again ? `Grant ${name} these limits instead` : `Grant ${name} this leash`}
        </button>
        {!wallet ? <p className="k-small">Make the wallet at step 1 first.</p> : !opens && ready2 === null && busy !== "grant" ? <p className="k-small">Your passkey opens the wallet first, then signs the grant. Nothing is granted until it does.</p> : null}
        {errAt("grant")}
        {/* The transactions of this press, under the button; on a leash in force the summary above shows its grant from the record. */}
        {!again && (done.approve !== undefined || done.grant !== undefined) ? (
          <p className="k-small ac-step__txs">
            {tx(done.approve)} {tx(done.grant)}
          </p>
        ) : null}
      </>
    );

  /*
    Once granted, the page shows the leash as it stands, read from its record
    and the chain, not the three steps again with a Send and a Grant (14 Dec:
    a reviewer sent BNB a second time and asked whether to grant again).
  */
  const relayWhole = relayDays === null ? null : Math.floor(relayDays);
  const heldView =
    held && wallet ? (
      <section className="ac-live" aria-labelledby="ac-live-h">
        <h2 className="k-h3" id="ac-live-h">
          {name} is on a leash on <span className="k-mono">{short(wallet)}</span>
        </h2>
        <dl className="k-facts ac-live__facts">
          <div>
            <dt>Granted</dt>
            <dd className="k-num">
              {held.grantedAt ? whenUtc(held.grantedAt) : "Time not recorded"} {tx(held.grantTx)}
            </dd>
          </div>
          <div>
            <dt>The wallet holds</dt>
            <dd className="k-num">{bal ? holdingWords || "Nothing yet" : "Reading…"}</dd>
          </div>
          <div>
            <dt>Its relay</dt>
            <dd className="k-num">{relayWhole === null ? "Reading…" : relayWhole < 1 ? "BNB for less than a day at its daily cap" : `BNB for at least ${relayWhole} day${relayWhole === 1 ? "" : "s"} at its daily cap`}</dd>
          </div>
        </dl>
        {relayDays !== null && relayDays < 2 && topUp > 0n ? (
          <div className="ac-live__top">
            <p className="ac-step__need">When its BNB runs out, the relay stops and {name} cannot act.</p>
            {fundFromHere ? (
              <button type="button" className={`k-btn k-btn--primary${busy === "top" ? " ac-btn--wait" : ""}`} onClick={() => void fundBnb(parseEther(bnbUp(topUp)), "top")} disabled={busy !== null}>
                {sendWords("top", `Send ${bnbUp(topUp)} BNB for a week of its relay`)}
              </button>
            ) : (
              <p className="k-small">
                Send {bnbUp(topUp)} BNB for a week of its relay to <span className="k-mono ac-break">{wallet}</span>, on BNB Smart Chain only.
              </p>
            )}
            {tx(done.top)}
            {errAt("top")}
          </div>
        ) : done.top ? (
          // Once the top-up lands the warning goes; what was sent stays, with its transaction.
          <p className="ac-step__ok">
            <Check size={14} aria-hidden="true" /> BNB sent for its relay {tx(done.top)}
          </p>
        ) : null}
        {othersList}
        <details className="ac-change">
          <summary>Change its limits</summary>
          <div className="ac-change__body">
            <p className="k-small">New limits replace these when you grant them. Until then, the leash above stands as it is.</p>
            {fundRow}
            {limitsForm}
            {grantControl(true)}
          </div>
        </details>
      </section>
    ) : null;

  return (
    <div className="ac-wiz">
      {/* The picker first: on a phone it comes before the drawing, which changes with it (13 Dec). */}
      <div className="ac-wiz__pick">{picker}</div>

      <div className="ac-wiz__show">
        {scene}
        {label}
      </div>

      <div className="ac-wiz__do">
        {heldView ?? (
          <ol className="ac-steps2">
            <li className="ac-step" data-state={stepState(1, step1)}>
              <span className="ac-step__n k-num" aria-hidden="true">
                {step1 ? <Check size={15} strokeWidth={3} /> : 1}
              </span>
              <div className="ac-step__body">
                <p className="ac-step__t">A wallet only you control</p>
                <p className="ac-step__d">A passkey wallet: your fingerprint or face unlocks it, with no seed phrase. The agent will act on this wallet and nothing else. No wallet extension is needed for it.</p>
                {/* A wallet made here while another was connected is that wallet's: it is not shown to whoever connects next (14 Dec). */}
                {hiddenFor && knownEntry ? (
                  <div className="k-note ac-note">
                    <span>
                      A passkey wallet made in this browser belongs to <span className="k-mono">{short(hiddenFor)}</span>. Connect that wallet to see it here.
                    </span>
                    <button type="button" className="k-btn k-btn--ghost k-btn--sm" onClick={() => forget(knownEntry.address)} disabled={busy !== null}>
                      Forget it on this browser
                    </button>
                  </div>
                ) : null}
                {wallet ? (
                  /* Done is shown as done, and the next step holds the primary (13 Dec: this step kept it while marked done). */
                  <>
                    <p className="ac-step__ok">
                      <Check size={14} aria-hidden="true" /> {pk ? "Unlocked" : "Made, and remembered in this browser"} <span className="k-mono">{wallet}</span>
                    </p>
                    {confirm ? (
                      <div className="ac-confirm" role="group" aria-labelledby="ac-confirm-why">
                        <p className="k-note k-note--warn" id="ac-confirm-why">
                          <AlertTriangle size={16} aria-hidden="true" />
                          <span>
                            {stakeWords}{" "}
                            {confirm === "new" ? "A new wallet starts empty. This one stays listed here, and its passkey still opens it." : "Forgetting it only clears it from this browser: nothing is sent, and its passkey opens it again with “I already have one”."}
                          </span>
                        </p>
                        <div className="ac-step__row">
                          {confirm === "new" ? (
                            <button type="button" className={`k-btn k-btn--sm${busy === "create" ? " ac-btn--wait" : ""}`} onClick={create} disabled={busy !== null}>
                              {busy === "create" ? "Waiting for your passkey…" : "Make a new one anyway"}
                            </button>
                          ) : (
                            <button type="button" className="k-btn k-btn--sm" onClick={() => forget(wallet)}>
                              Forget it anyway
                            </button>
                          )}
                          <button type="button" className="k-btn k-btn--ghost k-btn--sm" onClick={() => setConfirm(null)} disabled={busy !== null}>
                            {confirm === "new" ? "Keep this one" : "Keep it"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="ac-step__row">
                        {!pk ? <p className="k-small ac-step__full">It stays locked until a step needs your passkey: granting, revoking or withdrawing.</p> : null}
                        <button type="button" className={`k-btn k-btn--ghost k-btn--sm${busy === "create" ? " ac-btn--wait" : ""}`} onClick={() => (atStake ? setConfirm("new") : void create())} disabled={busy !== null}>
                          {busy === "create" ? "Waiting for your passkey…" : "Make a new one instead"}
                        </button>
                        <button type="button" className="k-btn k-btn--ghost k-btn--sm" onClick={() => (atStake ? setConfirm("forget") : forget(wallet))} disabled={busy !== null}>
                          Forget it on this browser
                        </button>
                      </div>
                    )}
                  </>
                ) : passkeys === "none" ? (
                  <p className="k-note k-note--warn">
                    <span>
                      This browser cannot make a passkey, which is how the wallet is unlocked. Wallet apps&apos; built-in browsers often cannot. Open{" "}
                      <span className="k-mono">mandatemarkets.com/leash</span> in Chrome, Safari or Edge; your main wallet can still connect there.
                    </span>
                  </p>
                ) : (
                  <div className="ac-step__row">
                    {passkeys === "roaming" ? <p className="k-small ac-step__full">This device has no fingerprint or face unlock of its own, so the passkey will live on your phone or a security key when you are asked.</p> : null}
                    <button type="button" className={`k-btn k-btn--primary${busy === "create" ? " ac-btn--wait" : ""}`} onClick={create} disabled={busy !== null}>
                      <Fingerprint size={16} aria-hidden="true" /> {busy === "create" ? "Waiting for your passkey…" : "Create a passkey wallet"}
                    </button>
                    <button type="button" className={`k-btn k-btn--ghost${busy === "unlock" ? " ac-btn--wait" : ""}`} onClick={unlock} disabled={busy !== null}>
                      {busy === "unlock" ? "Waiting for your passkey…" : "I already have one"}
                    </button>
                  </div>
                )}
                {othersList}
                {errAt("create", "unlock")}
              </div>
            </li>

            <li className="ac-step" data-state={stepState(2, step2)}>
              <span className="ac-step__n k-num" aria-hidden="true">
                {step2 ? <Check size={15} strokeWidth={3} /> : 2}
              </span>
              <div className="ac-step__body">
                <p className="ac-step__t">Put in what the agent may use</p>
                <p className="ac-step__d">
                  {measured ? `About ${bnbUp(need.ask)} BNB pays` : "A little BNB pays"} the key registry&apos;s fee, the relay, and the agent&apos;s turns for {termDays === 1 ? "its day" : `all ${termDays} days`}.{" "}
                  {slug === "yield-1" ? "Then the USDT you want put to work." : "Guard-1 repays from USDT held in this wallet, against this wallet's own Venus loan."}
                </p>
                {wallet ? fundRow : <p className="k-small">Once the wallet is made, its address and what it holds show here.</p>}
              </div>
            </li>

            <li className="ac-step" data-state={stepState(3, step3)}>
              <span className="ac-step__n k-num" aria-hidden="true">
                {step3 ? <Check size={15} strokeWidth={3} /> : 3}
              </span>
              <div className="ac-step__body">
                <p className="ac-step__t">Set its limits, and grant</p>
                <p className="ac-step__d">The line under the limits, and the label with the drawing, say exactly what you sign. Change a limit and both change.</p>
                {limitsForm}
                {grantControl(false)}
              </div>
            </li>
          </ol>
        )}

        {leashes.length || funded || done.withdraw !== undefined ? (
          <section className="ac-onwallet" aria-labelledby="ac-onwallet-h">
            <h2 className="k-h3" id="ac-onwallet-h">
              On this wallet
            </h2>
            {leashes.map((l) => {
              const active = !l.revokedAt && l.expiry * 1000 > Date.now();
              const at = `revoke:${l.id}`;
              const ended = l.revokedAt ? `revoked ${whenUtc(l.revokedAt)}` : `ended ${whenUtc(new Date(l.expiry * 1000).toISOString())}`;
              return (
                <div key={l.id} className="ac-held" data-active={active ? "1" : undefined} data-job={HOUSE[l.slug].job}>
                  <div className="ac-held__top">
                    <Agent job={HOUSE[l.slug].job} seed={HOUSE[l.slug].seed} house size={48} state={active ? "leashed" : "ready"} omit={["leash"]} slot={`held${l.id}`} />
                    <div className="ac-held__who">
                      <strong>{AGENTS[l.slug].name}</strong>
                      <span className="k-state k-num">
                        <span className={`k-dot ${active ? "k-dot--live" : l.revokedAt ? "k-dot--err" : ""}`} aria-hidden="true" />
                        {active ? `on a leash until ${whenUtc(new Date(l.expiry * 1000).toISOString())}` : ended}
                      </span>
                      <span className="k-small k-num">
                        at most {Number(l.dailyUsdt)} USDT a day{l.budgetUsdt ? `, from ${Number(l.budgetUsdt)} USDT approved` : ""}
                      </span>
                    </div>
                    {active ? (
                      // One press to stop it: a locked wallet is opened with its passkey first, here, not at another step.
                      <button type="button" className={`k-btn k-btn--sm k-btn--danger${busy === at ? " ac-btn--wait" : ""}`} onClick={() => revoke(l)} disabled={busy !== null || (!pk && passkeys === "none")}>
                        {busy === at ? <Loader2 size={14} className="ac-spin" aria-hidden="true" /> : <ShieldOff size={14} aria-hidden="true" />} {busy === at ? promptWords([!opens && "unlock", "revoke"]) : "Revoke now"}
                      </button>
                    ) : null}
                    {tx(done[at] ?? (active ? null : l.revokeTx))}
                  </div>
                  {active && !pk && busy !== at ? (
                    <p className="k-small ac-held__note">{passkeys === "none" ? "A revoke is signed with the wallet's passkey, and this browser cannot use one: open this page in Chrome, Safari or Edge." : opens ? "Revoking asks for this wallet's passkey once." : "Revoking asks for your passkey to open the wallet, then to sign."}</p>
                  ) : null}
                  {errAt(at)}
                  <ul className="ac-runs">
                    {l.runs.length ? (
                      l.runs.slice(0, 6).map((r) => (
                        <li key={r.at}>
                          <span className="ac-runs__at k-num">{whenUtc(r.at)}</span>
                          <span className="ac-runs__r">{r.reason}</span>
                          {tx(r.txs[0]?.tx)}
                        </li>
                      ))
                    ) : active ? (
                      <li className="ac-runs__none">It takes its first look within minutes.</li>
                    ) : (
                      <li className="ac-runs__none">It did not act on this wallet.</li>
                    )}
                  </ul>
                </div>
              );
            })}
            <div className="ac-withdraw">
              {/* Once it is empty the button goes; what was withdrawn stays, with its transaction (15 Dec: the section vanished with the result). */}
              {funded || busy === "withdraw" ? (
                <>
                  <button type="button" className={`k-btn${busy === "withdraw" ? " ac-btn--wait" : ""}`} onClick={withdraw} disabled={!owner || busy !== null} aria-describedby={withdrawWhy ? "ac-withdraw-why" : undefined}>
                    {busy === "withdraw" ? promptWords([!opens && "unlock", Boolean(bal && bal.vusdt > 0n) && "take it out of Venus", "send"]) : owner ? `Withdraw everything to ${short(owner)}` : "Withdraw everything to your connected wallet"}
                  </button>
                  {/* Why it cannot be pressed yet, beside it (13 Dec: it sat disabled with no reason). */}
                  {withdrawWhy ? (
                    <p className="ac-withdraw__why" id="ac-withdraw-why">
                      {withdrawWhy}
                      {available && !owner ? (
                        <>
                          {" "}
                          <button type="button" className="k-btn k-btn--ghost k-btn--sm" onClick={() => void connect().catch(() => undefined)}>
                            Connect a wallet
                          </button>
                        </>
                      ) : null}
                    </p>
                  ) : null}
                  {/* What stays behind, said before the press: the relay's share, and on a wallet never used the registry's fee for its passkey. */}
                  {bal && bal.passkeyRecorded && bal.bnb < WITHDRAW_KEEPS_BNB ? (
                    <p className="k-small ac-withdraw__keep">The relay is paid from this wallet's BNB, and it holds less than the {bnbAbout(WITHDRAW_KEEPS_BNB)} BNB a withdrawal needs. Add {bnbUp(WITHDRAW_KEEPS_BNB - bal.bnb)} BNB first.</p>
                  ) : null}
                  {bal && !bal.passkeyRecorded && fee !== null && bal.bnb > 0n ? (
                    <p className="k-small ac-withdraw__keep">Its first transaction records your passkey in the key registry, so {bnbAbout(fee + WITHDRAW_KEEPS_BNB)} BNB stays in it to pay for that.</p>
                  ) : null}
                </>
              ) : null}
              {done.withdraw !== undefined && busy !== "withdraw" ? (
                <p className="ac-step__ok">
                  <Check size={14} aria-hidden="true" /> Withdrawn to {owner ? short(owner) : "your wallet"} {tx(done.withdraw)}
                </p>
              ) : null}
              {errAt("withdraw")}
            </div>
          </section>
        ) : null}

        <div className="ac-help ac-help--in">
          <NeedHelp />
        </div>
      </div>
    </div>
  );
}
