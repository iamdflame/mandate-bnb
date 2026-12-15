import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import MotionRoot from "@/components/k/MotionRoot";
import { Analytics } from "@vercel/analytics/next";
import Palette from "@/components/shell/Palette";
import { MENU_EARLY_SCRIPT, MOTION_SCRIPT, WALLET_BACK_SCRIPT } from "@/components/app/prepaint";
import Landing from "@/components/x/Landing";
import { SITE } from "@/lib/site";
import "./tokens.css";
import "./globals.css";
import "./theme.css";
import "./market.css";
import "@/styles/system.css";
import "@/styles/bridge.css";
import "@/styles/bridge-m.css";
import "@/styles/shell.css";
import "@/styles/characters.css";
import "@/styles/agents.css";
import "@/styles/home.css";
import "@/styles/pages.css";
import "@/styles/market.css";
import "@/styles/agent.css";

/*
  The brand's three faces, self-hosted from ./fonts rather than fetched at
  build time: the build used to pull fonts from Google and that fetch timed
  out often enough to fail deploys. Each is a Latin subset of the variable
  font, made by pyftsubset (see tools/brand/README.md), under the OFL.

    Instrument Sans   display: the wordmark, headings, figures that lead
    Inter             text: everything read
    JetBrains Mono    addresses and hashes, nothing else
*/
const display = localFont({ src: "./fonts/InstrumentSans.woff2", variable: "--font-display", weight: "400 700", display: "swap" });
const sans = localFont({ src: "./fonts/Inter.woff2", variable: "--font-sans", weight: "100 900", display: "swap" });
// Not preloaded: mono is for hashes and code, rarely above the fold, and its 38 KB would queue ahead of the page.
const mono = localFont({ src: "./fonts/JetBrainsMono.woff2", variable: "--font-mono", weight: "100 800", display: "swap", preload: false });

/*
  Titles are per route; this is the template and the fallback.

  Deliberately free of a headline count. Every figure on this site is read at
  request time because the registry moved by 1,600 entries in a day while a
  hardcoded number sat here claiming otherwise, and a stale number in a
  <meta> tag is exactly the unverifiable assertion this product objects to.
*/
export const metadata: Metadata = {
  // Every relative link preview and canonical URL resolves against our own address.
  metadataBase: new URL(SITE),
  title: {
    default: "MANDATE | BNB Smart Chain Agent Marketplace",
    template: "%s",
  },
  // What every agent offered for hire has done, which is true of each one (the hire law), not that each passed a check (13 Dec).
  description:
    "The BNB Chain agent marketplace where every agent for hire answered our call in the last day, with a price you can pay, and can only take what you sign.",
  applicationName: "MANDATE",
  openGraph: {
    title: "MANDATE | BNB Smart Chain Agent Marketplace",
    description: "Every agent for hire answered our call in the last day, and can only take what you sign.",
    type: "website",
    siteName: "MANDATE",
  },
  twitter: { card: "summary_large_image" },
};

/**
 * One ground, in both schemes.
 *
 * The product is struck metal on an anvil; there is no light variant of that,
 * and offering one would put the funnel's blanks on white where they read as
 * missing data rather than as the finding.
 */
export const viewport: Viewport = {
  /* The whole product is one dark ground now, so the browser chrome matches it. */
  themeColor: "#0b0d0e",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // The font variables must land on <html>, not <body>: tokens.css consumes
  // them at :root, and a var() reference to a property defined further down
  // the tree is invalid at that point, which silently drops the page to the
  // browser's default face.
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* A visitor who closed the Set and Earn strip does not see it flash back on the next page (components/x/CampaignStrip). */}
        <script dangerouslySetInnerHTML={{ __html: `try{if(sessionStorage.getItem("strip:set-and-earn")==="off")document.documentElement.dataset.strip="off"}catch(e){}` }} />
        {/* A wallet connected here before: the header's stand-in shows it coming back from the first paint, never "Connect wallet" (components/x/WalletComingBack). */}
        <script dangerouslySetInnerHTML={{ __html: WALLET_BACK_SCRIPT + MOTION_SCRIPT + MENU_EARLY_SCRIPT }} />
      </head>
      <body>
        <MotionRoot>{children}</MotionRoot>
        {/* ⌘K, mounted once. It renders nothing until it is opened. */}
        <Palette />
        {/* Where this visit came from, noted once for the hire funnel. Renders nothing. */}
        <Landing />
        {/* Page views only, no cookies: how many people reach each step, for launch. */}
        <Analytics />
      </body>
    </html>
  );
}
