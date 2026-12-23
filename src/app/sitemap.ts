import type { MetadataRoute } from "next";
import { HOW_I_BUILT_LINK, SITE } from "@/lib/nav";

// Statically generated sitemap.xml (emitted at build time for static export).
// Two pages: the portfolio itself, and the build essay at its own route.
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: SITE.url,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: new URL(HOW_I_BUILT_LINK.href, SITE.url).toString(),
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];
}
