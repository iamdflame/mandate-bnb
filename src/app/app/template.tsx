"use client";

import { useEffect, useState } from "react";
import { m, useReducedMotion } from "motion/react";

let arrived = false;

/**
 * Moving between the app's sections fades only the work area; the frame
 * stays put. Opacity only, and never on the first load, for the reasons the
 * site's own template gives (src/app/template.tsx): a transform would become
 * the containing block of fixed elements inside a section, and a page that
 * waits for its script to fade in waits to be seen.
 */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const [fade] = useState(() => arrived);
  useEffect(() => {
    arrived = true;
  }, []);
  return (
    <m.div initial={fade && !reduce ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>
      {children}
    </m.div>
  );
}
