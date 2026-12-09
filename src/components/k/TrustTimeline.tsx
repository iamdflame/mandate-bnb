import { Check, Clock, Minus, X } from "lucide-react";

export type ProofState = "proven" | "not-yet" | "failed" | "unknown";

export interface TrustStep {
  t: string;
  /** What we saw, in a sentence, with its age where it has one. */
  d: string;
  state: ProofState;
  href?: string | null;
  link?: string;
}

const WORD: Record<ProofState, string> = { proven: "Proven", "not-yet": "Not yet", failed: "Failed", unknown: "Not enough data" };

/**
 * An agent's trust, as the steps it has passed: registered, reachable,
 * capability checked, paid work delivered, rated. Each says what was seen,
 * in one of four states (docs/frontendprompt.md 15 and 16): proven, not yet
 * proven, failed, or not enough data. A step is never drawn as passed on a
 * reading we could not make.
 */
export default function TrustTimeline({ steps }: { steps: TrustStep[] }) {
  return (
    <ol className="tt" aria-label="What this agent has proven">
      {steps.map((s) => (
        <li key={s.t} className="tt__step" data-st={s.state}>
          <span className="tt__mark" aria-hidden="true">
            {s.state === "proven" ? <Check size={14} strokeWidth={3} /> : s.state === "failed" ? <X size={14} strokeWidth={3} /> : s.state === "not-yet" ? <Clock size={14} strokeWidth={2.5} /> : <Minus size={14} strokeWidth={3} />}
          </span>
          <span className="tt__t">{s.t}</span>
          <span className="tt__state">{WORD[s.state]}</span>
          <span className="tt__d">
            {s.d}
            {s.href ? (
              <>
                {" "}
                <a className="k-link" href={s.href} target={s.href.startsWith("http") ? "_blank" : undefined} rel={s.href.startsWith("http") ? "noreferrer" : undefined}>
                  {s.link ?? "See it"}
                </a>
              </>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );
}
