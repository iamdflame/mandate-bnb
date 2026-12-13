import type { Metadata } from "next";
import { snapshotPulse } from "@/lib/lab/fixture";
import { Cast } from "@/components/lab/core/Cast";
import "@/components/lab/core/core.css";

export const metadata: Metadata = { title: "Cast lab | MANDATE", robots: { index: false, follow: false } };

export default function Page() {
  const p = snapshotPulse();
  // 24 outside agents across the four jobs, answered and never answered
  const pickIds: { id: string; job: number; answered: boolean }[] = [];
  for (let j = 0; j < 4; j++) {
    const rows = p.agents.filter((a) => a[1] === j && !(a[2] & 1));
    const ans = rows.filter((a) => a[4] !== null).slice(0, 4);
    const nev = rows.filter((a) => a[4] === null).slice(0, 2);
    for (const a of [...ans, ...nev]) pickIds.push({ id: a[0], job: j, answered: a[4] !== null });
  }
  return <Cast outside={pickIds} />;
}
