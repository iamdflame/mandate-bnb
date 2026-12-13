import type { Metadata } from "next";
import LabScenes from "./LabScenes";

/*
  The scene lab: every scene in every state at both sizes, for design review
  and captures. Not linked from anywhere and not indexed. Sample inputs, said
  so on the page; Guard-1's own latest run is read live in the browser.

    /lab/scenes                     everything
    /lab/scenes?only=guard:acting:lg  one stage, played on load (for frame captures)
    /lab/scenes?only=guard:acting:lg&still=1  the same stage on its end frame
    /lab/scenes?beat=guard:celebrating:lg     a beat as the stream sends it: acting, celebrating, then rest
*/
export const metadata: Metadata = {
  title: "Scene lab | MANDATE",
  robots: { index: false, follow: false },
};

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <LabScenes only={typeof sp.only === "string" ? sp.only : null} still={sp.still === "1"} beat={typeof sp.beat === "string" ? sp.beat : null} />;
}
