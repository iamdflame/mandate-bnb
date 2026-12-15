import { Activity, Bot, CircleHelp, House, Inbox, LayoutDashboard, ScanSearch, Settings, ShieldCheck, Store, Wallet, type LucideIcon } from "lucide-react";

/**
 * The app's places, once, for the sidebar, the phone bar and the top bar's
 * title. Seven in the sidebar, the shape the best signed-in products share:
 * where you stand, what needs you, the agents, what happened, your money, what
 * you allowed, and your settings; the market is one step away.
 */
export interface AppPlace {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown in the phone's bottom bar (four, then More). */
  phone?: boolean;
  /** What it is for, in the phone's More sheet. */
  note?: string;
  /** Outside the app: the public market. */
  out?: boolean;
}

export const APP_PLACES: AppPlace[] = [
  { href: "/app", label: "Desk", icon: LayoutDashboard, phone: true },
  { href: "/app/needs", label: "Needs you", icon: Inbox, phone: true },
  { href: "/app/agents", label: "Agents", icon: Bot, phone: true },
  { href: "/app/activity", label: "Activity", icon: Activity, phone: true },
  { href: "/app/funds", label: "Funds", icon: Wallet, note: "What the wallets hold: idle cash, loans, positions, escrow" },
  { href: "/app/permissions", label: "Permissions", icon: ShieldCheck, note: "Stop an agent, change its limits, revoke approvals" },
];

export const APP_MARKET: AppPlace = { href: "/agents", label: "Market", icon: Store, out: true, note: "Find an agent and hire it" };
export const APP_SETTINGS: AppPlace = { href: "/app/settings", label: "Settings", icon: Settings, note: "Alerts and display" };
/** Help, from the desk itself (R1b rank 14: the desk had none). */
export const APP_HELP: AppPlace = { href: "/help", label: "Get help", icon: CircleHelp, out: true, note: "How hiring works, refunds, disputes, and how to reach us" };

/**
 * The phone's More sheet: every place the four tabs leave out, Permissions
 * first, because stopping an agent must never need search (R1b rank 21).
 */
export const PHONE_MORE: AppPlace[] = [
  APP_PLACES.find((p) => p.href === "/app/permissions")!,
  APP_PLACES.find((p) => p.href === "/app/funds")!,
  APP_SETTINGS,
  APP_MARKET,
  { href: "/diagnose", label: "Check a wallet", icon: ScanSearch, out: true, note: "Paste any wallet: its money and the agents on it" },
  APP_HELP,
  { href: "/", label: "Mandate home", icon: House, out: true, note: "The front page: our agents, live" },
];

/** The place a path is in: the longest href that prefixes it. */
export function placeOf(path: string): AppPlace | null {
  const all = [...APP_PLACES, APP_SETTINGS];
  return all.filter((p) => path === p.href || path.startsWith(`${p.href}/`)).sort((a, b) => b.href.length - a.href.length)[0] ?? null;
}
