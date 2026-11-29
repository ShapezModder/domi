import type { Metadata } from "next";
import { AuthProvider } from "@/components/AuthProvider";
import { SITE_URL } from "@/lib/seo";
import "./globals.css";
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Domi - Ai Interviews",
    template: "%s | Domi",
  },
  description:
    "Practice technical, behavioral, and ethical voice mock interviews free with local PDF resume OCR, or run co-branded zero-login enterprise candidate screens.",
  openGraph: {
    type: "website",
    siteName: "Domi",
    title: "Domi - Ai Interviews",
    description:
      "AI-powered spoken mock interviews with local PDF resume parsing, 6-signal evaluation, enterprise hiring invites, and QR-verified readiness reports.",
    url: SITE_URL,
    images: [
      {
        url: `${SITE_URL}/domi-logo.webp`,
        width: 1200,
        height: 630,
        alt: "Domi - Ai Interviews",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Domi - Ai Interviews",
    description:
      "Practice spoken engineering interviews with local resume OCR, 6-signal scoring, and QR-verified readiness reports.",
    images: [`${SITE_URL}/domi-logo.webp`],
  },
};
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-canvas font-sans text-ink-primary antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
