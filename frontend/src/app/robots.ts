import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "Googlebot",
        allow: ["/", "/how-it-works", "/for-enterprise", "/evaluation", "/privacy", "/privacy-policy", "/auth", "/u/"],
        disallow: ["/dashboard", "/enterprise", "/interview", "/invite/", "/api/"],
      },
      {
        userAgent: "*",
        allow: ["/", "/how-it-works", "/for-enterprise", "/evaluation", "/privacy", "/privacy-policy", "/auth", "/u/"],
        disallow: ["/dashboard", "/enterprise", "/interview", "/invite/", "/api/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
