"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useAuth } from "@/components/AuthProvider";
import { pingHealth } from "@/lib/api";
export function PublicCtaLink({
  authHref = "/interview/setup",
  guestHref = "/auth",
  authLabel,
  guestLabel,
  className = "",
}: {
  authHref?: string;
  guestHref?: string;
  authLabel: string;
  guestLabel: string;
  className?: string;
}) {
  const { user, loading } = useAuth();
  const isSignedIn = !loading && Boolean(user);
  return (
    <Link href={isSignedIn ? authHref : guestHref} prefetch className={className}>
      {isSignedIn ? authLabel : guestLabel}
    </Link>
  );
}
export function BackendWarmupBeacon() {
  useEffect(() => {
    pingHealth();
  }, []);
  return null;
}
