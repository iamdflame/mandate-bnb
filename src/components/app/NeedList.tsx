"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, CircleAlert, Clock } from "lucide-react";
import type { NeedItem } from "@/lib/view/yours";
import { useMask } from "./HideValues";

const ICON = { danger: CircleAlert, warn: AlertTriangle, info: Clock } as const;

/**
 * What needs the person, most urgent first (lib/view/yours needsOf): each
 * item says what is wrong in one line, why under it, and the one thing to do.
 * Decisions only; updates live in Activity.
 */
/** `compact`: on a phone, the desk shows each need as its title and its action; its page has the rest. */
export default function NeedList({ items, limit, compact = false }: { items: NeedItem[]; limit?: number; compact?: boolean }) {
  const shown = limit ? items.slice(0, limit) : items;
  const mask = useMask();
  return (
    <ul className="ap-needs" role="list" data-compact={compact ? "" : undefined}>
      {shown.map((n) => {
        const Icon = ICON[n.tone];
        return (
          <li key={n.id} className="ap-need" data-tone={n.tone}>
            <span className="ap-need__icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <div className="ap-need__main">
              <p className="ap-need__t">{n.title}</p>
              <p className="ap-need__d">{mask(n.detail)}</p>
              {n.more ? (
                <details className="ap-need__more">
                  <summary>Details</summary>
                  <p>{mask(n.more)}</p>
                </details>
              ) : null}
            </div>
            {n.action ? (
              <Link href={n.action.href} className={`k-btn k-btn--sm${n.tone === "danger" ? " k-btn--primary" : ""} ap-need__go`}>
                {n.action.label}
                <ArrowRight size={15} className="k-btn__go" aria-hidden="true" />
              </Link>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
