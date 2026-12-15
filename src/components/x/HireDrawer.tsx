"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { formatUnits } from "viem";
import { ArrowLeft, Check, Gift, X } from "lucide-react";
import AnswerView from "@/components/k/AnswerView";
import Drawer from "./Drawer";
import SponsoredHire from "@/components/v2/agent/SponsoredHire";
import RateAgent from "./RateAgent";
import NeedHelp from "./NeedHelp";
import OpenInWallet from "./OpenInWallet";
import AskView from "@/components/hire/AskView";
import { useCallQuote, useCallWallet, useEscrowReady, useOwnedWallets } from "@/components/hire/usePay";
import { useWallet, fmtBnb } from "@/lib/chain/wallet";
import { marketChain } from "@/lib/chain/market";
import { track } from "@/lib/ops/funnel-client";
import type { CallInput } from "@/lib/market/inputs";
import { readAbout } from "./AboutLine";
import { DEMO_ADDRESS } from "@/lib/demo-address";
import { askFor, dollars, labelOf } from "@/lib/market/fields";
import { DELIVERY_SECONDS, ESCROW } from "@/lib/escrow/contracts";
import { claimEscrowRefund } from "@/lib/escrow/refund";
import * as asks from "@/lib/hire/asks";
import { callSteps, human, quoteCall, runCall, symbolOf, type CallTarget } from "@/lib/hire/call";
import { escrowSteps, GAS_FOR_FIVE, openJob, progressOf, quoteEscrow, runEscrow, type EscrowOffer } from "@/lib/hire/escrow";
import { watchJob } from "@/lib/hire/escrow-watch";
import { agoText, plain, usualText } from "@/lib/hire/words";
import { looksAtWallet, preCheck, repeatOf, walletOf } from "@/lib/hire/precheck";
import { WAYS } from "@/lib/hire/ways";
import type { WalletCheck } from "@/lib/core/checks";

export type { EscrowOffer };

const ESCROW_TOKEN = ESCROW.paymentToken;

/**
 * Asking an agent, on one screen, and the answer.
 *
 * The question comes first (what the agent should look at, filled in from
 * the wallet or the page the person came from), then what it costs now, how
 * long it usually takes, what it can and cannot do, and one button: "Pay
 * $0.01 and ask". Pressing it starts an ask (lib/hire/asks) and the payment
 * runs outside this component (lib/hire/call, lib/hire/escrow), so closing
 * the drawer never cancels it: a toast says when the agent answers
 * (components/hire/AskHost), and reopening finds it where it is.
 *
 * Before 14 Dec it was three screens before anything happened, one silent
 * "settling" wait for both the payment and the work, and the answer under a
 * receipt table, thrown away when the drawer closed. The founder: "even when
 * i pay an agent for answer the feedback was very very bad".
 *
 * It opens when the address ends in #call, so every "Use now" link on the
 * site (which points at /agents/{id}#call) lands here, and #sponsored opens
 * straight onto the free option.
 */

export interface HireOffer {
  tokenId: string;
  name: string;
  art: ReactNode;
  /** The agent in its delivered pose, for the moment the answer lands. */
  artDone?: ReactNode;
  categoryLabel: string | null;
  /** The job's slug, carried into a rating as its first tag. */
  category: string | null;
  price: { value: string | null; unit: string | null; exact: string | null; none: string | null };
  latencyMs: number | null;
  /** How long its paid calls usually take, the median on our record; null with too few. */
  usualMs?: number | null;
  /** What one call returns, or the job it does, in its own words where it gave any. */
  task: string;
  /** A paid call we can settle, when there is one. */
  x402: null | {
    path: string;
    method: "GET" | "POST";
    body?: unknown;
    payTo: string;
    network: string;
    scheme: string;
    asset: string;
    assetName: string | null;
    header: string;
    version: number;
    transferMethod: string | null;
  };
  /** What the paid call needs from the buyer, as the agent declares it. */
  inputs: CallInput[];
  /** Every input may be left blank: the agent is sent a sensible default for each. */
  blanksOk?: boolean;
  /** A job in the escrow market, when it bids in it. */
  job: null | { href: string; can: string[]; caps: string[]; cannot: string[] };
  /** An ERC-8183 escrowed job: our own agents, and outside sellers that price one over A2A. */
  escrow: EscrowOffer | null;
  /** Mandate pays for a call to this agent, a few a day. */
  sponsored: null | { asks: string; checkWith: string; takesSubject: boolean; price: string | null };
  /** Why there is nothing to hire, when there is not. */
  refuse: string | null;
  alternatives: string;
}

type Step = "ask" | "job" | "free";

const short = (a: string) => (a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

const network = (n: string) => (n === "eip155:56" || /bsc|bnb/i.test(n) ? "BNB Smart Chain" : n);

/*
  The free read of a wallet before paying (lib/hire/precheck), kept for two
  minutes per wallet so typing and reopening do not ask the chain again. The
  route allows ten reads a minute from one visitor.
*/
const LOOKS = new Map<string, { at: number; check: WalletCheck }>();
const LOOK_MS = 120_000;

function Can({ items, no = false }: { items: string[]; no?: boolean }) {
  return (
    <ul className={`x-can${no ? " x-can--no" : ""}`}>
      {items.map((t) => (
        <li key={t}>
          {no ? <X size={14} strokeWidth={2.5} aria-hidden="true" /> : <Check size={14} strokeWidth={2.5} aria-hidden="true" />}
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

/** What a hire is about, placed in the input that takes it: a wallet into wallet inputs, a position number into a position input. */
export function withSubject(inputs: HireOffer["inputs"], values: Record<string, string>, subject: string | undefined): Record<string, string> {
  if (!subject) return values;
  const wallet = /^0x[0-9a-fA-F]{40}$/.test(subject);
  const next = { ...values };
  for (const i of inputs) if (wallet ? i.kind === "wallet" : /^\d+$/.test(subject) && /position/i.test(i.name)) next[i.name] = subject;
  return next;
}

/** What was asked, in the person's terms, for the answer card and the desk: "Wallet address 0xf910…4121". */
export function askedOf(inputs: CallInput[], sent: Record<string, string>): string {
  const parts = inputs
    .filter((i) => sent[i.name])
    .map((i) => {
      const v = sent[i.name]!;
      return `${labelOf(i)} ${i.kind === "wallet" ? short(v) : v.length > 140 ? `${v.slice(0, 137)}…` : v}`;
    });
  return parts.join(", ");
}

/**
 * `openOn` is the address hash that opens this drawer. An agent's own page
 * leaves it unset and opens on #call; a page offering several agents gives
 * each drawer its own, so one link opens one drawer.
 *
 * `subject` is the wallet or position the buyer came from checking: it fills
 * the matching input ahead of the connected wallet, which may be another one.
 */
export default function HireDrawer({ offer, openOn, onDone, subject }: { offer: HireOffer; openOn?: string; onDone?: () => void; subject?: string }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("ask");
  const { address, ready, available, connect, connectError, switchChain } = useWallet();
  // Starts from any example the agent's card gives, so a structured task arrives in the form it reads.
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(offer.inputs.filter((i) => i.example).map((i) => [i.name, i.example!])));
  const owned = useOwnedWallets(open ? address : null);

  // The wallet or position the visitor came from checking (`?about=`), ahead of the connected wallet, which may be another one.
  useEffect(() => {
    const about = subject ?? readAbout(window.location.search);
    if (about) setValues((v) => withSubject(offer.inputs, v, about));
  }, [subject, offer.inputs]);

  // A wallet input starts as the connected wallet: the question is usually about your own account.
  useEffect(() => {
    if (!address) return;
    setValues((v) => {
      const next = { ...v };
      for (const i of offer.inputs) if (i.kind === "wallet" && !next[i.name]) next[i.name] = address;
      return next;
    });
  }, [address, offer.inputs]);

  // Required inputs, or for an agent that takes one of several (a wallet or a position), at least one.
  const needed = offer.inputs.filter((i) => i.required);
  const filled = (i: CallInput) => Boolean(values[i.name]?.trim());
  // A wallet or position that cannot be one is caught here, before anybody pays for an answer about it.
  const wrong = (i: CallInput): string | null => {
    const v = values[i.name]?.trim();
    if (!v) return null;
    if (i.kind === "wallet" && !/^0x[0-9a-fA-F]{40}$/.test(v)) return "A wallet address is 0x followed by 40 letters and digits.";
    if (i.kind === "position" && !/^\d{1,12}$/.test(v)) return "A position id is a number, e.g. 7546488.";
    return null;
  };
  const inputsReady =
    !offer.inputs.some(wrong) && (offer.inputs.length === 0 || (needed.length ? needed.every(filled) : offer.blanksOk || offer.inputs.some(filled)));
  // Stable between renders, so the seller is not asked for a price each time.
  const sent = useMemo(
    () => Object.fromEntries(Object.entries(values).filter(([k, v]) => v.trim() && offer.inputs.some((i) => i.name === k)).map(([k, v]) => [k, v.trim()])),
    [values, offer.inputs],
  );
  const about = sent.position ?? sent.wallet ?? sent.address ?? null;

  // Each opening counts once toward the hire funnel (lib/ops/funnel-client).
  useEffect(() => {
    if (open) track("open", offer.tokenId);
  }, [open, offer.tokenId]);

  /*
    How this hire is paid. It opens on the option the button named
    (lib/view/agent): the escrowed job where there is one, which every card
    and Hire button prices, and the paid answer when the link says #answer.
    The other option is one tap away.
  */
  const [mode, setMode] = useState<"escrow" | "call">(offer.escrow ? "escrow" : "call");
  const viaEscrow = Boolean(offer.escrow) && (mode === "escrow" || !offer.x402);
  const viaCall = Boolean(offer.x402) && !viaEscrow;
  const both = Boolean(offer.escrow && offer.x402);
  const budget = offer.escrow ? BigInt(offer.escrow.budget) : null;
  const escrowPrice = budget !== null ? `${formatUnits(budget, 18)} $U` : null;
  const escrowUsd = budget !== null ? dollars(Number(formatUnits(budget, 18))) : null;

  /*
    The ask on screen, and the way to pay the button named. A button that
    says "Hire for $0.01 a job" opens a fresh question on that way, not the
    last answer (R1b rank 5, all nine reviewers: it reopened an earlier
    $0.05 answer, and "Ask again" then picked the $0.05 way). The last answer
    stays a link away on the form; only an ask under way, or one that ended
    unread, opens by itself.
  */
  const [view, setView] = useState<string | null>(null);
  const named = useRef<"escrow" | "call" | null>(null);

  // The address decides: #call opens the flow, #sponsored the free call we pay for, #try the agent's own free answer.
  const tryable = Boolean(offer.escrow?.outside?.tryable || offer.escrow?.tryable);
  useEffect(() => {
    const read = () => {
      const h = window.location.hash;
      if (openOn ? h === openOn : h === "#call" || h === "#hire" || h === "#escrow" || h === "#answer") {
        setOpen(true);
        setStep("ask");
        setView(null);
        // The option the link named, which is the price the button showed; #call and #hire open on the lead.
        const way: "escrow" | "call" = h === "#answer" && offer.x402 ? "call" : h === "#escrow" && offer.escrow ? "escrow" : offer.escrow ? "escrow" : "call";
        named.current = way;
        setMode(way);
      } else if (!openOn && h === "#sponsored" && offer.sponsored) {
        setOpen(true);
        setStep("free");
      } else if (!openOn && h === "#try" && tryable) {
        setOpen(true);
        setStep("ask");
        // Straight to the free try, once the drawer has slid in.
        window.setTimeout(() => {
          const b = document.querySelector<HTMLButtonElement>(".x-hire__try button");
          b?.scrollIntoView({ block: "center", behavior: "smooth" });
          b?.focus({ preventScroll: true });
        }, 360);
      }
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [offer.sponsored, offer.x402, offer.escrow, openOn, tryable]);

  // Reopening finds the last ask to this agent while it is under way or unread; "Ask again" sets it aside.
  const shown = asks.useAsk(view);
  const list = asks.useAsks();
  const prefilled = useRef(new Set<string>());
  useEffect(() => {
    if (!open || view) return;
    const last = asks.latestFor(offer.tokenId);
    if (!last) return;
    if (last.aside) {
      // "Ask again": a fresh question, filled with what the last one asked.
      if (!prefilled.current.has(last.id)) {
        prefilled.current.add(last.id);
        setValues((v) => ({ ...v, ...last.inputs }));
      }
      return;
    }
    const live = last.status === "paying" || last.status === "working";
    if (live || !last.seen) setView(last.id);
  }, [open, view, offer.tokenId]);
  useEffect(() => {
    if (!open || !view) return;
    asks.inView(view, true);
    return () => asks.inView(view, false);
  }, [open, view]);

  const close = useCallback(() => {
    setOpen(false);
    onDone?.();
    if (/^#(call|hire|escrow|answer|sponsored|try)$/.test(window.location.hash) || (openOn && window.location.hash === openOn)) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setStep((s) => (s === "free" || s === "job" ? "ask" : s));
  }, [onDone, openOn]);

  /** Back to the question, with what was asked kept, for a new ask. */
  const again = useCallback(() => {
    if (shown) {
      asks.setAside(shown.id);
      prefilled.current.add(shown.id);
      setValues((v) => ({ ...v, ...shown.inputs }));
      // The way the button named, ahead of the way the last ask was paid.
      const way = named.current ?? shown.rail;
      if (way === "escrow" && offer.escrow) setMode("escrow");
      else if (way === "call" && offer.x402) setMode("call");
    }
    setView(null);
    setStep("ask");
  }, [shown, offer.escrow, offer.x402]);

  // An agent on BNB's SDK often answers a plain message free: the buyer can see its answer before paying.
  const [trying, setTrying] = useState(false);
  const [tried, setTried] = useState<{ free: boolean; answer?: unknown; reason?: string; error?: string; demo?: boolean; sample?: boolean } | null>(null);
  /*
    A visitor with no wallet can still see the work: where everything the
    agent needs is a wallet, the free try reads our demo account, and says so.
  */
  const onDemo = !inputsReady && offer.inputs.length > 0 && offer.inputs.every((i) => i.kind === "wallet" || !i.required);
  /*
    A grid or yield seller on BNB's SDK is tried with a sample task when the
    fields are blank (lib/escrow/task): the fields its paid call needs are not
    needed to see it work.
  */
  const onSample = !inputsReady && !onDemo && Boolean(offer.escrow?.outside?.tryable) && (offer.category === "grid-trading" || offer.category === "yield-optimisation");
  const tryIt = async () => {
    setTrying(true);
    setTried(null);
    track("try", offer.tokenId);
    const demo = !inputsReady && onDemo;
    const inputs = demo ? { ...sent, ...Object.fromEntries(offer.inputs.filter((i) => i.kind === "wallet").map((i) => [i.name, DEMO_ADDRESS])) } : sent;
    try {
      const r = await fetch("/api/try", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tokenId: offer.tokenId, inputs }) });
      const j = await r.json();
      setTried(r.ok ? { ...j.data, demo, sample: !inputsReady && !demo } : { free: false, error: j.error ?? "It could not be asked just now." });
      // On a phone the answer opens below the fold; bring it up.
      requestAnimationFrame(() => document.querySelector(".x-hire__try")?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    } catch {
      setTried({ free: false, error: "It could not be asked just now." });
    } finally {
      setTrying(false);
    }
  };

  // ---- the price, and whether this wallet can pay it -------------------------------------
  const target: CallTarget | null = useMemo(
    () =>
      open && !view && step === "ask" && viaCall && inputsReady && !offer.refuse && offer.x402
        ? { tokenId: offer.tokenId, path: offer.x402.path, method: offer.x402.method, body: offer.x402.body, inputs: sent }
        : null,
    [open, view, step, viaCall, inputsReady, offer.refuse, offer.x402, offer.tokenId, sent],
  );
  const [quote, requote] = useCallQuote(target);
  const req = quote.state === "price" ? quote.req : null;
  const cw = useCallWallet(req, address);
  const er = useEscrowReady(open && viaEscrow ? budget : null, address);
  const [gate, setGate] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => setGate(null), [mode, address, view]);

  const callMain = req ? dollars(Number(human(req.amount))) : null;
  const callToken = quote.state === "price" ? quote.token : null;
  const permit2 = offer.x402?.transferMethod === "permit2" || req?.method === "permit2";
  const needApprove = Boolean(req && req.method === "permit2" && (cw.allowance === null || cw.allowance < req.amount));
  const callShort = Boolean(req && cw.balance !== null && cw.balance < req.amount);
  const escrowShort = budget !== null && er.balance !== null && er.balance < budget;
  const gasShort = er.bnb !== null && er.bnb < GAS_FOR_FIVE + (er.withBnb && er.plan ? er.plan.maxIn : 0n);

  const asked = askedOf(offer.inputs, sent);

  /*
    A free look before paying (lib/hire/precheck): where the agent's job is
    about what one wallet holds, that wallet is read from the chain first, and
    a wallet with nothing for it to read is said before anything is paid.
  */
  const lookAt = open && !view && step === "ask" && !offer.refuse && (viaCall || viaEscrow) && looksAtWallet(offer.category) ? walletOf(offer.inputs, sent)?.toLowerCase() ?? null : null;
  const [looked, setLooked] = useState<{ wallet: string; check: WalletCheck } | null>(null);
  useEffect(() => {
    if (!lookAt) return;
    const hit = LOOKS.get(lookAt);
    if (hit && Date.now() - hit.at < LOOK_MS) {
      setLooked({ wallet: lookAt, check: hit.check });
      return;
    }
    let gone = false;
    const t = window.setTimeout(() => {
      void fetch(`/api/v1/diagnose/${lookAt}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { ok?: boolean; data?: WalletCheck } | null) => {
          // A read that failed says nothing: the person simply pays as before.
          if (!j?.ok || !j.data) return;
          LOOKS.set(lookAt, { at: Date.now(), check: j.data });
          if (!gone) setLooked({ wallet: lookAt, check: j.data });
        })
        .catch(() => undefined);
    }, 500);
    return () => {
      gone = true;
      window.clearTimeout(t);
    };
  }, [lookAt]);
  const look = lookAt && looked?.wallet === lookAt ? preCheck(offer.category, offer.name, looked.check) : null;
  const nothingThere = look?.tone === "empty";
  // The same question, answered within the hour: offered again before it is paid for twice.
  const repeat = !view && inputsReady ? repeatOf(list, offer.tokenId, sent) : null;
  const lastAsk = list.find((a) => a.agentId === offer.tokenId) ?? null;
  const lastDone = lastAsk && !repeat && (lastAsk.status === "answered" || lastAsk.status === "failed" || lastAsk.status === "lost") ? lastAsk : null;

  const payCall = async () => {
    if (!address || !offer.x402) return;
    if (quote.state === "free") {
      // It answered without asking to be paid: the answer is free, and kept like any other.
      const a = asks.start({ rail: "call", agentId: offer.tokenId, agentName: offer.name, category: offer.category, asked, inputs: sent, price: null, usualMs: offer.usualMs ?? null, payer: address, steps: [{ key: "answer", label: "Answered, with nothing to pay", state: "done" }], money: `${offer.name} answered without charging.` });
      asks.patch(a.id, { status: "answered", answer: quote.body, workAt: a.startedAt });
      setView(a.id);
      return;
    }
    if (quote.state !== "price" || !req || !target) return;
    /*
      A price read more than two minutes ago is read again before anything is
      signed, quietly: the first Pay after connecting used to print only "The
      price was more than two minutes old" (R1b rank 55). Only a price that
      went up, or one that could not be read, stops to ask.
    */
    let use = req;
    if (Date.now() - quote.at > 120_000) {
      setBusy("Checking the price");
      setGate(null);
      const fresh = await quoteCall(target).catch(() => null);
      setBusy(null);
      if (!fresh || fresh.kind !== "price" || fresh.unpayable || fresh.req.asset.toLowerCase() !== req.asset.toLowerCase() || fresh.req.amount > req.amount) {
        requote();
        setGate(
          fresh?.kind === "price" && fresh.req.amount > req.amount
            ? `The price is now ${human(fresh.req.amount)} ${symbolOf(fresh.req)}, up from ${quote.token}. Check it, then press again.`
            : "The price could not be read again just now, so nothing was signed. Press again in a moment.",
        );
        return;
      }
      use = fresh.req;
    }
    const usedToken = `${human(use.amount)} ${symbolOf(use)}`;
    const approve = use.method === "permit2" && (cw.allowance === null || cw.allowance < use.amount);
    const a = asks.start({
      rail: "call",
      agentId: offer.tokenId,
      agentName: offer.name,
      category: offer.category,
      asked,
      inputs: sent,
      price: { main: dollars(Number(human(use.amount))), token: usedToken },
      usualMs: offer.usualMs ?? null,
      payer: address,
      steps: callSteps(offer.name, usedToken, approve),
      money: "Nothing has left your wallet yet.",
    });
    setView(a.id);
    void runCall(a.id, target, use, address, approve, offer.name).then(() => {
      if (asks.get(a.id)?.status === "answered") track("paid", offer.tokenId);
    });
  };

  const payEscrow = async (retry?: asks.Ask) => {
    const e = offer.escrow;
    if (!address || !e || budget === null || er.disputeSec === null) return;
    const d = progressOf(e.tokenId);
    /*
      An outside agent is asked for its price again now: an agent on BNB's
      SDK signs a quote that lasts minutes. A price above the one shown is put
      to the buyer before anything is signed.
    */
    if (e.outside && d.id === null) {
      setBusy(`Asking ${offer.name} for its price`);
      setGate(null);
      try {
        const live = await quoteEscrow(e.tokenId, sent);
        if (live.price > budget && d.accepted !== live.price) {
          d.accepted = live.price;
          setGate(`${offer.name}'s price is now ${formatUnits(live.price, 18)} $U. Press again to accept it.`);
          if (retry) setView(null);
          return;
        }
        d.quote = live;
      } catch (err) {
        setGate(plain(err));
        if (retry) setView(null);
        return;
      } finally {
        setBusy(null);
      }
    }
    const cost = d.quote?.price ?? budget;
    const main = dollars(Number(formatUnits(cost, 18)));
    const token = `${formatUnits(cost, 18)} $U`;
    let id: string;
    if (retry) {
      id = retry.id;
      const open = d.id !== null ? `Job #${d.id} is open and not funded; your $U has not left your wallet yet.` : "Nothing has left your wallet yet.";
      asks.patch(id, (a) => ({ status: "paying", error: null, money: open, steps: a.steps.map((s) => (s.state === "failed" ? { ...s, state: "todo" as const, note: null } : s)) }));
    } else {
      const a = asks.start({
        rail: "escrow",
        agentId: offer.tokenId,
        agentName: offer.name,
        category: offer.category,
        asked,
        inputs: sent,
        price: { main, token },
        usualMs: e.outside?.etaSeconds ? e.outside.etaSeconds * 1000 : null,
        payer: address,
        steps: escrowSteps(offer.name, main, er.withBnb && escrowShort, er.disputeSec),
        money: "Nothing has left your wallet yet.",
      });
      id = a.id;
    }
    setView(id);
    void runEscrow(id, { offer: e, subject: about, inputs: sent, address, disputeSec: er.disputeSec, batch: er.batch, withBnb: er.withBnb && escrowShort });
  };

  const doConnect = () => {
    setGate(null);
    void Promise.resolve(connect()).catch(() => undefined);
  };
  const doSwitch = () => {
    setGate(null);
    void Promise.resolve(switchChain()).catch(() => setGate(`Your wallet did not switch. Switch it to ${marketChain.name} in the wallet, then come back.`));
  };

  const title = shown ? offer.name : step === "free" ? "Try it free" : offer.refuse ? "Not available to hire" : `Hire ${offer.name}`;

  let body: ReactNode;
  let foot: ReactNode = null;

  if (offer.refuse) {
    body = (
      <div className="x-hire">
        <p className="x-hire__lede">{offer.refuse}</p>
        <Link href={offer.alternatives} className="x-btn x-btn--primary x-btn--block" onClick={close}>
          See agents that can do this
        </Link>
      </div>
    );
  } else if (shown) {
    // ---- the ask: the payment's steps, the agent at work, then the answer -------------------
    const live = shown.status === "paying" || shown.status === "working";
    const j = shown.job;
    const overdue = shown.rail === "escrow" && j?.status === "FUNDED" && shown.status === "failed" && Boolean(shown.jobId);
    const refunded = shown.rail === "escrow" && (j?.status === "EXPIRED" || j?.status === "REJECTED");
    const canCarryOn = shown.rail === "escrow" && address && er.disputeSec !== null;
    body = (
      <div className="x-hire">
        <AskView
          ask={shown}
          onRetry={shown.rail === "escrow" && canCarryOn ? () => void payEscrow(shown) : again}
          retryLabel={shown.rail === "escrow" && openJob(offer.tokenId) ? `Carry on with job #${openJob(offer.tokenId)}` : "Try again"}
          onAgain={again}
          extra={
            overdue && address ? (
              <Refund jobId={shown.jobId!} address={address} ask={shown} />
            ) : refunded ? (
              <button type="button" className="x-btn x-btn--block" onClick={again}>
                Ask again
              </button>
            ) : null
          }
          rate={
            <>
              {shown.rail === "escrow" && shown.jobId ? (
                <p className="x-hire__sub">
                  Job <span className="x-mono">#{shown.jobId}</span> has{" "}
                  <Link className="x-link" href={`/hires/${shown.jobId}`}>
                    its own page
                  </Link>
                  , to keep or share.
                  {j?.deliverableUrl ? (
                    <>
                      {" "}
                      <a className="x-link" href={j.deliverableUrl} target="_blank" rel="noreferrer">
                        The delivered file
                      </a>
                      .
                    </>
                  ) : null}
                </p>
              ) : null}
              {shown.tx ? <RateAgent tokenId={offer.tokenId} name={offer.name} category={offer.category} hireTx={shown.tx} /> : null}
            </>
          }
        />
        {live ? (
          <p className="x-hire__sub">You can close this. It keeps going, and tells you when {offer.name} answers.</p>
        ) : null}
      </div>
    );
  } else if (step === "free" && offer.sponsored) {
    body = (
      <div className="x-hire">
        <button type="button" className="x-hire__back" onClick={() => setStep("ask")}>
          <ArrowLeft size={14} aria-hidden="true" /> Back to paying it yourself
        </button>
        <SponsoredHire
          tokenId={offer.tokenId}
          name={offer.name}
          price={offer.sponsored.price}
          asks={offer.sponsored.asks}
          checkWith={offer.sponsored.checkWith}
          takesSubject={offer.sponsored.takesSubject}
        />
      </div>
    );
  } else if (step === "job" && offer.job) {
    body = (
      <div className="x-hire">
        <p className="x-hire__lede">A job gives the agent a scoped session on your account for a term you choose. It posts a bond it loses if it falls short of your benchmark.</p>
        {offer.job.can.length ? (
          <>
            <h3 className="x-hire__h">It can</h3>
            <Can items={offer.job.can} />
          </>
        ) : null}
        <h3 className="x-hire__h">It cannot</h3>
        <Can no items={offer.job.cannot} />
        {offer.job.caps.length ? (
          <dl className="x-kv">
            <div>
              <dt>Daily cap</dt>
              <dd>{offer.job.caps.join(", ")}</dd>
            </div>
          </dl>
        ) : null}
      </div>
    );
    foot = (
      <div className="x-hire__nav">
        <button type="button" className="x-btn x-btn--ghost" onClick={() => setStep("ask")}>
          Back
        </button>
        <Link href={offer.job.href} className="x-btn x-btn--primary x-btn--lg">
          Set the terms
        </Link>
      </div>
    );
  } else {
    // ---- the ask screen: the question, what it costs now, how long it takes, one button ----
    const cost = viaEscrow ? escrowUsd : (callMain ?? offer.price.value ?? null);
    const per = viaEscrow ? "a job" : offer.price.unit === "/ job" ? "a job" : offer.price.unit || callMain ? "an answer" : null;
    const usual = viaEscrow
      ? offer.escrow?.outside?.etaSeconds
        ? `About ${Math.max(1, Math.round(offer.escrow.outside.etaSeconds / 60))} min, as its seller quotes`
        : `Within minutes. If it has not delivered in ${DELIVERY_SECONDS / 60} min it cannot be paid, and you take your money back when the job expires, 7 days later`
      : (usualText(offer.usualMs ?? null)?.replace(/^usually/, "Usually") ?? "No paid answer from it timed yet");
    const priceText = viaEscrow
      ? `${escrowUsd}, paid as ${escrowPrice}`
      : quote.state === "price"
        ? `${callMain}, paid as ${callToken}`
        : quote.state === "free"
          ? "Free: it answered without asking to be paid"
          : quote.state === "reading"
            ? "Reading the seller's price now"
            : (offer.price.value ?? offer.price.none ?? "No price published");
    // Before a wallet is known, whether it batches is not known either: the one wording true of every wallet.
    const signs = viaEscrow
      ? !address
        ? WAYS.escrow.signs
        : er.batch
        ? "One confirmation in your wallet; about 0.0001 BNB of gas"
        : "Five transactions, each shown first; about 0.0001 BNB of gas in all"
      : permit2
        ? needApprove || cw.allowance === null
          ? "One approval for exactly the price, then one signature"
          : "One signature. The approval is already in place"
        : "One signature, and no gas";

    body = (
      <div className="x-hire">
        <div className="x-hire__agent">
          <span className="x-hire__art" aria-hidden="true">
            {offer.art}
          </span>
          <span className="x-hire__who">
            <span className="x-hire__name">{offer.name}</span>
            {offer.categoryLabel ? <span className="x-hire__cat">{offer.categoryLabel}</span> : null}
          </span>
          {cost ? (
            <span className="x-hire__cost">
              <strong className="k-num">{cost}</strong>
              {per ? <span>{per}</span> : null}
            </span>
          ) : null}
        </div>
        <p className="x-hire__what">{offer.task}</p>
        {lastDone ? (
          <p className="x-hire__last">
            {lastDone.status === "answered"
              ? `Your last answer from ${offer.name}, ${agoText(Date.now() - (lastDone.endedAt ?? lastDone.startedAt))}.`
              : `Your last ask to ${offer.name}, ${agoText(Date.now() - (lastDone.endedAt ?? lastDone.startedAt))}, got no answer.`}{" "}
            <button type="button" className="x-linkbtn" onClick={() => setView(lastDone.id)}>
              {lastDone.status === "answered" ? "Read it" : "See where its money is"}
            </button>
          </p>
        ) : null}

        {offer.inputs.length ? (
          <fieldset className="x-hire__inputs">
            <legend className="x-hire__q">{askFor(offer.inputs)}</legend>
            {offer.inputs.map((i) => (
              <label key={i.name} className="x-field">
                <span className="x-field__l">
                  {labelOf(i)}
                  {i.required ? "" : " (optional)"}
                </span>
                {i.example && i.example.length > 60 ? (
                  <textarea
                    className="x-input x-mono x-input--area"
                    value={values[i.name] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [i.name]: e.target.value }))}
                    rows={4}
                    spellCheck={false}
                  />
                ) : (
                  <input
                    className="x-input x-mono"
                    value={values[i.name] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [i.name]: e.target.value }))}
                    placeholder={i.kind === "wallet" ? "0x…" : i.kind === "position" ? "e.g. 7546488" : ""}
                    inputMode={i.kind === "position" ? "numeric" : undefined}
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={wrong(i) ? true : undefined}
                  />
                )}
                {i.kind === "wallet" && address && owned.length ? (
                  // The person's other wallets, one tap each: a passkey wallet an agent acts in is often the one with the money.
                  <span className="x-hire__mine">
                    {[{ address: address.toLowerCase(), label: "Your wallet", who: [] as string[] }, ...owned].map((w) => (
                      <button
                        key={w.address}
                        type="button"
                        className="k-chip"
                        aria-pressed={values[i.name]?.toLowerCase() === w.address}
                        onClick={() => setValues((v) => ({ ...v, [i.name]: w.address }))}
                        title={w.address}
                      >
                        {w.label}
                        {w.who.length ? <span className="x-hire__sub"> ({w.who.join(", ")})</span> : null}
                      </button>
                    ))}
                  </span>
                ) : null}
                {i.kind === "wallet" && !address && available && !filled(i) ? (
                  <span className="x-hire__sub">
                    <button type="button" className="x-linkbtn" onClick={doConnect}>
                      Connect your wallet
                    </button>{" "}
                    to fill this in, or paste any wallet address.
                  </span>
                ) : null}
                {i.description ? <span className="x-hire__sub">{i.description}</span> : null}
                {wrong(i) ? <span className="x-hire__bad">{wrong(i)}</span> : null}
              </label>
            ))}
            {needed.length === 0 && offer.inputs.length > 1 && !offer.blanksOk ? <p className="x-hire__sub">Fill in one of these.</p> : null}
          </fieldset>
        ) : null}

        {look ? (
          look.tone === "empty" ? (
            <p className="k-note k-note--warn x-hire__look" role="status">
              <span>
                {look.text} <span className="x-hire__src">Read free from BNB Smart Chain just now.</span>
              </span>
            </p>
          ) : (
            <p className="x-hire__sub x-hire__look--ok">
              <Check size={14} strokeWidth={2.5} aria-hidden="true" /> {look.text}
            </p>
          )
        ) : null}
        {repeat ? (
          <p className="k-note x-hire__look" role="status">
            <span>
              You asked {offer.name} this exact question {agoText(Date.now() - (repeat.endedAt ?? repeat.startedAt))}, and it answered.{" "}
              <button type="button" className="x-linkbtn" onClick={() => setView(repeat.id)}>
                Read that answer
              </button>
            </span>
          </p>
        ) : null}

        {tryable ? (
          <div className="x-hire__try">
            <div className="x-hire__try-row">
              <button type="button" className="x-btn" onClick={() => void tryIt()} disabled={trying || (!inputsReady && !onDemo && !onSample)}>
                {trying ? "Asking it…" : inputsReady ? "Try it free" : onDemo ? "Try it free on our demo wallet" : onSample ? "Try it free on a sample task" : "Fill in the fields to try it free"}
              </button>
              <span className="x-hire__sub">It runs on the agent&apos;s own server. Nothing is paid or signed.</span>
            </div>
            {tried ? (
              tried.free ? (
                <AnswerView answer={tried.answer} title={tried.demo ? "Its free answer, about our demo wallet" : tried.sample ? "Its free answer, to a sample task" : "Its free answer"} limit={4000} />
              ) : (
                <p className="x-hire__sub">{tried.reason ?? tried.error}</p>
              )
            ) : null}
          </div>
        ) : null}

        {offer.sponsored ? (
          <div className="x-hire__free">
            <Gift size={18} aria-hidden="true" />
            <div>
              <p className="x-hire__free-t">Try it free, we pay</p>
              <p className="x-hire__free-p">Mandate pays for this call from its own wallet. No wallet needed. A few a day.</p>
            </div>
            <button type="button" className="x-btn x-btn--sm" onClick={() => setStep("free")}>
              Try free
            </button>
          </div>
        ) : null}

        {both ? (
          <fieldset className="x-hire__modes">
            <legend className="x-hire__h x-hire__h--sm">How you pay</legend>
            <label className={mode === "call" ? "x-hire__mode x-hire__mode--on" : "x-hire__mode"}>
              <input type="radio" name={`pay-${offer.tokenId}`} value="call" checked={mode === "call"} onChange={() => setMode("call")} />
              <span>
                <span className="x-hire__mode-t">
                  {offer.price.value ?? "Its price"} an answer, {WAYS.call.short}
                  {offer.price.exact && offer.price.exact !== offer.price.value ? <span className="x-hire__mode-tok"> {offer.price.exact}</span> : null}
                </span>
                <span className="x-hire__mode-d">{WAYS.call.how}</span>
              </span>
            </label>
            <label className={mode === "escrow" ? "x-hire__mode x-hire__mode--on" : "x-hire__mode"}>
              <input type="radio" name={`pay-${offer.tokenId}`} value="escrow" checked={mode === "escrow"} onChange={() => setMode("escrow")} />
              <span>
                <span className="x-hire__mode-t">
                  {escrowUsd} a job, {WAYS.escrow.short}
                  <span className="x-hire__mode-tok"> {escrowPrice}</span>
                </span>
                <span className="x-hire__mode-d">{WAYS.escrow.how}</span>
              </span>
            </label>
            {offer.price.value && escrowUsd && offer.price.value !== escrowUsd ? <p className="x-hire__sub">{WAYS.prices}</p> : null}
          </fieldset>
        ) : null}

        {viaCall || viaEscrow ? (
          <dl className="k-ask__facts">
            <div>
              <dt>Price now</dt>
              <dd>{priceText}</dd>
            </div>
            <div>
              <dt>{viaEscrow ? "Delivers" : "Answers"}</dt>
              <dd>{usual}</dd>
            </div>
            <div>
              <dt>You sign</dt>
              <dd>{signs}</dd>
            </div>
          </dl>
        ) : null}

        {viaCall && offer.x402 ? (
          <details className="k-ask__scope">
            <summary>It answers this once, for exactly the price. It can&apos;t move anything else.</summary>
            <h3 className="x-hire__h">It can</h3>
            <Can items={[`Move exactly ${callToken ?? offer.price.exact ?? offer.price.value ?? "the price"} from your wallet to ${short(offer.x402.payTo)}, once`, "Send you its answer"]} />
            <h3 className="x-hire__h">It cannot</h3>
            <Can no items={["Move any other funds", "Act for you after this call", "Charge you again without a new signature"]} />
            <p className="k-small">
              Public: like the payment on chain, this hire and the wallet that paid are listed on{" "}
              <Link className="k-link" href="/record">
                our record
              </Link>
              .
            </p>
            <dl className="x-kv">
              <div>
                <dt>Expires</dt>
                <dd>Within 10 minutes of signing, and it can be spent once</dd>
              </div>
              <div>
                <dt>Transfer</dt>
                <dd className="x-mono">{permit2 ? "Permit2" : "EIP-3009 authorisation"}</dd>
              </div>
              <div>
                <dt>Asset</dt>
                <dd className="x-mono">
                  {offer.x402.assetName ? `${offer.x402.assetName} ` : ""}
                  {offer.x402.asset}
                </dd>
              </div>
              <div>
                <dt>Pays to</dt>
                <dd className="x-mono">{offer.x402.payTo}</dd>
              </div>
              <div>
                <dt>Network</dt>
                <dd>{network(offer.x402.network)}</dd>
              </div>
            </dl>
          </details>
        ) : null}

        {viaEscrow && offer.escrow ? (
          <details className="k-ask__scope">
            <summary>Your {escrowPrice} waits in BNB Chain&apos;s escrow, not with the agent or us, until it delivers.</summary>
            <h3 className="x-hire__h">It can</h3>
            <Can items={[`Receive exactly ${escrowPrice} from the escrow, once it delivers and the dispute window passes`, "Send you its answer"]} />
            <h3 className="x-hire__h">It cannot</h3>
            <Can no items={["Move any other funds", "Keep the budget if it does not deliver in time: you take it back", "Act for you after this job"]} />
            <p className="k-small">
              Public: like the payment on chain, this hire and the wallet that paid are listed on{" "}
              <Link className="k-link" href="/record">
                our record
              </Link>
              .
            </p>
            <dl className="x-kv">
              <div>
                <dt>Paid to</dt>
                <dd className="x-mono" title={offer.escrow.provider}>
                  {short(offer.escrow.provider)}, after the dispute window
                </dd>
              </div>
              <div>
                <dt>Token</dt>
                <dd>
                  $U, a dollar stablecoin on BNB Chain (<span className="x-mono">{short(ESCROW_TOKEN)}</span>): you approve exactly the price, never more.{" "}
                  <Link className="k-link" href="/help#tokens">
                    How to get $U
                  </Link>
                </dd>
              </div>
            </dl>
          </details>
        ) : null}

        {/* What stands between the person and paying, said where they will read it. */}
        {viaCall && quote.state === "refused" ? <p className="x-hire__bad" role="alert">{quote.why}</p> : null}
        {viaCall && quote.state === "price" && quote.unpayable ? <p className="x-hire__bad">We cannot settle this one for you, because {quote.unpayable}.</p> : null}
        {viaCall && callShort && req ? (
          <p className="x-hire__bad">
            This wallet holds {human(cw.balance!)} {callToken?.split(" ").pop()} and the answer costs {callToken}.{" "}
            <a className="x-link" href={`https://pancakeswap.finance/swap?chain=bsc&outputCurrency=${req.asset}`} target="_blank" rel="noreferrer">
              Get it on PancakeSwap
            </a>
            , or{" "}
            <a className="x-link" href="/help#tokens">
              other ways to get it
            </a>
            .
          </p>
        ) : null}
        {viaEscrow && address && escrowShort && !er.withBnb ? (
          <div className="x-escrow__short">
            <p className="x-hire__bad">
              This wallet holds {Number(Number(formatUnits(er.balance!, 18)).toFixed(4))} $U; the job needs {formatUnits(budget!, 18)}.
            </p>
            <button type="button" className="x-btn x-btn--sm" onClick={() => er.setWithBnb(true)} disabled={er.bnb !== null && er.bnb < GAS_FOR_FIVE}>
              Pay the difference in BNB
            </button>
            <p className="x-hire__sub">
              PancakeSwap swaps exactly the $U the job is short of, for at most 2% over its price, {er.batch ? "in the same confirmation as the job" : "as one more signature before the job"}. Unused BNB comes straight back.{" "}
              <a className="x-link" href={`https://pancakeswap.finance/swap?chain=bsc&outputCurrency=${ESCROW_TOKEN}`} target="_blank" rel="noreferrer">
                Or get $U on PancakeSwap yourself
              </a>
            </p>
          </div>
        ) : null}
        {viaEscrow && er.withBnb && er.plan ? (
          <p className="x-hire__sub">
            About {fmtBnb(er.plan.quote, 6)} BNB, at most {fmtBnb(er.plan.maxIn, 6)}, buys the {formatUnits(er.plan.need, 18)} $U this wallet is short of. Unused BNB comes straight back.{" "}
            <button type="button" className="x-linkbtn" onClick={() => er.setWithBnb(false)}>
              Pay in $U instead
            </button>
          </p>
        ) : null}
        {viaEscrow && er.planError ? <p className="x-hire__bad" role="alert">{er.planError}</p> : null}
        {viaEscrow && address && gasShort ? (
          <p className="x-hire__bad">
            This wallet holds {fmtBnb(er.bnb!, 5)} BNB.{" "}
            {er.withBnb && er.plan ? `The swap takes up to ${fmtBnb(er.plan.maxIn, 6)} BNB, plus about 0.0001 BNB of gas` : "About 0.0001 BNB of gas covers the job"}; add a little BNB on BNB Smart Chain first.
          </p>
        ) : null}
        {(viaCall || viaEscrow) && !available ? (
          <div className="x-hire__sub">
            <p>There is no wallet in this browser. On a phone, open this page in your wallet app:</p>
            <OpenInWallet label="" />
          </div>
        ) : null}

        {offer.job && (offer.x402 || offer.escrow) ? (
          <p className="x-hire__alt">
            Want it to run a strategy with your capital instead?{" "}
            <Link className="x-link" href={offer.job.href}>
              Hire it for a job
            </Link>
          </p>
        ) : null}
      </div>
    );

    /*
      One button, saying what happens next and for how much, or exactly what
      is missing: it read "Fill in what it needs to hire it", disabled, with
      nothing to say which field (13 Dec).
    */
    const badOne = offer.inputs.find((i) => wrong(i));
    const missingOne = needed.find((i) => !filled(i));
    let label: string;
    let act: (() => void) | null = null;
    // What is missing is the person's own wallet: the button connects it (R1b rank 37), and the field fills from it.
    const walletMissing = !address && available && !badOne && (missingOne ? missingOne.kind === "wallet" : offer.inputs.some((i) => i.kind === "wallet") && !offer.inputs.some(filled));
    if (!inputsReady && walletMissing) {
      label = "Connect your wallet";
      act = doConnect;
    } else if (!inputsReady) {
      label = badOne ? `Check the ${labelOf(badOne).toLowerCase()}` : missingOne ? `Add the ${labelOf(missingOne).toLowerCase()} to continue` : "Fill in one of the fields to continue";
    } else if (!viaCall && !viaEscrow) {
      label = offer.job ? "See the terms" : "Not available to hire";
      act = offer.job ? () => setStep("job") : null;
    } else if (busy) {
      label = `${busy}…`;
    } else if (!available) {
      label = "A wallet is needed to pay";
    } else if (!address) {
      label = "Connect your wallet to ask";
      act = doConnect;
    } else if (!ready) {
      label = `Switch to ${marketChain.name}`;
      act = doSwitch;
    } else if (viaCall) {
      if (quote.state === "idle" || quote.state === "reading") label = "Reading the price…";
      else if (quote.state === "refused") {
        label = "Read the price again";
        act = requote;
      }
      else if (quote.state === "free") {
        label = "Ask, free";
        act = () => void payCall();
      } else if (quote.unpayable) label = "It cannot be paid from here";
      else if (callShort) label = `Add ${callToken?.split(" ").pop()} to ask`;
      else if (!cw.read) label = "Reading your balance…";
      else {
        label = nothingThere ? `Pay ${callMain} anyway` : repeat ? `Pay ${callMain} to ask again` : `Pay ${callMain} and ask`;
        act = () => void payCall();
      }
    } else {
      if (er.disputeSec === null || er.balance === null) label = "Reading the escrow…";
      else if (escrowShort && !er.withBnb) label = `Add $U, or pay the difference in BNB`;
      else if (er.withBnb && !er.plan) label = er.planError ? "PancakeSwap's price could not be read" : "Reading PancakeSwap's price…";
      else if (gasShort) label = "Add a little BNB for gas";
      else {
        const then = nothingThere ? "anyway" : repeat ? "to ask again" : "and ask";
        label = er.withBnb && escrowShort ? `Swap, put ${escrowUsd} in escrow ${then}` : `Put ${escrowUsd} in escrow ${then}`;
        act = () => void payEscrow();
      }
    }
    foot = (
      <>
        <button type="button" className={`x-btn x-btn--primary x-btn--block x-btn--lg${busy ? " x-btn--busy" : ""}`} onClick={act ?? undefined} disabled={!act} aria-busy={busy ? true : undefined}>
          {label}
        </button>
        {gate ? (
          <p className="x-hire__bad" role="alert">
            {gate}
          </p>
        ) : null}
        {connectError && !address ? (
          <p className="x-hire__bad" role="alert">
            {connectError}
          </p>
        ) : null}
      </>
    );
  }

  return (
    <Drawer
      open={open}
      onClose={close}
      title={title}
      footer={
        <>
          {foot}
          <NeedHelp compact />
        </>
      }
    >
      {body}
    </Drawer>
  );
}

/** Taking back the money of a job past its deadline: the kernel pays it to the wallet that funded it. */
function Refund({ jobId, address, ask }: { jobId: string; address: string; ask: asks.Ask }) {
  const [state, setState] = useState<"idle" | "sending" | "failed">("idle");
  return (
    <>
      <button
        type="button"
        className="x-btn x-btn--primary x-btn--block"
        disabled={state === "sending"}
        onClick={() => {
          setState("sending");
          claimEscrowRefund(address as `0x${string}`, jobId).then(
            (tx) => {
              setState("idle");
              asks.step(ask.id, "payout", "done", { label: "Refund claimed", tx });
              asks.patch(ask.id, { money: `Refund sent. Your ${ask.price?.main ?? "budget"} is on its way back to your wallet.` });
              watchJob(ask.id, jobId, { outside: Boolean(ask.job?.outside), disputeSec: ask.job?.disputeSec ?? null });
            },
            () => setState("failed"),
          );
        }}
      >
        {state === "sending" ? "Claiming your refund…" : `Take back your ${ask.price?.main ?? "money"}`}
      </button>
      {state === "failed" ? (
        <p className="x-hire__bad" role="alert">
          The refund was not sent, and nothing moved. Try again, or claim it from your desk.
        </p>
      ) : null}
    </>
  );
}
