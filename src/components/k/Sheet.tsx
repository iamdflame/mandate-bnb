"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * A popover on a desktop and a bottom sheet on a phone, that behaves like a
 * dialog: a close button, a backdrop that closes it, Escape, the page held
 * still behind it, focus kept inside while open and returned to its button
 * after. The /agents filters were a sheet with none of these: no way to close
 * it but finding the button again under it (13 Dec).
 *
 * Built on <details>, so with no JavaScript it still opens and closes, and
 * its contents (the filters are links) work as before.
 */
export default function Sheet({ label, summary, summaryClassName, className, panelClassName, children }: { label: string; summary: ReactNode; summaryClassName?: string; className?: string; panelClassName?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    const d = ref.current;
    if (!d?.open) return;
    d.open = false;
    d.querySelector<HTMLElement>("summary")?.focus();
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const phone = () => window.matchMedia("(max-width: 640px)").matches;
    let saved = "";
    const onToggle = () => {
      if (d.open) {
        if (phone()) {
          saved = document.documentElement.style.overflow;
          document.documentElement.style.overflow = "hidden";
        }
        requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("a, button, input, [tabindex]:not([tabindex='-1'])")?.focus({ preventScroll: true }));
      } else {
        document.documentElement.style.overflow = saved;
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (!d.open) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      // Tab stays inside the open panel on a phone, where the sheet covers the page.
      if (e.key === "Tab" && phone() && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>("a, button, input, [tabindex]:not([tabindex='-1'])")];
        if (!items.length) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    // A click outside the panel and its button closes it, as a backdrop would.
    const onDown = (e: PointerEvent) => {
      if (d.open && !d.contains(e.target as Node)) d.open = false;
    };
    d.addEventListener("toggle", onToggle);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      d.removeEventListener("toggle", onToggle);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      document.documentElement.style.overflow = saved;
    };
  }, [close]);

  return (
    <details ref={ref} className={`k-dlg${className ? ` ${className}` : ""}`}>
      <summary className={summaryClassName}>{summary}</summary>
      {/* The backdrop, on a phone only (styles/system.css): a tap on it closes the sheet. */}
      <span className="k-dlg__scrim" aria-hidden="true" onClick={close} />
      <div ref={panel} className={`k-dlg__panel${panelClassName ? ` ${panelClassName}` : ""}`} role="dialog" aria-label={label}>
        <div className="k-dlg__head">
          <span className="k-dlg__t">{label}</span>
          <button type="button" className="k-btn k-btn--sm k-btn--ghost k-dlg__x" onClick={close} aria-label={`Close ${label.toLowerCase()}`}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </details>
  );
}
