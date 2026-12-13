"use client";

/**
 * The browser half of a wallet's live spine (lib/live/wallets): one stream
 * per tab for the wallet the app shows, opened while the tab is visible and
 * closed while it is hidden, so a tab left in the background costs nothing.
 * It resumes from the last turn it saw (EventSource sends Last-Event-ID on its
 * own reconnects; a reopened stream asks with ?after=) and drops an id it
 * already has, so a turn is never skipped or played twice.
 */

import { useEffect, useRef, useState } from "react";
import type { WalletRunEvent } from "./wallets";

export type WalletLiveStatus = "idle" | "connecting" | "live" | "reconnecting" | "unavailable";

/**
 * The server ends each stream every 55 s and the browser is back within about
 * 3; only a stream still down after this long is said to be reconnecting, so
 * the planned rollover never flickers the word.
 */
const GRACE_MS = 8_000;

export function useWalletLive(address: string | null, onRun: (e: WalletRunEvent) => void): WalletLiveStatus {
  const [status, setStatus] = useState<WalletLiveStatus>("idle");
  const cb = useRef(onRun);
  cb.current = onRun;

  useEffect(() => {
    if (!address || typeof EventSource === "undefined") return;
    const w = address.toLowerCase();
    let es: EventSource | null = null;
    let cursor: number | null = null;
    const seen = new Set<number>();
    let down: ReturnType<typeof setTimeout> | null = null;
    const up = () => {
      if (down) clearTimeout(down);
      down = null;
    };

    const open = () => {
      if (es || document.visibilityState === "hidden") return;
      setStatus(cursor === null ? "connecting" : "reconnecting");
      const src = new EventSource(`/api/live/wallet?w=${w}${cursor !== null ? `&after=${cursor}` : ""}`);
      es = src;
      src.addEventListener("hello", (e) => {
        const id = Number((e as MessageEvent).lastEventId);
        if (Number.isFinite(id) && id > 0) cursor = Math.max(cursor ?? 0, id);
        up();
        setStatus("live");
      });
      src.addEventListener("run", (e) => {
        const r = JSON.parse((e as MessageEvent).data) as WalletRunEvent;
        if (seen.has(r.id)) return;
        seen.add(r.id);
        if (seen.size > 500) seen.delete(seen.values().next().value as number);
        cursor = Math.max(cursor ?? 0, r.id);
        cb.current(r);
      });
      src.addEventListener("unavailable", () => setStatus("unavailable"));
      src.onerror = () => {
        // EventSource retries on its own (the server asks for 3 s); say so only if it stays down.
        if (src.readyState === EventSource.CLOSED || down) return;
        down = setTimeout(() => setStatus("reconnecting"), GRACE_MS);
      };
    };
    const close = () => {
      up();
      es?.close();
      es = null;
    };
    const onVisibility = () => (document.visibilityState === "hidden" ? close() : open());

    open();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      close();
      setStatus("idle");
    };
  }, [address]);

  return status;
}
