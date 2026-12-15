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

/*
  The agent's own words, first. An answer that carries a sentence for a
  person (a summary, a recommendation, a verdict) led with a table of fields
  before it, so the one line that answered the question sat ninth (14 Dec).
  The sentence is the agent's, shown as it sent it; only its place changes.
*/
const WORD_KEYS = ["summary", "answer", "message", "recommendation", "advice", "verdict", "conclusion", "explanation", "detail", "result", "text", "response"];

/** The first of the answer's own sentences for a person, and the field it came from; null when it sent none. */
export function leadOf(parsed: unknown): { key: string; text: string } | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const o = parsed as Record<string, unknown>;
  for (const k of WORD_KEYS) {
    const hit = Object.keys(o).find((x) => x.toLowerCase() === k);
    const v = hit ? o[hit] : undefined;
    if (typeof v === "string" && v.trim().length >= 12 && !/^0x[0-9a-f]+$/i.test(v.trim())) return { key: hit!, text: v.trim() };
  }
  return null;
}

/*
  The rows under the answer: every top-level field but the one leading it, and
  none that would read as "4 fields" (R1b rank 36: an answer showed "Paid: 4
  fields", our own receipt wrapper). A nested object of more than three
  fields says nothing as a row; it stays in the exact answer a tap away.
*/
export function rowsOf(parsed: unknown, leadKey: string | null): [string, unknown][] | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  return Object.entries(parsed as Record<string, unknown>)
    .filter(([k, v]) => k !== leadKey && !(v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 3))
    .slice(0, 14);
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
  const lead = leadOf(parsed);
  const rows = rowsOf(parsed, lead?.key ?? null);
  const list = rows?.length ? (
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
      {lead ? <Clamp text={lead.text} lines={6} className="k-answer__lead" /> : null}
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
      ) : drawn.length || lead || rows ? null : (
        <Clamp text={typeof parsed === "string" ? parsed : show(parsed)} lines={8} className="k-answer__text" />
      )}
      {/* Open when nothing above shows the answer: an object made only of nested ones. */}
      <details className="k-answer__raw" open={rows && !rows.length && !drawn.length && !lead && open ? true : undefined}>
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
