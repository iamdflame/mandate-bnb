"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import Drawer from "@/components/x/Drawer";
import AskView from "./AskView";
import RateAgent from "@/components/x/RateAgent";
import * as asks from "@/lib/hire/asks";
import { watchJob } from "@/lib/hire/escrow-watch";
import { secondsText } from "@/lib/hire/words";

/**
 * Where a paid question goes when its drawer is not open: a toast, kept until
 * the person opens it, because money was spent on it. "Guard-1 is working"
 * while it is under way, "Guard-1 answered. Read it" when it lands, and
 * where the money is when it did not. Opening one shows the whole ask here,
 * on whatever page the person is on.
 *
 * Mounted once in each frame (components/x/AppShell, components/app/
 * AppFrame), like the passkey approvals. It also picks up an escrowed job
 * still working after a reload and reads it until its agent delivers.
 */
export default function AskHost() {
  const list = asks.useAsks();
  const [open, setOpen] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const path = usePathname();
  const router = useRouter();

  // A funded job still working when the page came back: read it again.
  useEffect(() => {
    for (const a of list) if (a.rail === "escrow" && a.status === "working" && a.jobId && a.workAt) watchJob(a.id, a.jobId, { outside: Boolean(a.job?.outside), disputeSec: a.job?.disputeSec ?? null, recordBody: a.recordBody ?? null, tokenId: a.agentId });
  }, [list]);

  const working = list.some((a) => (a.status === "working" || a.status === "paying") && !a.inView);
  useEffect(() => {
    if (!working) return;
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [working]);

  const shown = list.filter((a) => !a.inView && (a.status === "working" || a.status === "paying" || ((a.status === "answered" || a.status === "failed" || a.status === "lost") && !a.seen))).slice(0, 3);
  const current = open ? (list.find((a) => a.id === open) ?? null) : null;

  useEffect(() => {
    if (!current) return;
    asks.inView(current.id, true);
    return () => asks.inView(current.id, false);
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The agent's own drawer is open on this page: it shows the ask itself.
  useEffect(() => setOpen(null), [path]);

  return (
    <>
      {shown.length ? (
        <div className="k-toasts" role="region" aria-label="Your paid questions">
          {shown.map((a) => {
            const words =
              a.status === "answered"
                ? `${a.agentName} answered.`
                : a.status === "failed"
                  ? `${a.agentName} did not answer.`
                  : a.status === "lost"
                    ? `${a.agentName}: this page lost track of it.`
                    : a.status === "working"
                      ? `${a.agentName} is working. ${a.workAt ? secondsText(Math.max(0, Date.now() - a.workAt)) : ""}`
                      : `Paying ${a.agentName}: confirm in your wallet.`;
            const go = a.status === "answered" ? "Read it" : a.status === "failed" || a.status === "lost" ? "Where your money is" : "Open";
            return (
              <div key={a.id} className="k-toast" data-status={a.status} role={a.status === "answered" || a.status === "failed" ? "alert" : "status"}>
                <span className="k-toast__dot" aria-hidden="true" />
                <span className="k-toast__t">{words}</span>
                <button type="button" className="k-btn k-btn--sm k-toast__go" onClick={() => setOpen(a.id)}>
                  {go} <ArrowRight size={14} className="k-btn__go" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
      <Drawer open={Boolean(current)} onClose={() => setOpen(null)} title={current ? current.agentName : ""}>
        {current ? (
          <AskView
            ask={current}
            // Asking again happens on the agent's own drawer, with what was asked filled in from its page.
            onAgain={() => {
              asks.setAside(current.id);
              const page = `/agents/${current.agentId}`;
              const hash = current.rail === "escrow" ? "#escrow" : "#answer";
              setOpen(null);
              // On the agent's own page the drawer opens on the hash; elsewhere, the page opens with it.
              if (window.location.pathname === page) window.location.hash = hash;
              else router.push(`${page}${hash}`);
            }}
            rate={current.tx ? <RateAgent tokenId={current.agentId} name={current.agentName} category={current.category} hireTx={current.tx} /> : null}
          />
        ) : null}
      </Drawer>
    </>
  );
}
