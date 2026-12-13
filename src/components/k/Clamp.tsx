"use client";

import { useEffect, useRef, useState } from "react";

/**
 * An agent's words, clamped to a few lines with an ellipsis, and a button to
 * read all of them. Nothing is cut or rewritten: the whole text is in the page
 * and the clamp is CSS (bridge.css), so the button shows only when the lines
 * actually overflow. /ask used to cut answers mid-word, with no ellipsis and
 * no way to read the rest ("...would cost more g", 13 Dec).
 */
export default function Clamp({ text, lines = 3, className }: { text: string; lines?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const el = ref.current;
    // Measured only while clamped: open, it no longer overflows, and the button must stay to close it.
    if (!el || open) return;
    const check = () => setOver(el.scrollHeight - el.clientHeight > 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, lines, open]);
  return (
    <span className={className ? `k-clamp ${className}` : "k-clamp"}>
      <span ref={ref} className="k-clamp__t" data-open={open ? "1" : undefined} style={{ ["--lines" as string]: lines }}>
        {text}
      </span>
      {over || open ? (
        <button type="button" className="k-clamp__more" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Show less" : "Read all"}
        </button>
      ) : null}
    </span>
  );
}
