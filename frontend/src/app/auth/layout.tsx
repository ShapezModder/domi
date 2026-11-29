import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";
export const metadata: Metadata = buildPageMetadata({
  title: "Sign In or Create Account",
  description:
    "Sign in as a candidate for AI-powered spoken mock interviews or register an Enterprise hiring desk with scheduled interview links.",
  path: "/auth",
  keywords: ["domi login", "AI mock interview sign up", "enterprise AI interviews"],
});
export default function AuthLayout({ children }: { children: ReactNode }) {
  return children;
}
