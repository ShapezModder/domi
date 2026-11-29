import type { Metadata } from "next";
import type { ReactNode } from "react";
export const metadata: Metadata = {
  title: "Verify Readiness Credential",
  description: "Cryptographic HMAC-SHA256 verification for domi interview readiness reports.",
  robots: {
    index: false,
    follow: false,
  },
};
export default function VerifyReportLayout({ children }: { children: ReactNode }) {
  return children;
}