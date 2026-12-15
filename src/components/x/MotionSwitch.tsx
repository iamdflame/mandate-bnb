"use client";

import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { MOTION_KEY } from "@/components/app/prepaint";

/**
 * Pause motion, on every public page (the footer): the characters' loops,
 * the live dots, the floating ghosts. Anything that moves for more than five
 * seconds has to be stoppable (WCAG 2.2.2, R1b rank 50). The same choice as
 * the desk's own control, kept in this browser and set before first paint by
 * the root layout; the system's reduced-motion setting still applies on its own.
 */
export default function MotionSwitch() {
  const [off, setOff] = useState(false);
  // Follows the page's other pause controls (the front door's live panel sets the same attribute).
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setOff(root.getAttribute("data-motion") === "off");
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
    return () => mo.disconnect();
  }, []);
  const flip = () => {
    const next = !off;
    try {
      if (next) localStorage.setItem(MOTION_KEY, "off");
      else localStorage.removeItem(MOTION_KEY);
    } catch {
      /* it still holds for this visit */
    }
    if (next) document.documentElement.setAttribute("data-motion", "off");
    else document.documentElement.removeAttribute("data-motion");
    setOff(next);
  };
  return (
    <button type="button" className="k-foot__motion" aria-pressed={off} onClick={flip}>
      {off ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
      {off ? "Play motion" : "Pause motion"}
    </button>
  );
}
