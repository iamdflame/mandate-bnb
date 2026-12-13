"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Hide every money figure in the app with one tap, for a screen someone else
 * can see (Jupiter's eye). Remembered in this browser; a line of script in
 * the app's layout sets the attribute before first paint, so a hidden figure
 * never flashes.
 */
const KEY = "mandate:hide-values";
export const HIDE_VALUES_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(KEY)})==="1")document.documentElement.setAttribute("data-hide-values","")}catch(e){}`;

const Ctx = createContext<{ hidden: boolean; toggle: () => void }>({ hidden: false, toggle: () => undefined });

export function HideValuesProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(document.documentElement.hasAttribute("data-hide-values")), []);
  const toggle = useCallback(() => {
    setHidden((h) => {
      const next = !h;
      try {
        if (next) localStorage.setItem(KEY, "1");
        else localStorage.removeItem(KEY);
      } catch {
        /* the toggle still works for this visit */
      }
      document.documentElement.toggleAttribute("data-hide-values", next);
      return next;
    });
  }, []);
  return <Ctx.Provider value={{ hidden, toggle }}>{children}</Ctx.Provider>;
}

export const useHideValues = () => useContext(Ctx);

/** A money figure that hides with the eye: dots on screen, "hidden" to a screen reader. */
export function Val({ children, className }: { children: ReactNode; className?: string }) {
  const { hidden } = useHideValues();
  return hidden ? (
    <span className={`ap-val${className ? ` ${className}` : ""}`} aria-label="hidden">
      ••••
    </span>
  ) : (
    <span className={`ap-val${className ? ` ${className}` : ""}`}>{children}</span>
  );
}
