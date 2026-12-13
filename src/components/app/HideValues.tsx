"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { HIDE_VALUES_KEY as KEY } from "./prepaint";

/**
 * Hide every money figure in the app with one tap, for a screen someone else
 * can see (Jupiter's eye). Remembered in this browser; a line of script in
 * the app's layout sets the attribute before first paint, so a hidden figure
 * never flashes.
 */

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

/** The one mask for a hidden figure, everywhere in the app, scenes included. */
export const MASK = "••••";

/** An amount of money inside a sentence: "$0.057", "0.1 USDT", "0.002 BNB" (a price such as "BNB 453" is not anyone's money, and stays). */
const MONEY = /(?:-?\$\s?\d[\d,]*(?:\.\d+)?)|(?:\b\d[\d,]*(?:\.\d+)?\s?(?:(?:idle|more|of)\s)?(?:USDT|USDC|WBNB|BNB|USD1|\$U)(?![A-Za-z]))/g;

/** Hides the amounts in a sentence when values are hidden, with the same mask as every figure; the words stay. */
export function maskMoney(text: string): string {
  return text.replace(MONEY, MASK);
}

/** A figure an agent recorded to many places reads at four significant digits (0.064775720916622458 reads 0.06478); its words stay its own. */
export function tidyFigures(text: string): string {
  return text.replace(/\d+\.\d{7,}/g, (n) => {
    const v = Number(n);
    return Number.isFinite(v) ? String(Number(v.toPrecision(4))) : n;
  });
}

/** How the app says a recorded sentence now: its long figures tidied, and its amounts masked while values are hidden. */
export function useMask(): (text: string) => string {
  const { hidden } = useHideValues();
  return useCallback((text: string) => {
    const tidy = tidyFigures(text);
    return hidden ? maskMoney(tidy) : tidy;
  }, [hidden]);
}

/** A money figure that hides with the eye: dots on screen, "hidden" to a screen reader. */
export function Val({ children, className }: { children: ReactNode; className?: string }) {
  const { hidden } = useHideValues();
  return hidden ? (
    <span className={`ap-val ap-val--hidden${className ? ` ${className}` : ""}`} role="img" aria-label="Hidden">
      {MASK}
    </span>
  ) : (
    <span className={`ap-val${className ? ` ${className}` : ""}`}>{children}</span>
  );
}
