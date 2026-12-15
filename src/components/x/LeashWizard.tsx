"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createWalletClient, custom, encodeFunctionData, formatEther, formatUnits, parseAbi, parseEther, parseUnits, type Address, type Hex } from "viem";
import { AlertTriangle, Check, Copy, Fingerprint, Loader2, ShieldOff } from "lucide-react";
import Agent from "@/components/characters/Agent";
import { anchors } from "@/components/characters/engine";
import { marketChain, marketClient } from "@/lib/chain/market";
import { useWallet } from "@/lib/chain/wallet";
import { bnbNeed, bnbUp, limitProblem } from "@/lib/view/leash";
import { WITHDRAW_KEEPS_BNB } from "@/lib/leash/relay-fee";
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
const STORE = "mandate:leash-wallet";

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
  const [error, setError] = useState<string | null>(null);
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

  const wallet = pk?.address ?? known;
  useEffect(() => {
    try {
      const w = localStorage.getItem(STORE);
      if (w && /^0x[0-9a-fA-F]{40}$/.test(w)) setKnown(w as Address);
    } catch {
      /* private window: nothing remembered */
    }
  }, []);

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
    setBal({ bnb, usdt, vusdt, allowance, passkeyRecorded: recorded });
    if (f !== null) setFee(f);
    setLeashes((l?.data?.leashes ?? []) as Leash[]);
  }, [wallet]);
  useEffect(() => {
    void read();
    const t = setInterval(() => void read(), 12_000);
    return () => clearInterval(t);
  }, [read]);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await fn();
      await read();
    } catch (e) {
      const m = (e as Error).message ?? String(e);
      setError(/NotAllowedError|cancel/i.test(m) ? "The passkey prompt was closed, so nothing was signed." : m.split("\n")[0].slice(0, 220));
    } finally {
      setBusy(null);
    }
  };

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

  const remember = (a: Address) => {
    try {
      localStorage.setItem(STORE, a);
    } catch {
      /* not remembered; the passkey still finds it */
    }
  };
  const create = () =>
    run("create", async () => {
      const w = await (await sdkClient()).createPasskeyWallet({ name: "MANDATE" });
      setPk(w);
      remember(w.address);
    });
  const unlock = () =>
    run("unlock", async () => {
      const w = await (await sdkClient()).recoverFromPasskey();
      setPk(w);
      remember(w.address);
    });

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
  const fundBnb = () =>
    run("bnb", async () => {
      const h = await eoa().sendTransaction({ to: wallet!, value: parseEther(bnbUp(toSend)) } as never);
      await marketClient.waitForTransactionReceipt({ hash: h });
      setDone((d) => ({ ...d, bnb: h }));
      await keepMove(h, wallet!, "fund");
    });
  const fundUsdt = () =>
    run("usdt", async () => {
      const h = await eoa().writeContract({ address: USDT, abi: ERC20, functionName: "transfer", args: [wallet!, parseUnits(budget, 18)] } as never);
      await marketClient.waitForTransactionReceipt({ hash: h });
      setDone((d) => ({ ...d, usdt: h }));
      await keepMove(h, wallet!, "fund");
    });

  const grant = () =>
    run("grant", async () => {
      if (!pk) throw new Error("Unlock the wallet with its passkey first.");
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

  const revoke = (l: Leash) =>
    run(`revoke:${l.id}`, async () => {
      if (!pk) throw new Error("Unlock the wallet with its passkey first.");
      const r = await (await sdkClient()).revokeSession({ wallet: pk, signer: pk.signer, session: l.publicKey });
      await fetch("/api/leash/revoke", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: pk.address, slug: l.slug, tx: r.transactionHash }) });
      setDone((d) => ({ ...d, [`revoke:${l.id}`]: r.transactionHash ?? null }));
    });

  const withdraw = () =>
    run("withdraw", async () => {
      if (!pk || !owner) throw new Error("Unlock the wallet and connect the wallet to send it to.");
      const client = await sdkClient();
      const v = (await marketClient.readContract({ address: VUSDT, abi: VTOKEN, functionName: "balanceOf", args: [pk.address] })) as bigint;
      if (v > 0n) await client.execute({ wallet: pk, signer: pk.signer, calls: [{ to: VUSDT, data: encodeFunctionData({ abi: VTOKEN, functionName: "redeem", args: [v] }) }] });
      const u = (await marketClient.readContract({ address: USDT, abi: ERC20, functionName: "balanceOf", args: [pk.address] })) as bigint;
      const bnb = await marketClient.getBalance({ address: pk.address });
      const back = bnb > WITHDRAW_KEEPS_BNB ? bnb - WITHDRAW_KEEPS_BNB : 0n;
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
  const need = bnbNeed({ fee, passkeyRecorded: bal?.passkeyRecorded ?? false, approveNeeded, agentDay });
  const toSend = bal && bal.bnb < need.ask ? need.ask - bal.bnb : need.ask;
  const ready2 = (() => {
    if (limit) return limit.words;
    if (!bal) return `Add about ${bnbUp(need.ask)} BNB first.`;
    if (bal.bnb < need.grant) {
      const keys = need.keys === 2 ? "twice, for your passkey and for the agent's key" : "for the agent's key";
      return `Add about ${bnbUp(toSend)} BNB first: the key registry charges ${fee !== null ? `${bnbAbout(fee)} BNB` : "a fee"} ${keys}, and the relay is paid from it too.`;
    }
    if (bal.usdt < parseUnits(budget, 18)) return `Add ${budget} USDT to the wallet first.`;
    return null;
  })();

  const latest = leashes.find((l) => l.slug === slug) ?? null;
  const held = live.find((l) => l.slug === slug) ?? null;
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
          ? `${AGENTS[slug].name} is on a leash on this wallet until ${new Date(held.expiry * 1000).toLocaleDateString("en-GB")}`
          : stage === "cut"
            ? `${AGENTS[slug].name}'s leash on this wallet has ended`
            : `${AGENTS[slug].name} is not on a leash yet`}
      </p>
    </div>
  );

  /* The leash label: everything the agent may and may not do, shown before any signature. */
  const label = (
    <dl className="ac-label" aria-label={`What ${AGENTS[slug].name} may do on your wallet`}>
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
          <span className="k-num">
            At most <strong>{daily || "?"} USDT a day</strong>, never more than the <strong>{budget || "?"} USDT</strong> you approve
          </span>
          {relay ? <span className="k-small">plus {relay} BNB a day for its relay</span> : null}
        </dd>
      </div>
      <div className="ac-label__row">
        <dt>Ends</dt>
        <dd>
          <span className="k-num">
            In <strong>{days || "?"} days</strong>, or the moment you revoke it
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
  // Why the withdraw button cannot be pressed yet, beside it.
  const withdrawWhy = !pk
    ? "Unlock the wallet with its passkey first, at step 3: the withdrawal is signed with it."
    : !available
      ? "It sends to a wallet connected here, and this browser has none: open this page in your wallet app."
      : !owner
        ? "It sends to your connected wallet, and none is connected."
        : null;

  return (
    <div className="ac-wiz">
      {/* The picker first: on a phone it comes before the drawing, which changes with it (13 Dec). */}
      <div className="ac-wiz__pick">{picker}</div>

      <div className="ac-wiz__show">
        {scene}
        {label}
      </div>

      <div className="ac-wiz__do">
        <ol className="ac-steps2">
          <li className="ac-step" data-state={stepState(1, step1)}>
            <span className="ac-step__n k-num" aria-hidden="true">
              {step1 ? <Check size={15} strokeWidth={3} /> : 1}
            </span>
            <div className="ac-step__body">
              <p className="ac-step__t">A wallet only you control</p>
              <p className="ac-step__d">A passkey wallet: your fingerprint or face unlocks it, with no seed phrase. The agent will act on this wallet and nothing else. No wallet extension is needed for it.</p>
              {wallet ? (
                /* Done is shown as done, and the next step holds the primary (13 Dec: this step kept it while marked done). */
                <>
                  <p className="ac-step__ok">
                    <Check size={14} aria-hidden="true" /> {pk ? "Unlocked" : "Made, and remembered in this browser"} <span className="k-mono">{wallet}</span>
                  </p>
                  {!pk ? (
                    <div className="ac-step__row">
                      <p className="k-small ac-step__full">It stays locked until a step needs your passkey: granting, revoking or withdrawing.</p>
                      <button type="button" className={`k-btn k-btn--ghost k-btn--sm${busy === "create" ? " ac-btn--wait" : ""}`} onClick={create} disabled={busy !== null}>
                        {busy === "create" ? "Waiting for your passkey…" : "Make a new one instead"}
                      </button>
                    </div>
                  ) : null}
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
            </div>
          </li>

          <li className="ac-step" data-state={stepState(2, step2)}>
            <span className="ac-step__n k-num" aria-hidden="true">
              {step2 ? <Check size={15} strokeWidth={3} /> : 2}
            </span>
            <div className="ac-step__body">
              <p className="ac-step__t">Put in what the agent may use</p>
              <p className="ac-step__d">About {bnbUp(need.ask)} BNB pays the key registry&apos;s fee, the relay, and the agent&apos;s first day. {slug === "yield-1" ? "Then the USDT you want put to work." : "Guard-1 repays from USDT held in this wallet, against this wallet's own Venus loan."}</p>
              {wallet ? (
                <>
                  <p className="ac-step__bal k-num">
                    Holds {bal ? `${Number(formatEther(bal.bnb)).toFixed(5)} BNB, ${Number(formatUnits(bal.usdt, 18)).toFixed(2)} USDT` : "…"}
                    {bal && bal.vusdt > 0n ? " and a Venus supply" : ""}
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
                      <button type="button" className={`k-btn${current === 2 ? " k-btn--primary" : ""}`} onClick={fundBnb} disabled={busy !== null}>
                        {busy === "bnb" ? "Sending…" : `Send ${bnbUp(toSend)} BNB`}
                      </button>
                      <label className="ac-in">
                        <input value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="decimal" aria-label="Budget in USDT" />
                        <span>USDT</span>
                      </label>
                      <button type="button" className="k-btn" onClick={fundUsdt} disabled={busy !== null || !(Number(budget) > 0)}>
                        {busy === "usdt" ? "Sending…" : `Send ${budget} USDT`}
                      </button>
                      {tx(done.bnb)} {tx(done.usdt)}
                    </div>
                  )}
                  {connectError && available && !owner ? <p className="ac-step__need">{connectError}</p> : null}
                  <div className="ac-step__addr">
                    <p className="k-small">
                      {fundFromHere ? "Or send" : "Send"} to <span className="k-mono ac-break">{wallet}</span> from anywhere, on BNB Smart Chain only.
                    </p>
                    <button type="button" className="k-btn k-btn--ghost k-btn--sm" onClick={() => void copyAddress()} aria-label={`Copy the address ${wallet}`}>
                      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? "Copied" : "Copy address"}
                    </button>
                  </div>
                </>
              ) : (
                <p className="k-small">Once the wallet is made, its address and what it holds show here.</p>
              )}
            </div>
          </li>

          <li className="ac-step" data-state={stepState(3, step3)}>
            <span className="ac-step__n k-num" aria-hidden="true">
              {step3 ? <Check size={15} strokeWidth={3} /> : 3}
            </span>
            <div className="ac-step__body">
              <p className="ac-step__t">Set its limits, and grant</p>
              <p className="ac-step__d">The label with the drawing is exactly what you sign. Change a limit and it changes there.</p>
              <div className="ac-limits">
                {(
                  [
                    { k: "budget", head: "Budget", unit: "USDT", value: budget, set: setBudget, mode: "decimal" },
                    { k: "daily", head: "At most", unit: "USDT a day", value: daily, set: setDaily, mode: "decimal" },
                    { k: "days", head: "For", unit: "days", value: days, set: setDays, mode: "numeric" },
                  ] as const
                ).map((f) => (
                  <label key={f.k} className="ac-in ac-in--l" data-bad={limit?.field === f.k ? "1" : undefined}>
                    <span className="ac-in__k">{f.head}</span>
                    <input value={f.value} onChange={(e) => f.set(e.target.value)} inputMode={f.mode} aria-invalid={limit?.field === f.k ? true : undefined} aria-describedby={limit?.field === f.k ? "ac-limit-err" : undefined} />
                    <span>{f.unit}</span>
                  </label>
                ))}
              </div>
              {/* A limit typed wrong is said beside the fields, at body size in the warning colour; what the wallet still needs, beside the grant. */}
              {limit ? (
                <p className="ac-limit-err" id="ac-limit-err" role="alert">
                  <AlertTriangle size={17} aria-hidden="true" />
                  <span>{limit.words}</span>
                </p>
              ) : ready2 && wallet ? (
                <p className="ac-step__need">{ready2}</p>
              ) : null}
              {!pk && wallet ? (
                passkeys === "none" ? (
                  <p className="k-note k-note--warn">
                    <span>
                      Granting unlocks the wallet with its passkey, and this browser cannot use one. Open <span className="k-mono">mandatemarkets.com/leash</span> in Chrome, Safari or Edge.
                    </span>
                  </p>
                ) : (
                  <button type="button" className={`k-btn${current === 3 ? " k-btn--primary" : ""} k-btn--lg ac-grant${busy === "unlock" ? " ac-btn--wait" : ""}`} onClick={unlock} disabled={busy !== null}>
                    <Fingerprint size={18} aria-hidden="true" /> {busy === "unlock" ? "Waiting for your passkey…" : `Unlock ${wallet.slice(0, 6)}…${wallet.slice(-4)} with your passkey`}
                  </button>
                )
              ) : (
                <button type="button" className={`k-btn${current === 3 ? " k-btn--primary" : ""} k-btn--lg ac-grant${busy === "grant" ? " ac-btn--wait" : ""}`} onClick={grant} disabled={!pk || busy !== null || ready2 !== null}>
                  <Fingerprint size={18} aria-hidden="true" /> {busy === "grant" ? (approveNeeded ? "Two passkey prompts: approve, then grant…" : "Waiting for your passkey…") : `Grant ${AGENTS[slug].name} this leash`}
                </button>
              )}
              {!wallet ? <p className="k-small">Make the wallet at step 1 first.</p> : !pk ? <p className="k-small">Unlocking asks for your passkey; nothing is sent or granted until you press Grant.</p> : null}
              {done.approve !== undefined || done.grant !== undefined ? (
                <p className="k-small ac-step__txs">
                  {tx(done.approve)} {tx(done.grant)}
                </p>
              ) : null}
            </div>
          </li>
        </ol>

        {leashes.length ? (
          <section className="ac-onwallet" aria-labelledby="ac-onwallet-h">
            <h2 className="k-h3" id="ac-onwallet-h">
              On this wallet
            </h2>
            {leashes.map((l) => {
              const active = !l.revokedAt && l.expiry * 1000 > Date.now();
              return (
                <div key={l.id} className="ac-held" data-active={active ? "1" : undefined} data-job={HOUSE[l.slug].job}>
                  <div className="ac-held__top">
                    <Agent job={HOUSE[l.slug].job} seed={HOUSE[l.slug].seed} house size={48} state={active ? "leashed" : "ready"} omit={["leash"]} slot={`held${l.id}`} />
                    <div className="ac-held__who">
                      <strong>{AGENTS[l.slug].name}</strong>
                      <span className="k-state">
                        <span className={`k-dot ${active ? "k-dot--live" : ""}`} aria-hidden="true" />
                        {active ? `on a leash until ${new Date(l.expiry * 1000).toLocaleDateString("en-GB")}` : l.revokedAt ? "revoked" : "expired"}
                      </span>
                      <span className="k-small k-num">at most {l.dailyUsdt} USDT a day</span>
                    </div>
                    {active && pk ? (
                      <button type="button" className="k-btn k-btn--sm k-btn--danger" onClick={() => revoke(l)} disabled={busy !== null}>
                        {busy === `revoke:${l.id}` ? <Loader2 size={14} className="ac-spin" aria-hidden="true" /> : <ShieldOff size={14} aria-hidden="true" />} Revoke now
                      </button>
                    ) : active ? (
                      // A revoke is signed with the passkey: a locked wallet offers the unlock right here, not a dead button.
                      <button type="button" className={`k-btn k-btn--sm${busy === "unlock" ? " ac-btn--wait" : ""}`} onClick={unlock} disabled={busy !== null || passkeys === "none"} title="A revoke is signed with the wallet's passkey">
                        <Fingerprint size={14} aria-hidden="true" /> {busy === "unlock" ? "Waiting for your passkey…" : "Unlock to revoke"}
                      </button>
                    ) : null}
                    {tx(done[`revoke:${l.id}`])}
                  </div>
                  <ul className="ac-runs">
                    {l.runs.length ? (
                      l.runs.slice(0, 6).map((r) => (
                        <li key={r.at}>
                          <span className="ac-runs__at k-num">{new Date(r.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                          <span className="ac-runs__r">{r.reason}</span>
                          {tx(r.txs[0]?.tx)}
                        </li>
                      ))
                    ) : (
                      <li className="ac-runs__none">It takes its first look within minutes.</li>
                    )}
                  </ul>
                </div>
              );
            })}
            <div className="ac-withdraw">
              <button type="button" className="k-btn" onClick={withdraw} disabled={!pk || !owner || busy !== null} aria-describedby={withdrawWhy ? "ac-withdraw-why" : undefined}>
                {busy === "withdraw" ? "Withdrawing…" : "Withdraw everything to my connected wallet"}
              </button>
              {/* Why it cannot be pressed yet, beside it (13 Dec: it sat disabled with no reason). */}
              {withdrawWhy ? (
                <p className="ac-withdraw__why" id="ac-withdraw-why">
                  {withdrawWhy}
                  {pk && available && !owner ? (
                    <>
                      {" "}
                      <button type="button" className="k-btn k-btn--ghost k-btn--sm" onClick={() => void connect().catch(() => undefined)}>
                        Connect a wallet
                      </button>
                    </>
                  ) : null}
                </p>
              ) : null}
              {tx(done.withdraw)}
            </div>
          </section>
        ) : null}

        {error ? (
          <p className="k-note k-note--err" role="alert">
            {error}
          </p>
        ) : null}
        <div className="ac-help ac-help--in">
          <NeedHelp />
        </div>
      </div>
    </div>
  );
}
