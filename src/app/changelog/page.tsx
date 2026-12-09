import type { Metadata } from "next";
import AppShell from "@/components/v2/shell/AppShell";
import PageHead from "@/components/k/PageHead";
import log from "@/data/changelog.json";

export const metadata: Metadata = {
  title: "What we shipped | MANDATE",
  description: "Every change to MANDATE since 8 September 2026, newest first, as committed: what changed, why, and the commit that did it.",
  alternates: { canonical: "/changelog" },
};

const REPO = "https://github.com/iamdflame/mandate-bnb/commit";

interface Entry {
  sha: string;
  at: string;
  title: string;
  note: string | null;
}

const dayOf = (iso: string) => iso.slice(0, 10);
const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * The changelog: every change shipped since the restart, from the git history
 * (src/scripts/changelog.mjs writes the file this reads). Each entry is the
 * commit's own subject and the first paragraph of its message, linked to the
 * commit, so a reader can check what changed against the code.
 */
export default function ChangelogPage() {
  const entries = (log.entries as Entry[]).slice().sort((a, b) => b.at.localeCompare(a.at));
  const byDay = new Map<string, Entry[]>();
  for (const e of entries) byDay.set(dayOf(e.at), [...(byDay.get(dayOf(e.at)) ?? []), e]);
  const last7 = entries.filter((e) => Date.parse(e.at) > Date.parse(log.generatedAt) - 7 * 86_400_000).length;
  return (
    <AppShell>
      <PageHead
        title="What we shipped"
        lede="Every change to MANDATE since 8 September, newest first, in the words it was committed with. Each one links to its commit."
        agent={{ job: "rebalancing", seed: "344119", house: true, state: "working" }}
        source={`From the git history, read ${new Date(log.generatedAt).toUTCString().slice(5, 22)} UTC`}
      >
        <dl className="cl-figs">
          <div>
            <dt>Changes</dt>
            <dd className="k-num">{log.changes}</dd>
          </div>
          <div>
            <dt>Days with a release</dt>
            <dd className="k-num">{log.days}</dd>
          </div>
          <div>
            <dt>In the last 7 days</dt>
            <dd className="k-num">{last7}</dd>
          </div>
        </dl>
      </PageHead>
      <section className="k-wrap cl">
        <ol className="cl-days">
          {[...byDay].map(([day, list]) => (
            <li key={day} className="cl-day">
              <h2 className="cl-day__h">
                <time dateTime={day}>{longDay(day)}</time>
                <span className="cl-day__n k-num">
                  {list.length} {list.length === 1 ? "change" : "changes"}
                </span>
              </h2>
              <ul className="cl-list">
                {list.map((e) => (
                  <li key={e.sha} className="cl-item">
                    <p className="cl-item__t">{e.title}</p>
                    {e.note ? <p className="cl-item__d">{e.note}</p> : null}
                    <a className="cl-item__sha k-mono" href={`${REPO}/${e.sha}`} target="_blank" rel="noreferrer">
                      {e.sha}
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>
    </AppShell>
  );
}
