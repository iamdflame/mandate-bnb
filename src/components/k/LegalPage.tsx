import Link from "next/link";
import AppShell from "@/components/v2/shell/AppShell";
import { SUPPORT } from "@/lib/site";

export interface LegalSection {
  h: string;
  p: string[];
}

/**
 * Terms, privacy and risk: plain sentences about what this site does, in the
 * order a person would ask. Each page says when it was last changed, and how
 * to reach us.
 */
export default function LegalPage({ title, updated, lede, sections }: { title: string; updated: string; lede: string; sections: LegalSection[] }) {
  return (
    <AppShell>
      <section className="k-section k-section--tight">
        <div className="k-wrap lg">
          <p className="k-src">Last changed {updated}</p>
          <h1 className="k-display lg-h">{title}</h1>
          <p className="k-lede lg-lede">{lede}</p>
          <div className="lg-body">
            {sections.map((s) => (
              <section key={s.h} className="lg-sec">
                <h2 className="k-h3">{s.h}</h2>
                {s.p.map((t, i) => (
                  <p key={i} className="k-body">
                    {t}
                  </p>
                ))}
              </section>
            ))}
          </div>
          <p className="k-small lg-foot">
            Questions: <a className="k-link" href={`mailto:${SUPPORT.email}`}>{SUPPORT.email}</a>. See also{" "}
            <Link className="k-link" href="/terms">
              Terms
            </Link>
            ,{" "}
            <Link className="k-link" href="/privacy">
              Privacy
            </Link>{" "}
            and{" "}
            <Link className="k-link" href="/risk">
              Risk
            </Link>
            .
          </p>
        </div>
      </section>
    </AppShell>
  );
}
