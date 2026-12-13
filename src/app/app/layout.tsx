import "@/styles/app.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import AppFrame from "@/components/app/AppFrame";
import { HIDE_VALUES_SCRIPT } from "@/components/app/HideValues";
import { IDENTITY_COOKIE, parseIdentityCookie } from "@/lib/identity/resolve";

export const metadata: Metadata = {
  title: { default: "Your desk | Mandate", template: "%s | Mandate" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#101211" };

/**
 * The signed-in app, at /app: its own frame (components/app/AppFrame), apart
 * from the public site's shell. The hint cookie (lib/identity) tells the
 * server who a returning person is, so their address and the sections'
 * skeletons are painted at once, never a logged-out gate; the sidebar's width
 * is remembered the same way, so nothing moves on load.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const initial = parseIdentityCookie(jar.get(IDENTITY_COOKIE)?.value ?? null);
  const sb = jar.get("ap_sb")?.value ?? "";
  const collapsed = sb === "c";
  const width = /^\d{3}$/.test(sb) ? Math.min(320, Math.max(200, Number(sb))) : 248;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: HIDE_VALUES_SCRIPT }} />
      <AppFrame initial={initial} collapsed={collapsed} width={width}>
        {children}
      </AppFrame>
    </>
  );
}
