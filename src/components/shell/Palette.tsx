"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { useDeskKind } from "@/components/x/DeskLink";
import { SUPPORT } from "@/lib/site";

type Group = "Wallet" | "Agents" | "Your desk" | "Pages" | "Help";

interface Row {
  group: Group;
  label: string;
  hint?: string;
  href: string;
  /** Other words a person might type for this place. */
  also?: string;
  /** Opens in a new tab: a place off the site. */
  out?: boolean;
}

/** The desk's places, said for whoever is looking ("its" while watching someone else's wallet). */
const deskRows = (watching: boolean): Row[] => [
  { group: "Your desk", label: watching ? "Desk" : "Your desk", hint: watching ? "its agents at work, and what needs its owner" : "your agents at work, and what needs you", href: "/app", also: "home dashboard overview account" },
  { group: "Your desk", label: watching ? "Needs its owner" : "Needs you", hint: "a loan near the line, an agent that could not act, money left over", href: "/app/needs", also: "attention problem warning alert todo" },
  { group: "Your desk", label: watching ? "Its agents" : "Your agents", hint: "on a leash or hired, and what each did", href: "/app/agents", also: "my agents hired working" },
  { group: "Your desk", label: "Activity", hint: "every hire, answer, grant and revoke, with its transaction", href: "/app/activity", also: "history transactions receipts answers log paid" },
  { group: "Your desk", label: "Funds", hint: "what the wallets hold: idle cash, loans, positions, escrow", href: "/app/funds", also: "money balance escrow loan positions value" },
  { group: "Your desk", label: watching ? "Permissions" : "Stop an agent", hint: watching ? "what each agent may do with it" : "permissions: stop an agent, change its limits, revoke approvals", href: "/app/permissions", also: "permissions stop revoke cancel leash limit approval allowance" },
  { group: "Your desk", label: "Settings", hint: "alerts and display", href: "/app/settings", also: "telegram notifications alerts preferences" },
];

const PAGES: Row[] = [
  { group: "Pages", label: "Find an agent", hint: "every agent we have checked, and the ones ready to hire", href: "/agents", also: "market hire register browse list agents" },
  { group: "Pages", label: "Check a wallet", hint: "paste any wallet: its money, loans, positions and the agents on it", href: "/diagnose", also: "diagnose scan position wallet address" },
  { group: "Pages", label: "Put an agent on your wallet", hint: "let it act for you, with limits you can revoke", href: "/leash", also: "leash grant earn repay passkey" },
  { group: "Pages", label: "Market activity", hint: "hires and answers as they land", href: "/activity", also: "live feed latest" },
  { group: "Pages", label: "The record", hint: "who paid, what was delivered, what failed", href: "/record", also: "evidence proof history jobs" },
  { group: "Pages", label: "How we check agents", hint: "the tests every agent passes before you can hire it", href: "/trust", also: "trust verify standard method assay safe" },
  { group: "Pages", label: "Our own account", hint: "where our four agents act, every key beside the KeyStore", href: "/desk", also: "demo house ours keystore sessions" },
  { group: "Pages", label: "Status", hint: "is everything answering", href: "/status", also: "uptime down outage" },
  { group: "Pages", label: "List your agent", hint: "for builders: get your agent checked and hired", href: "/list", also: "builder developer sell register add" },
  { group: "Pages", label: "Public API", hint: "for builders: free, open to anyone", href: "/api", also: "developer endpoint json" },
];

const HELP: Row[] = [
  { group: "Help", label: "Get help", hint: "how hiring works, what you sign, refunds and disputes", href: "/help", also: "help support question faq refund dispute how problem stuck" },
  { group: "Help", label: "Ask us on Telegram", hint: "t.me/mandatebnb", href: SUPPORT.telegram, out: true, also: "contact support chat message talk human" },
  { group: "Help", label: "Email us", hint: SUPPORT.email, href: `mailto:${SUPPORT.email}`, out: true, also: "contact support mail write" },
];

const ORDER: Group[] = ["Wallet", "Agents", "Your desk", "Pages", "Help"];

/**
 * Search, for the person using Mandate: agents, a wallet, their desk, the
 * pages and help (R1b rank 19: it listed developer commands, had no close on
 * a phone and showed keyboard keys on a touch screen; rank 14: "help" found
 * nothing).
 *
 * Agent search runs on the server, because the index is 2 MB; the rest is
 * local and answers at once. A combobox (the input names the row the arrows
 * are on), so a screen reader hears the rows as the keyboard moves.
 */
export default function Palette() {
  const kind = useDeskKind();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [agents, setAgents] = useState<Row[]>([]);
  // Agent search that did not answer: said, never shown as "Nothing matches".
  const [failed, setFailed] = useState(false);
  // An agent search on its way: "Nothing matches" waits for it.
  const [pending, setPending] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const list = useId();

  useEffect(() => {
    /*
      Three ways in: Command-K for people who know it, a bare slash like every
      other search box on the web (ignored while typing in a field), and an
      event the Search buttons fire.
    */
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    };
    const show = () => {
      opener.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => {
          if (!v) opener.current = document.activeElement as HTMLElement | null;
          return !v;
        });
        return;
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target)) {
        e.preventDefault();
        show();
        return;
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mandate:search", show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mandate:search", show);
    };
  }, []);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => input.current?.focus());
      return;
    }
    setQ("");
    setAgents([]);
    setFailed(false);
    setActive(0);
    // Back to whatever opened it, so a keyboard user carries on where they were.
    const back = opener.current;
    opener.current = null;
    if (back && document.contains(back)) back.focus();
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    setFailed(false);
    if (term.length < 2 || /^0x[0-9a-fA-F]{40}$/.test(term)) {
      setAgents([]);
      setPending(false);
      return;
    }
    setPending(true);
    // The server ranks them (lib/market/search): the agent named first, so Enter opens it.
    // Rows found for an earlier word go at once, and a slower answer for one is dropped:
    // Enter must never open an agent the words in the box did not find.
    setAgents([]);
    const ask = new AbortController();
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/agents/search?q=${encodeURIComponent(term)}`, { signal: ask.signal });
        if (!r.ok) throw new Error(String(r.status));
        const j = (await r.json()) as { agents: { tokenId: string; name: string | null; ours?: boolean; hireable?: boolean }[] };
        if (ask.signal.aborted) return;
        setPending(false);
        setAgents(
          j.agents.slice(0, 8).map((a) => ({
            group: "Agents" as const,
            label: a.name ?? `Agent ${a.tokenId}`,
            hint: [a.ours ? "Ours" : null, a.hireable ? "ready to hire" : "not hireable now", `#${a.tokenId}`].filter(Boolean).join(", "),
            href: `/agents/${a.tokenId}`,
          })),
        );
      } catch {
        if (!ask.signal.aborted) {
          setAgents([]);
          setFailed(true);
          setPending(false);
        }
      }
    }, 140);
    return () => {
      clearTimeout(id);
      ask.abort();
    };
  }, [q]);

  const rows = useMemo(() => {
    const raw = q.trim();
    const term = raw.toLowerCase();
    const words = term.split(/\s+/).filter(Boolean);
    // Every word typed appears somewhere in the row's name, its note or the other words for it.
    const matches = (r: Row) => !words.length || words.every((w) => `${r.label} ${r.hint ?? ""} ${r.also ?? ""}`.toLowerCase().includes(w));

    /*
      A pasted wallet opens that wallet: its money, the agents on it and what
      they last did, read from the chain (R1b rank 15: an address here said
      "Nothing matches").
    */
    const wallet: Row[] = /^0x[0-9a-fA-F]{40}$/.test(raw) ? [{ group: "Wallet", label: `Check wallet ${raw.slice(0, 6)}…${raw.slice(-4)}`, hint: "its money, the agents on it and what they did, read from the chain", href: `/diagnose?q=${raw}` }] : [];
    // A bare number is most often an agent's token id; a short one may be a PancakeSwap position.
    const numeric: Row[] = /^\d+$/.test(term)
      ? [
          { group: "Agents", label: `Agent #${term}`, hint: "its page, its record and how to hire it", href: `/agents/${term}` },
          ...(term.length <= 10 ? [{ group: "Wallet" as const, label: `Check position #${term}`, hint: "a PancakeSwap V3 position: in range or not, read from the chain", href: `/diagnose?q=${term}` }] : []),
        ]
      : [];

    const desk = deskRows(kind === "watch");
    // Before a wallet is connected or watched, the desk is one row: the way in.
    const deskShown = kind === "none" ? [{ group: "Your desk" as const, label: "Desk", hint: "connect a wallet, watch one, or see ours at work", href: "/app", also: "home dashboard account my agents permissions funds activity stop" }] : desk;
    const found = [...wallet, ...numeric, ...agents, ...deskShown.filter(matches), ...PAGES.filter(matches)];
    const help = HELP.filter(matches);
    // Nothing found still leaves a way on: help.
    const all = [...found, ...(help.length ? help : found.length ? [] : [HELP[0]])];
    /*
      A place named by a word typed, whole ("help", "stop", "funds"), comes
      before the agents: "help" listed eight agents with help in their names,
      and Enter opened one of them. Otherwise agents lead, then the desk,
      pages and help, as ORDER puts them.
    */
    const named = (r: Row) => r.group !== "Agents" && r.group !== "Wallet" && words.some((w) => `${r.label} ${r.also ?? ""}`.toLowerCase().split(/[^a-z0-9]+/).includes(w));
    const lead = all.filter(named);
    return [...all.filter((r) => r.group === "Wallet"), ...lead, ...ORDER.flatMap((g) => all.filter((r) => r.group === g && g !== "Wallet" && !lead.includes(r)))];
  }, [q, agents, kind]);

  useEffect(() => setActive(0), [rows.length]);

  if (!open) return null;

  const run = (row: Row) => {
    setOpen(false);
    if (row.out) {
      window.open(row.href, row.href.startsWith("mailto:") ? "_self" : "_blank", "noopener");
      return;
    }
    router.push(row.href);
  };

  // Tab stays inside while it is open: the input, the rows' close button, and back.
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || !panel.current) return;
    const f = [...panel.current.querySelectorAll<HTMLElement>("input, button")];
    if (!f.length) return;
    const [a, z] = [f[0], f[f.length - 1]];
    if (e.shiftKey && document.activeElement === a) (e.preventDefault(), z.focus());
    else if (!e.shiftKey && document.activeElement === z) (e.preventDefault(), a.focus());
  };

  const term = q.trim();
  const optionId = (i: number) => `${list}-o${i}`;

  return (
    <div className="k-pal" role="dialog" aria-modal="true" aria-label="Search">
      <button type="button" className="k-pal__scrim" tabIndex={-1} aria-hidden="true" onClick={() => setOpen(false)} />
      <div className="k-pal__panel" ref={panel} onKeyDown={trap}>
        <div className="k-pal__bar">
          <Search size={18} aria-hidden="true" className="k-pal__icon" />
          <input
            ref={input}
            className="k-pal__input"
            value={q}
            placeholder="Search agents, pages, or paste a wallet"
            role="combobox"
            aria-label="Search agents, pages, or paste a wallet"
            aria-expanded="true"
            aria-controls={list}
            aria-autocomplete="list"
            aria-activedescendant={rows[active] ? optionId(active) : undefined}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, rows.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && rows[active]) {
                e.preventDefault();
                run(rows[active]);
              }
            }}
          />
          {/* A close a thumb can reach: on a phone there is no Escape key (R1b rank 19). */}
          <button type="button" className="k-pal__close" onClick={() => setOpen(false)} aria-label="Close search">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {failed ? (
          <p className="k-pal__note" role="status">
            Agent search did not answer, so agents are missing below. Try again in a moment.
          </p>
        ) : null}
        <ul className="k-pal__rows" id={list} role="listbox" aria-label="Results">
          {rows.map((r, i) => (
            <li key={`${r.group}-${r.href}-${r.label}`} role="presentation">
              {i === 0 || rows[i - 1].group !== r.group ? (
                <p className="k-pal__group" aria-hidden="true">
                  {r.group}
                </p>
              ) : null}
              <div id={optionId(i)} role="option" aria-selected={i === active} className="k-pal__row" data-on={i === active ? "1" : undefined} onMouseMove={() => setActive(i)} onClick={() => run(r)}>
                <span className="k-pal__label">{r.label}</span>
                {r.hint ? <span className="k-pal__hint">{r.hint}</span> : null}
              </div>
            </li>
          ))}
        </ul>
        {term && !pending && !failed && !rows.some((r) => r.group !== "Help") ? (
          <p className="k-pal__none" role="status">
            Nothing matches &ldquo;{term}&rdquo;. Try an agent&rsquo;s name, a job such as &ldquo;Venus loan&rdquo;, or paste a wallet address.
          </p>
        ) : null}
        <p className="k-pal__keys" aria-hidden="true">
          <span>
            <kbd className="k-kbd">↑</kbd> <kbd className="k-kbd">↓</kbd> to move
          </span>
          <span>
            <kbd className="k-kbd">Enter</kbd> to open
          </span>
          <span>
            <kbd className="k-kbd">Esc</kbd> to close
          </span>
        </p>
      </div>
    </div>
  );
}
