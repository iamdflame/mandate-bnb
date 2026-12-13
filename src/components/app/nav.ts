import { Activity, Bot, Inbox, LayoutDashboard, Settings, ShieldCheck, Store, Wallet, type LucideIcon } from "lucide-react";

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
  /** Shown in the phone's bottom bar (five at most). */
  phone?: boolean;
  /** Outside the app: the public market. */
  out?: boolean;
}

export const APP_PLACES: AppPlace[] = [
  { href: "/app", label: "Desk", icon: LayoutDashboard, phone: true },
  { href: "/app/needs", label: "Needs you", icon: Inbox, phone: true },
  { href: "/app/agents", label: "Agents", icon: Bot, phone: true },
  { href: "/app/activity", label: "Activity", icon: Activity, phone: true },
  { href: "/app/funds", label: "Funds", icon: Wallet },
  { href: "/app/permissions", label: "Permissions", icon: ShieldCheck },
];

export const APP_MARKET: AppPlace = { href: "/agents", label: "Market", icon: Store, phone: true, out: true };
export const APP_SETTINGS: AppPlace = { href: "/app/settings", label: "Settings", icon: Settings };

/** The place a path is in: the longest href that prefixes it. */
export function placeOf(path: string): AppPlace | null {
  const all = [...APP_PLACES, APP_SETTINGS];
  return all.filter((p) => path === p.href || path.startsWith(`${p.href}/`)).sort((a, b) => b.href.length - a.href.length)[0] ?? null;
}
