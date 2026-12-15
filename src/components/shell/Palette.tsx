"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSignedIn } from "@/components/x/DeskLink";

interface Row {
  kind: "route" | "agent" | "mandate" | "command";
  label: string;
  hint?: string;
  href?: string;
  copy?: string;
}

const ROUTES: Row[] = [
  { kind: "route", label: "Your desk", hint: "your agents at work, and what needs you", href: "/app" },
  { kind: "route", label: "Needs you", hint: "a loan near the line, an agent that could not act", href: "/app/needs" },
  { kind: "route", label: "Your agents", hint: "on your leash or hired by you", href: "/app/agents" },
  { kind: "route", label: "Your funds", hint: "loans, positions and idle cash, read from the chain", href: "/app/funds" },
  { kind: "route", label: "Your permissions", hint: "what each agent may do, and the revoke", href: "/app/permissions" },
  { kind: "route", label: "The register", hint: "every agent we have read", href: "/agents" },
  { kind: "route", label: "Our agents, live", hint: "their turns as they land", href: "/activity" },
  { kind: "route", label: "Our account", hint: "every key on the demo account, beside the KeyStore", href: "/desk" },
  { kind: "route", label: "Evidence", hint: "including what went against us", href: "/evidence" },
  { kind: "route", label: "The method", hint: "the six tests and their weights", href: "/assay" },
  { kind: "route", label: "Public API", hint: "free, unauthenticated, open to competitors", href: "/api" },
  { kind: "route", label: "Restatement", hint: "we measured our own agents wrong", href: "/evidence/restatement" },
  { kind: "route", label: "The bench", hint: "assay any agent, live", href: "/bench" },
  { kind: "route", label: "List your agent", hint: "how to climb a rung", href: "/list" },
];

const COMMANDS: Row[] = [
  { kind: "command", label: "npx mandate-verify --mandate 0 --chain 56 --deployment v1", hint: "re-derive a settlement", copy: "npx mandate-verify --mandate 0 --chain 56 --deployment v1" },
  { kind: "command", label: "npm run assay -- <tokenId>", hint: "the six tests, locally", copy: "npm run assay -- 153776" },
  { kind: "command", label: "npm run sybil -- <tokenId>", hint: "the reputation autopsy", copy: "npm run sybil -- 153776" },
  { kind: "command", label: "npm run prove-session", hint: "attack the session scope", copy: "npm run prove-session" },
  { kind: "command", label: "npm run scope-audit", hint: "granted ⊆ proven, audited", copy: "npm run scope-audit" },
];

/**
 * ⌘K across agents, mandates and commands.
 *
 * A register of three hundred thousand rows needs an address bar, not a menu.
 * Agent search runs on the server because the index is 2 MB and shipping it to
 * every visitor to support a text box would cost more than the feature is
 * worth; routes and commands are local and answer instantly.
 */
export default function Palette() {
  const signedIn = useSignedIn();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [agents, setAgents] = useState<Row[]>([]);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    /*
      Three ways in: Command-K for people who know it, a bare slash like every
      other search box on the web (ignored while typing in a field), and an
      event the Search button in the navigation fires.
    */
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
        return;
      }
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target)) {
        e.preventDefault();
        setOpen(true);
        return;
      }
      if (e.key === "Escape") setOpen(false);
    };
    const asked = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mandate:search", asked);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mandate:search", asked);
    };
  }, []);

  useEffect(() => {
    if (open) requestAnimationFrame(() => input.current?.focus());
    else {
      setQ("");
      setAgents([]);
      setActive(0);
    }
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setAgents([]);
      return;
    }
    // The server ranks them (lib/market/search): the agent named first, so Enter opens it.
    // Rows found for an earlier word go at once, and a slower answer for one is dropped:
    // Enter must never open an agent the words in the box did not find.
    setAgents([]);
    const ask = new AbortController();
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/agents/search?q=${encodeURIComponent(term)}`, { signal: ask.signal });
        const j = (await r.json()) as {
          agents: { tokenId: string; name: string | null; ours?: boolean; hireable?: boolean }[];
        };
        if (ask.signal.aborted) return;
        setAgents(
          j.agents.slice(0, 8).map((a) => ({
            kind: "agent" as const,
            label: a.name ?? `Agent ${a.tokenId}`,
            hint: [a.ours ? "Ours" : null, a.hireable ? "ready to hire" : null, `#${a.tokenId}`].filter(Boolean).join(", "),
            href: `/agents/${a.tokenId}`,
          })),
        );
      } catch {
        if (!ask.signal.aborted) setAgents([]);
      }
    }, 140);
    return () => {
      clearTimeout(id);
      ask.abort();
    };
  }, [q]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const matches = (r: Row) =>
      !term || r.label.toLowerCase().includes(term) || (r.hint ?? "").toLowerCase().includes(term);

    /*
      A pasted wallet opens that wallet: its money, the agents on it and what
      they last did, read from the chain (R1b rank 15: an address here said
      "Nothing matches"). A bare number may also be a PancakeSwap position.
    */
    const raw = q.trim();
    const wallet: Row[] = /^0x[0-9a-fA-F]{40}$/.test(raw) ? [{ kind: "route", label: `Check wallet ${raw.slice(0, 6)}…${raw.slice(-4)}`, hint: "its money, the agents on it and what they did, read from the chain", href: `/diagnose?q=${raw}` }] : [];
    // A bare number is a token id, a mandate id or a position, and each is worth offering.
    const numeric: Row[] = /^\d+$/.test(term)
      ? [
          { kind: "agent", label: `Agent ${term}`, hint: "open the certificate", href: `/agent/${term}` },
          ...(term.length <= 10 ? [{ kind: "route" as const, label: `Check position #${term}`, hint: "a PancakeSwap V3 position: in range or not, read from the chain", href: `/diagnose?q=${term}` }] : []),
          { kind: "mandate", label: `Mandate ${term}`, hint: "open the ledger", href: `/mandate/${term}` },
        ]
      : [];

    // The app's own places are offered once you are signed in, as the navigation offers them.
    const routes = ROUTES.filter((r) => signedIn || !r.href?.startsWith("/app"));
    return [...wallet, ...numeric, ...agents, ...routes.filter(matches), ...COMMANDS.filter(matches)];
  }, [q, agents, signedIn]);

  useEffect(() => setActive(0), [rows.length]);

  if (!open) return null;

  const run = (row: Row) => {
    if (row.href) {
      router.push(row.href);
      setOpen(false);
      return;
    }
    if (row.copy) {
      navigator.clipboard?.writeText(row.copy).catch(() => {});
      setOpen(false);
    }
  };

  return (
    <div className="pal" role="dialog" aria-modal="true" aria-label="Command palette">
      <button className="pal__scrim" aria-label="Close" onClick={() => setOpen(false)} />
      <div className="pal__panel">
        <input
          ref={input}
          className="pal__input num"
          value={q}
          placeholder="agent, mandate, route or command"
          aria-label="Search"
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
        <ul className="pal__rows">
          {rows.length === 0 ? (
            <li className="pal__none mark-label">Nothing matches.</li>
          ) : (
            rows.map((r, i) => (
              <li key={`${r.kind}-${r.label}-${i}`}>
                <button
                  className="pal__row"
                  data-on={i === active ? "1" : undefined}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => run(r)}
                >
                  <span className="pal__kind mark-label">{r.kind}</span>
                  <span className="pal__label">{r.label}</span>
                  <span className="pal__hint mark-label">{r.hint}</span>
                </button>
              </li>
            ))
          )}
        </ul>
        <p className="pal__foot mark-label">
          <span>↑↓ move</span>
          <span>⏎ open or copy</span>
          <span>esc close</span>
        </p>
      </div>
    </div>
  );
}
