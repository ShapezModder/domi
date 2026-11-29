import type { Metadata } from "next";
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://domi-interview.vercel.app"
)
  .trim()
  .replace(/\/+$/, "");
export function canonicalUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return normalized === "/" ? SITE_URL : `${SITE_URL}${normalized}`;
}
export function buildPageMetadata({
  title,
  description,
  path,
  keywords,
  indexable = true,
}: {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  indexable?: boolean;
}): Metadata {
  const url = canonicalUrl(path);
  return {
    title,
    description,
    keywords,
    alternates: {
      canonical: url,
    },
    robots: indexable
      ? {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
            "max-video-preview": -1,
          },
        }
      : {
          index: false,
          follow: false,
        },
    openGraph: {
      type: "website",
      siteName: "domi",
      title,
      description,
      url,
      images: [
        {
          url: canonicalUrl("/domi-logo.webp"),
          width: 1200,
          height: 630,
          alt: "domi — AI Powered Interview Assistant",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [canonicalUrl("/domi-logo.webp")],
    },
  };
}
