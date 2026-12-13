/**
 * What the agent said about its last turn, in its own recorded words (the
 * run's `reason`), in a small bubble by its head. Bone paper, ink type: the
 * one place on a stage where it speaks. Long reasons are cut to three lines;
 * the whole sentence is in the title and in the narration under the stage.
 */
export default function Bubble({ text, at, tone = "plain", fresh = true }: { text: string; at?: string | null; tone?: "plain" | "warn" | "err"; fresh?: boolean }) {
  return (
    <p className="sc-bubble" data-tone={tone === "plain" ? undefined : tone} data-fresh={fresh ? "" : undefined} title={text}>
      {at ? <span className="sc-bubble__at">{at}</span> : null}
      <span className="sc-bubble__text">{text}</span>
    </p>
  );
}
