import type { MetadataRoute } from "next";
import { CATEGORIES } from "@/lib/config";
import { SITE } from "@/lib/site";

/*
  Every page is public; the API and the scheduled work are not for crawlers,
  and neither are filtered views. A query string on any page is a view of
  that page, and /agents alone has a dozen filters whose combinations are
  endless: crawlers walking them were most of the site's hosting bill (19 Oct).
  The four job pages stay crawlable, by their exact address. A page per
  escrowed job, and the home box's redirect, are for people, not crawlers.
*/
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", ...CATEGORIES.map((c) => `/agents?category=${c}$`)],
        // One page per escrowed job (/hires/57275) is for buyers to keep and share; numbered past 57,000, it is not for walking.
        // The app (/app) is a person's own wallet, read live: nothing in it is for an index (its pages say noindex too).
        disallow: ["/api/", "/_next/", "/*?", "/hires/", "/go", "/app$", "/app/", "/lab/"],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
