"use client";

import { useEffect } from "react";

/**
 * The old desk's own sections live on the desk now (/app). A link to one of
 * them (/desk#jobs, #yours and the rest, still in older pages and messages)
 * lands where that section went. The fragment never reaches the server, so
 * this is read in the browser.
 */
const MOVED: Record<string, string> = {
  hires: "/app/activity",
  leashes: "/app/permissions",
  approvals: "/app/permissions#approvals",
  jobs: "/app/funds#jobs",
  yours: "/app/permissions",
};

export default function DeskMoved() {
  useEffect(() => {
    const to = MOVED[window.location.hash.slice(1)];
    if (to) window.location.replace(to);
  }, []);
  return null;
}
