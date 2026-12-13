"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A bar that appears only once the thing it repeats has scrolled away.
 *
 * The agent page's phone bar sat over the hero's own Hire buttons on load,
 * so the first screen showed the same action twice and hid one of them
 * (13 Dec). It now waits until `after` (a selector) has left the top of the
 * window, and goes again when the reader scrolls back up to it. Without
 * IntersectionObserver it simply shows.
 */
export default function RevealAfter({ after, className, children }: { after: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target = document.querySelector(after);
    if (!target || !("IntersectionObserver" in window)) {
      el.dataset.shown = "1";
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e) return;
        // Shown once the target is above the window, not while it is still below it.
        el.dataset.shown = !e.isIntersecting && e.boundingClientRect.bottom <= 0 ? "1" : "0";
      },
      { threshold: 0 },
    );
    io.observe(target);
    return () => io.disconnect();
  }, [after]);
  return (
    <div ref={ref} className={className} data-shown="0">
      {children}
    </div>
  );
}
