"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis, Eye, EyeOff, PanelLeftClose, PanelLeftOpen, Plus, Search, X } from "lucide-react";
import { Mark } from "@/components/x/Brand";
import PasskeyHost from "@/components/x/PasskeySlot";
import AskSlot from "@/components/hire/AskSlot";
import { IdentityProvider, useIdentity } from "@/lib/identity/useIdentity";
import type { Identity } from "@/lib/identity/resolve";
import { APP_HELP, APP_MARKET, APP_PLACES, APP_SETTINGS, PHONE_MORE, placeOf } from "./nav";
import { HideValuesProvider, useHideValues } from "./HideValues";
import { MotionProvider } from "./Motion";
import WalletChip from "./WalletChip";
import { AppDataProvider, useAppData } from "./AppData";

const SB_MIN = 200;
const SB_MAX = 320;

function writeSidebarCookie(v: string) {
  try {
    document.cookie = `ap_sb=${v}; Path=/app; Max-Age=31536000; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`;
  } catch {
    /* the sidebar still works, it just forgets */
  }
}

/** A place's name for whoever is looking: "Needs you" is "Needs its owner" on a wallet being watched. */
const labelOf = (label: string, watching: boolean) => (watching && label === "Needs you" ? "Needs its owner" : label);

function Sidebar({ collapsed, onToggle, onResize, width }: { collapsed: boolean; onToggle: () => void; onResize: (w: number) => void; width: number }) {
  const path = usePathname() ?? "/app";
  const here = placeOf(path);
  const data = useAppData();
  // Watching someone else's wallet, its places are said in the third person, as the desk says them (R1b rank 28).
  const watching = useIdentity().kind === "watch";
  const drag = useRef<{ x: number; w: number } | null>(null);

  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const side = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    drag.current = { x: e.clientX, w: side.width };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag.current) return;
    onResize(Math.round(Math.min(SB_MAX, Math.max(SB_MIN, drag.current.w + e.clientX - drag.current.x))));
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const side = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().width;
    if (e.key === "ArrowLeft") onResize(Math.max(SB_MIN, Math.round(side) - 16));
    if (e.key === "ArrowRight") onResize(Math.min(SB_MAX, Math.round(side) + 16));
  };

  return (
    <aside className="ap-side" aria-label="Your app">
      {/* The mark goes home, as it does on every page of the site; the desk is the first place below it. */}
      <Link href="/" className="ap-side__brand" aria-label="Mandate home">
        <Mark size={26} />
        <span className="ap-side__word">Mandate</span>
      </Link>
      <nav className="ap-nav" aria-label="Sections">
        {APP_PLACES.map((p) => {
          const Icon = p.icon;
          const count = p.href === "/app/needs" ? data.needs.length : 0;
          return (
            <Link key={p.href} href={p.href} className="ap-link" aria-current={here?.href === p.href ? "page" : undefined} data-badge={count ? "1" : undefined} title={collapsed ? labelOf(p.label, watching) : undefined}>
              <Icon size={18} aria-hidden="true" />
              <span className="ap-link__t">{labelOf(p.label, watching)}</span>
              {count ? (
                <span className="ap-badge" aria-label={`${count} ${watching ? "need its owner" : "need you"}`}>
                  {count}
                </span>
              ) : null}
            </Link>
          );
        })}
        <Link href={APP_MARKET.href} className="ap-link" title={collapsed ? "Market" : undefined}>
          <APP_MARKET.icon size={18} aria-hidden="true" />
          <span className="ap-link__t">Market</span>
        </Link>
      </nav>
      {data.agents.length ? (
        <>
          <p className="ap-nav__h">{watching ? "Its agents" : "Your agents"}</p>
          <div className="ap-pins">
            {data.agents.slice(0, 8).map((a) => (
              <Link key={a.ref} href={`/app/agents/${encodeURIComponent(a.ref)}`} className="ap-pin">
                <span className="ap-link__t">{a.name}</span>
                {/* Its state in words as well as colour (R1b rank 50): the dot alone said nothing to a screen reader or to colour-blind eyes. */}
                <span className="ap-pin__word">{a.poseWord}</span>
                <span className="ap-pin__state" data-pose={a.pose} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </>
      ) : null}
      <div className="ap-side__foot">
        <Link href={APP_HELP.href} className="ap-link" title={collapsed ? APP_HELP.label : undefined}>
          <APP_HELP.icon size={18} aria-hidden="true" />
          <span className="ap-link__t">{APP_HELP.label}</span>
        </Link>
        <Link href={APP_SETTINGS.href} className="ap-link" aria-current={here?.href === APP_SETTINGS.href ? "page" : undefined} title={collapsed ? "Settings" : undefined}>
          <APP_SETTINGS.icon size={18} aria-hidden="true" />
          <span className="ap-link__t">Settings</span>
        </Link>
        <button type="button" className="ap-link ap-collapse" onClick={onToggle} aria-label={collapsed ? "Open the sidebar" : "Collapse the sidebar"} title="Ctrl \">
          {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
          <span className="ap-link__t">Collapse</span>
        </button>
      </div>
      {!collapsed ? (
        <button type="button" className="ap-resize" role="separator" aria-orientation="vertical" aria-label="Resize the sidebar" aria-valuemin={SB_MIN} aria-valuemax={SB_MAX} aria-valuenow={width} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onKeyDown={onKey} />
      ) : null}
    </aside>
  );
}

function TopBar() {
  const path = usePathname() ?? "/app";
  const here = placeOf(path);
  const watching = useIdentity().kind === "watch";
  const { hidden, toggle } = useHideValues();
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), []);
  return (
    <header className="ap-top">
      <p className="ap-top__title">{labelOf(here?.label ?? "Desk", watching)}</p>
      {/* Named by its word, the rest for a screen reader; the shortcut is a property (WCAG 2.5.3). */}
      <button type="button" className="ap-top__search" onClick={() => window.dispatchEvent(new Event("mandate:search"))} aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}>
        <Search size={16} aria-hidden="true" />
        <span className="ap-top__search-t">
          Search<span className="k-sr"> agents, places and actions</span>
        </span>
        <kbd className="k-kbd ap-top__kbd" aria-hidden="true">
          {mac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>
      <button type="button" className="ap-icon-btn" onClick={toggle} aria-pressed={hidden} aria-label={hidden ? "Show values" : "Hide values"} title={hidden ? "Show values" : "Hide values"}>
        {hidden ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
      <Link href="/agents" className="k-btn k-btn--sm k-btn--primary" aria-label="Hire an agent">
        <Plus size={16} aria-hidden="true" />
        <span className="ap-top__hire-t">Hire an agent</span>
      </Link>
      <WalletChip />
    </header>
  );
}

function PhoneBar() {
  const path = usePathname() ?? "/app";
  const here = placeOf(path);
  const data = useAppData();
  const watching = useIdentity().kind === "watch";
  const [more, setMore] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  // Four places in thumb reach; everything else, Permissions first, one tap away under More (R1b rank 21).
  const tabs = APP_PLACES.filter((p) => p.phone);
  const inMore = PHONE_MORE.some((p) => !p.out && here?.href === p.href);

  useEffect(() => setMore(false), [path]);
  useEffect(() => {
    if (!more) return;
    sheet.current?.querySelector<HTMLElement>("a, button")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMore(false);
        opener.current?.focus();
      }
      if (e.key === "Tab" && sheet.current) {
        const f = [...sheet.current.querySelectorAll<HTMLElement>("a, button")];
        if (!f.length) return;
        const [a, z] = [f[0], f[f.length - 1]];
        if (e.shiftKey && document.activeElement === a) (e.preventDefault(), z.focus());
        else if (!e.shiftKey && document.activeElement === z) (e.preventDefault(), a.focus());
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [more]);

  return (
    <>
      <nav className="ap-phonebar" aria-label="Sections">
        {tabs.map((p) => {
          const Icon = p.icon;
          const count = p.href === "/app/needs" ? data.needs.length : 0;
          return (
            <Link key={p.href} href={p.href} className="ap-tab" aria-current={here?.href === p.href ? "page" : undefined}>
              <Icon size={20} aria-hidden="true" />
              <span>{p.label === "Needs you" ? "Needs" : p.label}</span>
              {count ? (
                <span className="ap-badge" aria-label={`${count} ${watching ? "need its owner" : "need you"}`}>
                  {count}
                </span>
              ) : null}
            </Link>
          );
        })}
        <button ref={opener} type="button" className="ap-tab" aria-haspopup="dialog" aria-expanded={more} aria-current={inMore ? "page" : undefined} onClick={() => setMore((v) => !v)}>
          <Ellipsis size={20} aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>
      {more ? (
        <div className="ap-sheet" role="dialog" aria-modal="true" aria-label="More places">
          <button type="button" className="ap-sheet__scrim" tabIndex={-1} aria-hidden="true" onClick={() => setMore(false)} />
          <div className="ap-sheet__sheet" ref={sheet}>
            <div className="ap-sheet__head">
              <p className="ap-sheet__t">More</p>
              <button type="button" className="ap-icon-btn" onClick={() => (setMore(false), opener.current?.focus())} aria-label="Close">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <ul className="ap-sheet__list" role="list">
              {PHONE_MORE.map((p) => {
                const Icon = p.icon;
                const label = p.href === "/app/permissions" && !watching ? "Stop or change an agent" : p.label;
                return (
                  <li key={p.href}>
                    <Link href={p.href} className="ap-sheet__row" aria-current={!p.out && here?.href === p.href ? "page" : undefined} onClick={() => setMore(false)}>
                      <Icon size={20} aria-hidden="true" />
                      <span className="ap-sheet__txt">
                        <span className="ap-sheet__label">{label}</span>
                        {p.note ? <span className="ap-sheet__note">{p.href === "/app/permissions" && !watching ? "Permissions: each agent's limits, and the revoke" : p.note}</span> : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}

/**
 * The signed-in app's frame: a sidebar a shade dimmer than the work, a top
 * bar (title, search, hide values, Hire an agent, the wallet), and on a phone
 * a floating bar of five in thumb reach. Who the person is comes from
 * lib/identity, once for the whole app; what needs them and their agents
 * from AppData, once for the sidebar, the phone bar and every section.
 */
export default function AppFrame({ initial, collapsed: initialCollapsed, width: initialWidth, children }: { initial: Identity; collapsed: boolean; width: number; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [width, setWidth] = useState(initialWidth);

  const toggle = useCallback(() => {
    setCollapsed((c) => {
      writeSidebarCookie(c ? String(width) : "c");
      return !c;
    });
  }, [width]);
  const resize = useCallback((w: number) => {
    setWidth(w);
    writeSidebarCookie(String(w));
  }, []);

  // Ctrl or Cmd + \ folds the sidebar, as Notion and Linear do.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <IdentityProvider initial={initial}>
      <HideValuesProvider>
        <MotionProvider>
        <AppDataProvider>
          <div className="ap-frame" data-collapsed={collapsed ? "1" : "0"} style={{ ["--ap-sb" as string]: collapsed ? undefined : `${width}px` }}>
            <a className="ap-skip" href="#app-main">
              Skip to content
            </a>
            <Sidebar collapsed={collapsed} onToggle={toggle} onResize={resize} width={width} />
            <div className="ap-body">
              <TopBar />
              <main id="app-main" className="ap-main" tabIndex={-1}>
                {children}
              </main>
            </div>
            <PhoneBar />
            <PasskeyHost />
            <AskSlot />
          </div>
        </AppDataProvider>
        </MotionProvider>
      </HideValuesProvider>
    </IdentityProvider>
  );
}
