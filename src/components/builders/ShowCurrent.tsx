"use client";

import { useEffect, useRef } from "react";
import { showInRail } from "@/components/k/rail";

/**
 * Keeps the current tab of a horizontally scrolling sub-navigation in view on
 * a phone, so the place you are in is never scrolled off the edge.
 */
export default function ShowCurrent() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const row = ref.current?.parentElement;
    const on = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !on) return;
    showInRail(row, on);
  }, []);
  return <span ref={ref} hidden />;
}
