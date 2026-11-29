import type { MetadataRoute } from "next";
import { canonicalUrl } from "@/lib/seo";
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    {
      url: canonicalUrl("/"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: canonicalUrl("/how-it-works"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: canonicalUrl("/for-enterprise"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: canonicalUrl("/evaluation"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: canonicalUrl("/auth"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: canonicalUrl("/privacy"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: canonicalUrl("/privacy-policy"),
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.6,
    },
  ];
}
