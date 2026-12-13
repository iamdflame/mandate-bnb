"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { MOTION_KEY as KEY } from "./prepaint";

/**
 * Pause every motion in the app with one control: the characters' breathing,
 * the live dot, a beat as it plays. Anything that moves for more than five
 * seconds has to be stoppable (WCAG 2.2.2), and some people just want a still
 * desk. Remembered in this browser; a line of script in the app's layout sets
 * the attribute before first paint. The system's reduced-motion setting still
 * applies on its own; this is the same still, chosen here.
 */

const Ctx = createContext<{ paused: boolean; toggle: () => void }>({ paused: false, toggle: () => undefined });

export function MotionProvider({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => setPaused(document.documentElement.getAttribute("data-motion") === "off"), []);
  const toggle = useCallback(() => {
    setPaused((p) => {
      const next = !p;
      try {
        if (next) localStorage.setItem(KEY, "off");
        else localStorage.removeItem(KEY);
      } catch {
        /* the toggle still works for this visit */
      }
      if (next) document.documentElement.setAttribute("data-motion", "off");
      else document.documentElement.removeAttribute("data-motion");
      return next;
    });
  }, []);
  return <Ctx.Provider value={{ paused, toggle }}>{children}</Ctx.Provider>;
}

export const useMotion = () => useContext(Ctx);
