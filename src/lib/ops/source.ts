/**
 * Where a visit came from, filed one way on the server (lib/ops/arrivals) and
 * in the browser (lib/ops/funnel-client): an ad's utm tags first, then the
 * referring site, then direct. Pure, so both ends agree and tests can say so.
 */

const clean = (v: string | string[] | null | undefined) => (Array.isArray(v) ? v[0] : v)?.toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 40) || null;

export function sourceOf(sp: Record<string, string | string[] | undefined>, referer: string | null, host: string): string {
  const src = clean(sp.utm_source);
  if (src) return [src, clean(sp.utm_medium), clean(sp.utm_campaign), clean(sp.utm_content)].filter(Boolean).join("/");
  if (referer) {
    try {
      const r = new URL(referer).host.replace(/^www\./, "");
      if (r && r !== host.replace(/^www\./, "")) return r === "t.co" ? "x.com" : r;
      return "internal";
    } catch {
      /* fall through */
    }
  }
  return "direct";
}

/**
 * The page a visit landed on, grouped so a count stays a handful of rows:
 * "/agents/344123" and "/agents/198999" are both "/agents/*". Plain
 * characters only, like a source, so a crafted address files as nothing odd.
 */
export function landingPath(pathname: string): string {
  const parts = pathname
    .split(/[?#]/)[0]!
    .split("/")
    .map((p) => p.toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 30))
    .filter(Boolean);
  if (!parts.length) return "/";
  return `/${parts[0]}${parts.length > 1 ? "/*" : ""}`;
}

/** Weeks since Monday 5 Jan 1970, in UTC: the same number for every day of one Monday-to-Sunday week. */
export function weekIndex(ms: number): number {
  return Math.floor((ms - Date.UTC(1970, 0, 5)) / (7 * 86_400_000));
}
