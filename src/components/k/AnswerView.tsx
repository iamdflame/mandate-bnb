import Drawn from "@/components/k/answer/Drawn";
import Clamp from "@/components/k/Clamp";
import { drawAnswer } from "@/lib/view/answer";

/**
 * An agent's answer, made readable.
 *
 * Agents answer in JSON, and the old payoff of a hire was that JSON, raw. This
 * draws what it can recognise (a health factor as a gauge, rates as bars, a
 * grid as its ladder, positions against their ranges), then the top-level
 * fields as labelled rows (numbers formatted, long values clipped, nested
 * objects summarised), and keeps the exact bytes one tap away. Nothing is
 * reinterpreted: every value shown is a value the agent sent.
 */
function label(key: string): string {
  const spaced = key
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function show(v: unknown): string {
  if (v === null || v === undefined) return "none";
  if (typeof v === "number") return Number.isInteger(v) ? v.toLocaleString("en-US") : v.toLocaleString("en-US", { maximumFractionDigits: 6 });
  if (typeof v === "boolean") return v ? "yes" : "no";
  // Whole: a field's own words are clamped by lines where they are shown (components/k/Clamp), never cut here.
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.length === 0 ? "none" : v.every((x) => typeof x !== "object") ? v.slice(0, 8).map(show).join(", ") + (v.length > 8 ? `, and ${v.length - 8} more` : "") : `${v.length} ${v.length === 1 ? "item" : "items"}`;
  const keys = Object.keys(v as object);
  return keys.length <= 3 ? keys.map((k) => `${label(k)}: ${show((v as Record<string, unknown>)[k])}`).join("; ") : `${keys.length} fields`;
}

export default function AnswerView({
  answer,
  title = "The answer",
  open = true,
  limit = 6000,
  single = false,
  asked = null,
}: {
  answer: unknown;
  title?: string;
  open?: boolean;
  limit?: number;
  /**
   * One fold for everything raw, "See the exact answer", where many answers
   * sit side by side (/ask had three toggles under each answer, 13 Dec). The
   * drawing or the fields stay shown; the field list is not repeated under a
   * drawing.
   */
  single?: boolean;
  /** What the agent was asked, kept in that one fold. */
  asked?: string | null;
}) {
  const raw = typeof answer === "string" ? answer : JSON.stringify(answer, null, 2) ?? "";
  let parsed: unknown = answer;
  if (typeof answer === "string") {
    try {
      parsed = JSON.parse(answer);
    } catch {
      parsed = answer;
    }
  }
  const drawn = drawAnswer(parsed);
  const rows = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? Object.entries(parsed as Record<string, unknown>).slice(0, 14) : null;
  const list = rows ? (
    <dl className="k-answer__rows">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{label(k)}</dt>
          <dd className={typeof v === "number" ? "k-num" : undefined}>{typeof v === "string" ? <Clamp text={v} /> : show(v)}</dd>
        </div>
      ))}
    </dl>
  ) : null;
  return (
    <div className="k-answer">
      <p className="k-answer__t">{title}</p>
      {drawn.map((d, i) => (
        <Drawn key={`${d.kind}-${i}`} d={d} />
      ))}
      {list ? (
        drawn.length ? (
          single ? null : (
            // Drawn above; the fields it sent stay a tap away rather than repeating the drawing.
            <details className="k-answer__raw">
              <summary>Every field it sent</summary>
              {list}
            </details>
          )
        ) : (
          list
        )
      ) : drawn.length ? null : (
        <Clamp text={typeof parsed === "string" ? parsed : show(parsed)} lines={8} className="k-answer__text" />
      )}
      <details className="k-answer__raw" open={!rows && !drawn.length && open ? false : undefined}>
        <summary>{single ? "See the exact answer" : "Exactly what it sent"}</summary>
        {single && asked ? (
          <p className="k-answer__asked">
            <span>Asked</span> {asked}
          </p>
        ) : null}
        <pre className="k-code">{raw.slice(0, limit)}</pre>
        {raw.length > limit ? <p className="k-small">The first {limit.toLocaleString("en-GB")} of {raw.length.toLocaleString("en-GB")} characters it sent.</p> : null}
      </details>
    </div>
  );
}
