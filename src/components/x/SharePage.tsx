"use client";

import { useEffect, useState } from "react";
import { Check, Share2 } from "lucide-react";

const SITE = "https://www.mandatemarkets.com";

/**
 * Shares a page. On a phone, its own share sheet; elsewhere the link is copied
 * and X and Telegram are offered beside it. Each link carries where it was
 * shared (utm_source x, telegram, copied or share), so the visits a share
 * brings are counted by source with the rest (lib/ops/source).
 */
export default function SharePage({ path, text }: { path: string; text: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = (source: string) => `${SITE}${path}?utm_source=${source}&utm_medium=share`;

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2400);
    return () => clearTimeout(t);
  }, [copied]);

  const share = async () => {
    const phone = typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;
    if (phone) {
      // Closing the sheet rejects; that is the visitor's choice, not an error.
      await navigator.share({ title: text, text, url: link("share") }).catch(() => undefined);
      return;
    }
    setOpen(true);
    const ok = await navigator.clipboard?.writeText(link("copied")).then(() => true, () => false);
    setCopied(Boolean(ok));
  };

  return (
    <>
      <button type="button" className="k-link x-cmp--link" onClick={share} aria-expanded={open}>
        {copied ? <Check size={15} aria-hidden="true" /> : <Share2 size={15} aria-hidden="true" />}
        {copied ? "Link copied" : "Share"}
      </button>
      <span className="k-sr" role="status">
        {copied ? "The link to this page is copied." : ""}
      </span>
      {open ? (
        <>
          <a className="k-link" href={`https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link("x"))}`} target="_blank" rel="noreferrer">
            Post on X
          </a>
          <a className="k-link" href={`https://t.me/share/url?url=${encodeURIComponent(link("telegram"))}&text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
            Send on Telegram
          </a>
        </>
      ) : null}
    </>
  );
}
